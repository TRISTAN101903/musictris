import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { optionalAuth, requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createId } from '../utils/crypto.js';
import { hydrateTracks } from './catalogRoutes.js';

const router = Router();

const BASE_TRACK_SELECT = `
  SELECT t.*, a.name AS artist_name, a.country AS artist_country, al.title AS album_title,
         COALESCE((SELECT COUNT(*) FROM play_events pe WHERE pe.track_id = t.id AND pe.is_valid_play = 1), 0) AS valid_plays
  FROM tracks t
  JOIN artists a ON a.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
`;

router.get('/library/favorites', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const rows = await db.query<any>(
    `${BASE_TRACK_SELECT}
     JOIN favorites f ON f.track_id = t.id
     WHERE f.user_id = ?
     ORDER BY f.created_at DESC`,
    [req.user!.sub],
  );
  const tracks = await hydrateTracks(db, rows);
  res.json({ tracks });
});

router.post('/library/favorites/:trackId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const exists = await db.get('SELECT id FROM tracks WHERE id = ?', [req.params.trackId]);
  if (!exists) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  await db.run('INSERT INTO favorites (user_id, track_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [
    req.user!.sub,
    req.params.trackId,
  ]);
  res.json({ favorited: true });
});

router.delete('/library/favorites/:trackId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  await db.run('DELETE FROM favorites WHERE user_id = ? AND track_id = ?', [
    req.user!.sub,
    req.params.trackId,
  ]);
  res.json({ favorited: false });
});

router.get('/library/following', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const artists = await db.query(
    `SELECT a.id, a.name, a.slug, a.country, a.avatar_url AS avatarUrl, a.verified, fa.created_at AS followedAt
     FROM followed_artists fa
     JOIN artists a ON a.id = fa.artist_id
     WHERE fa.user_id = ?
     ORDER BY fa.created_at DESC`,
    [req.user!.sub],
  );
  res.json({ artists });
});

router.post('/library/following/:artistId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const exists = await db.get('SELECT id FROM artists WHERE id = ?', [req.params.artistId]);
  if (!exists) {
    res.status(404).json({ error: 'Artist not found' });
    return;
  }
  await db.run(
    'INSERT INTO followed_artists (user_id, artist_id) VALUES (?, ?) ON CONFLICT DO NOTHING',
    [req.user!.sub, req.params.artistId],
  );
  res.json({ following: true });
});

router.delete('/library/following/:artistId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  await db.run('DELETE FROM followed_artists WHERE user_id = ? AND artist_id = ?', [
    req.user!.sub,
    req.params.artistId,
  ]);
  res.json({ following: false });
});

/** Thống kê nghe nhạc cá nhân (kiểu "Your Spotify" nhưng dùng dữ liệu nghe ngay trong app). */
router.get('/library/stats', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const rows = await db.query<any>(
    `SELECT lh.played_at, lh.progress_sec, t.id AS track_id, t.title, t.cover_url, t.genre,
            a.id AS artist_id, a.name AS artist_name, a.avatar_url AS artist_avatar
     FROM listening_history lh
     JOIN tracks t ON t.id = lh.track_id
     JOIN artists a ON a.id = t.artist_id
     WHERE lh.user_id = ?
     ORDER BY lh.played_at DESC
     LIMIT 20000`,
    [req.user!.sub],
  );
  const VN = 7 * 3600_000;
  const toMs = (v: any): number => {
    if (v instanceof Date) return v.getTime();
    const str = String(v);
    return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(str) ? str : str.replace(' ', 'T') + 'Z');
  };
  const tracks = new Map<string, any>();
  const artists = new Map<string, any>();
  const genres = new Map<string, number>();
  const byHour = new Array(24).fill(0);
  const days = new Map<string, number>();
  let seconds = 0;
  for (const r of rows) {
    const ms = toMs(r.played_at);
    if (!Number.isFinite(ms)) continue;
    const local = new Date(ms + VN);
    byHour[local.getUTCHours()] += 1;
    const day = local.toISOString().slice(0, 10);
    days.set(day, (days.get(day) || 0) + 1);
    seconds += Number(r.progress_sec) || 0;
    const t = tracks.get(r.track_id) || { trackId: r.track_id, title: r.title, coverUrl: r.cover_url, artistName: r.artist_name, plays: 0 };
    t.plays += 1;
    tracks.set(r.track_id, t);
    const a = artists.get(r.artist_id) || { artistId: r.artist_id, name: r.artist_name, avatarUrl: r.artist_avatar, plays: 0 };
    a.plays += 1;
    artists.set(r.artist_id, a);
    if (r.genre) genres.set(r.genre, (genres.get(r.genre) || 0) + 1);
  }
  const top = <T extends { plays: number }>(m: Map<string, T>, n: number) =>
    [...m.values()].sort((x, y) => y.plays - x.plays).slice(0, n);
  const last30: { date: string; plays: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() + VN - i * 86400_000).toISOString().slice(0, 10);
    last30.push({ date: d, plays: days.get(d) || 0 });
  }
  res.json({
    totalPlays: rows.length,
    totalMinutes: Math.round(seconds / 60),
    uniqueTracks: tracks.size,
    uniqueArtists: artists.size,
    topTracks: top(tracks, 10),
    topArtists: top(artists, 10),
    topGenres: [...genres.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([name, plays]) => ({ name, plays })),
    byHour,
    last30,
  });
});

router.get('/library/history', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const rows = await db.query<any>(
    `SELECT t.*, a.name AS artist_name, a.country AS artist_country, al.title AS album_title,
            lh.played_at, lh.progress_sec,
            COALESCE((SELECT COUNT(*) FROM play_events pe WHERE pe.track_id = t.id AND pe.is_valid_play = 1), 0) AS valid_plays
     FROM listening_history lh
     JOIN tracks t ON t.id = lh.track_id
     JOIN artists a ON a.id = t.artist_id
     LEFT JOIN albums al ON al.id = t.album_id
     WHERE lh.user_id = ?
     ORDER BY lh.played_at DESC
     LIMIT 50`,
    [req.user!.sub],
  );
  const tracks = await hydrateTracks(db, rows);
  res.json({
    history: tracks.map((tr, i) => ({
      ...tr,
      playedAt: rows[i].played_at,
      progressSec: rows[i].progress_sec,
    })),
  });
});

router.get('/playlists', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const mineOnly = req.query.mine === 'true';

  if (mineOnly) {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const rows = await db.query(
      `SELECT p.*, (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
       FROM playlists p WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
      [req.user.sub],
    );
    res.json({ playlists: rows });
    return;
  }

  const rows = await db.query(
    `SELECT p.*, (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
     FROM playlists p
     WHERE p.is_public = 1 ${req.user ? 'OR p.user_id = ?' : ''}
     ORDER BY p.is_featured DESC, p.updated_at DESC`,
    req.user ? [req.user.sub] : [],
  );
  res.json({ playlists: rows });
});

router.get('/playlists/:idOrSlug', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const pl = await db.get<any>(
    'SELECT * FROM playlists WHERE id = ? OR share_slug = ?',
    [req.params.idOrSlug, req.params.idOrSlug],
  );
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  if (!pl.is_public && (!req.user || (req.user.sub !== pl.user_id && req.user.role !== 'admin'))) {
    res.status(403).json({ error: 'This playlist is private' });
    return;
  }

  const rows = await db.query<any>(
    `${BASE_TRACK_SELECT}
     JOIN playlist_tracks pt ON pt.track_id = t.id
     WHERE pt.playlist_id = ?
     ORDER BY pt.position ASC, pt.added_at ASC`,
    [pl.id],
  );
  const tracks = await hydrateTracks(db, rows);

  res.json({
    playlist: {
      id: pl.id,
      userId: pl.user_id,
      title: pl.title,
      description: pl.description,
      coverUrl: pl.cover_url,
      isPublic: Boolean(pl.is_public),
      shareSlug: pl.share_slug,
      isFeatured: Boolean(pl.is_featured),
      createdAt: pl.created_at,
    },
    tracks,
  });
});

const createPlaylistSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  isPublic: z.boolean().optional(),
  coverUrl: z.string().max(500).optional(),
});

router.post('/playlists', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = createPlaylistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid playlist input' });
    return;
  }

  const db = await getDb();
  const id = createId('pl');
  const shareSlug =
    parsed.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32) +
    '-' +
    id.slice(-6);

  await db.run(
    `INSERT INTO playlists (id, user_id, title, description, cover_url, is_public, share_slug)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      req.user!.sub,
      parsed.data.title.trim(),
      parsed.data.description?.trim() || '',
      parsed.data.coverUrl || '/covers/hub-indie.svg',
      parsed.data.isPublic === false ? 0 : 1,
      shareSlug,
    ],
  );

  const created = await db.get('SELECT * FROM playlists WHERE id = ?', [id]);
  res.status(201).json({ playlist: created });
});

router.post('/playlists/:id/tracks', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { trackId } = req.body || {};
  if (!trackId) {
    res.status(400).json({ error: 'trackId is required' });
    return;
  }
  const db = await getDb();
  const pl = await db.get<{ id: string; user_id: string }>('SELECT id, user_id FROM playlists WHERE id = ?', [
    req.params.id,
  ]);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  if (pl.user_id !== req.user!.sub && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not own this playlist' });
    return;
  }

  const maxPos = await db.get<{ max_pos: number | null }>(
    'SELECT MAX(position) AS max_pos FROM playlist_tracks WHERE playlist_id = ?',
    [pl.id],
  );
  const nextPos = Number(maxPos?.max_pos ?? -1) + 1;

  await db.run(
    `INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
    [pl.id, trackId, nextPos],
  );
  await db.run(`UPDATE playlists SET updated_at = datetime('now') WHERE id = ?`, [pl.id]);
  res.json({ added: true });
});

router.delete('/playlists/:id/tracks/:trackId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const pl = await db.get<{ id: string; user_id: string }>('SELECT id, user_id FROM playlists WHERE id = ?', [
    req.params.id,
  ]);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  if (pl.user_id !== req.user!.sub && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  await db.run('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?', [
    pl.id,
    req.params.trackId,
  ]);
  res.json({ removed: true });
});

router.delete('/playlists/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const pl = await db.get<{ id: string; user_id: string }>('SELECT id, user_id FROM playlists WHERE id = ?', [
    req.params.id,
  ]);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }
  if (pl.user_id !== req.user!.sub && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  await db.run('DELETE FROM playlists WHERE id = ?', [pl.id]);
  res.json({ deleted: true });
});

const playEventSchema = z.object({
  trackId: z.string().min(1),
  sessionId: z.string().min(3).max(120),
  playedMs: z.number().int().min(0).max(36000000),
  qualityUsed: z.string().default('auto'),
  progressSec: z.number().int().min(0).optional(),
  countryCode: z.string().max(8).optional(),
});

router.post('/analytics/play', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = playEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid play telemetry' });
    return;
  }

  const db = await getDb();
  const track = await db.get<{ id: string; duration_sec: number }>(
    'SELECT id, duration_sec FROM tracks WHERE id = ?',
    [parsed.data.trackId],
  );
  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }

  // Authentic play verification: minimum 15 seconds or 30% of track length
  const thresholdMs = Math.min(15000, Math.max(5000, track.duration_sec * 300));
  const isValidPlay = parsed.data.playedMs >= thresholdMs ? 1 : 0;

  // Prevent spam duplicates within 25 seconds for same session+track
  const recentDup = await db.get<{ id: string }>(
    `SELECT id FROM play_events
     WHERE track_id = ? AND session_id = ? AND is_valid_play = 1
       AND created_at >= datetime('now', '-25 seconds')`,
    [track.id, parsed.data.sessionId],
  );

  if (!recentDup || !isValidPlay) {
    await db.run(
      `INSERT INTO play_events (id, track_id, user_id, session_id, played_ms, quality_used, is_valid_play, country_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createId('play'),
        track.id,
        req.user?.sub || null,
        parsed.data.sessionId,
        parsed.data.playedMs,
        parsed.data.qualityUsed,
        isValidPlay,
        parsed.data.countryCode || 'VN',
      ],
    );
  }

  if (req.user) {
    await db.run(
      `INSERT INTO listening_history (id, user_id, track_id, progress_sec) VALUES (?, ?, ?, ?)`,
      [createId('hist'), req.user.sub, track.id, parsed.data.progressSec ?? Math.round(parsed.data.playedMs / 1000)],
    );
  }

  const countRow = await db.get<{ count: number }>(
    'SELECT COUNT(*) AS count FROM play_events WHERE track_id = ? AND is_valid_play = 1',
    [track.id],
  );

  res.json({ recorded: true, isValidPlay: Boolean(isValidPlay), validPlays: Number(countRow?.count ?? 0) });
});

const reportSchema = z.object({
  trackId: z.string().min(1),
  reporterEmail: z.string().email(),
  reason: z.string().min(10).max(2000),
  evidenceUrl: z.string().max(500).optional(),
});

router.post('/reports/copyright', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid copyright report payload' });
    return;
  }

  const db = await getDb();
  const track = await db.get('SELECT id FROM tracks WHERE id = ?', [parsed.data.trackId]);
  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }

  const id = createId('rep');
  await db.run(
    `INSERT INTO copyright_reports (id, track_id, reporter_user_id, reporter_email, reason, evidence_url, status)
     VALUES (?, ?, ?, ?, ?, ?, 'open')`,
    [
      id,
      parsed.data.trackId,
      req.user?.sub || null,
      parsed.data.reporterEmail.trim(),
      parsed.data.reason.trim(),
      parsed.data.evidenceUrl?.trim() || null,
    ],
  );
  res.status(201).json({ reportId: id, status: 'open' });
});

export default router;
