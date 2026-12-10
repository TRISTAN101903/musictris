import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { indexMissingCatalogFingerprints, saveTrackFingerprint } from '../audio/catalogIndexer.js';
import { detectFfmpeg } from '../audio/ffmpegService.js';
import { extractFingerprintFromFile } from '../audio/fingerprint.js';
import { inspectAudioFile } from '../audio/metadataParser.js';
import { env } from '../config/env.js';
import { getDb } from '../db/connection.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { syncProvidersHealth } from '../providers/registry.js';
import { getSyncState, isSyncRunning, syncRealCatalog } from '../realCatalog/sync.js';
import { createId } from '../utils/crypto.js';

const router = Router();

const uploadDir = path.join(env.localStorageDir, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${Date.now()}_${createId('media')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 120 * 1024 * 1024 },
});

async function writeAuditLog(
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {},
) {
  const db = await getDb();
  await db.run(
    `INSERT INTO admin_audit_logs (id, actor_user_id, action, target_type, target_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [createId('audit'), actorUserId, action, targetType, targetId, JSON.stringify(details)],
  );
}

router.use(requireAuth);

router.get('/overview', requireRole('admin', 'moderator', 'artist'), async (_req, res) => {
  const db = await getDb();
  const [tracks, artists, albums, users, validPlays, openReports, streamErrors, fingerprints] =
    await Promise.all([
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM tracks'),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM artists'),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM albums'),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM users'),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM play_events WHERE is_valid_play = 1'),
      db.get<{ count: number }>("SELECT COUNT(*) AS count FROM copyright_reports WHERE status = 'open'"),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM stream_errors'),
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM audio_fingerprints'),
    ]);

  const ffmpeg = await detectFfmpeg();
  res.json({
    counts: {
      tracks: Number(tracks?.count ?? 0),
      artists: Number(artists?.count ?? 0),
      albums: Number(albums?.count ?? 0),
      users: Number(users?.count ?? 0),
      validPlays: Number(validPlays?.count ?? 0),
      openReports: Number(openReports?.count ?? 0),
      streamErrors: Number(streamErrors?.count ?? 0),
      indexedFingerprints: Number(fingerprints?.count ?? 0),
    },
    capabilities: {
      dbClient: env.dbClient,
      storageDriver: env.storageDriver,
      ffmpeg,
    },
  });
});

router.post(
  '/tracks/upload',
  requireRole('admin', 'artist'),
  upload.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  async (req: AuthenticatedRequest, res) => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const audioFile = files?.audio?.[0];
    if (!audioFile) {
      res.status(400).json({ error: 'Audio file is required' });
      return;
    }

    const {
      title,
      artistName,
      albumTitle,
      genre = 'Independent',
      language = 'Vietnamese',
      releaseYear,
      licenseName = 'Artist Direct Distribution License',
      licenseUrl = '',
      copyrightStatus = 'artist_owned',
      rightsAttestation,
      allowDownload = 'true',
      lyricsText = '',
      lyricsLicensed = 'false',
      chartRegion = 'vn',
      moodHubSlugs = '',
    } = req.body || {};

    if (!title || !artistName) {
      fs.unlinkSync(audioFile.path);
      res.status(400).json({ error: 'Title and Artist Name are required' });
      return;
    }

    if (rightsAttestation !== 'true' && rightsAttestation !== true) {
      fs.unlinkSync(audioFile.path);
      res.status(400).json({
        error: 'Artist ownership or distribution rights attestation is mandatory before uploading audio.',
      });
      return;
    }

    const db = await getDb();
    let inspected;
    try {
      inspected = await inspectAudioFile(audioFile.path);
    } catch (err) {
      fs.unlinkSync(audioFile.path);
      res.status(400).json({
        error: `Failed to inspect audio headers: ${err instanceof Error ? err.message : 'Unsupported file'}`,
      });
      return;
    }

    const coverFile = files?.cover?.[0];
    const coverUrl = coverFile
      ? `/storage/uploads/${path.basename(coverFile.path)}`
      : '/covers/hub-v-pop-hot.svg';

    const cleanSlug =
      String(artistName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || createId('artist');

    let artist = await db.get<{ id: string }>('SELECT id FROM artists WHERE slug = ?', [cleanSlug]);
    if (!artist) {
      const artistId = createId('art');
      await db.run(
        `INSERT INTO artists (id, name, slug, country, avatar_url, verified) VALUES (?, ?, ?, ?, ?, 1)`,
        [artistId, String(artistName).trim(), cleanSlug, chartRegion === 'vn' ? 'VN' : 'Global', coverUrl],
      );
      artist = { id: artistId };
    }

    let albumId: string | null = null;
    if (albumTitle && String(albumTitle).trim()) {
      albumId = createId('alb');
      await db.run(
        `INSERT INTO albums (id, title, artist_id, cover_url, release_year, genre, label)
         VALUES (?, ?, ?, ?, ?, ?, 'MUNICTRIS Direct')`,
        [
          albumId,
          String(albumTitle).trim(),
          artist.id,
          coverUrl,
          releaseYear ? Number(releaseYear) : new Date().getFullYear(),
          genre,
        ],
      );
    }

    const trackId = createId('trk');
    const isDownloadAllowed = allowDownload === 'true' || allowDownload === true ? 1 : 0;
    const isLyricsLicensed = lyricsLicensed === 'true' || lyricsLicensed === true ? 1 : 0;

    await db.run(
      `INSERT INTO tracks (
         id, title, artist_id, album_id, cover_url, duration_sec, genre, language,
         release_year, provider_id, provider_track_id, source_url, audio_format, codec,
         bitrate_kbps, sample_rate_hz, bit_depth, max_quality, license_name, license_url,
         copyright_status, allow_stream, allow_download, lyrics_text, lyrics_licensed,
         is_featured, is_new_release, chart_region, uploaded_by_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local-upload', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 1, 1, ?, ?)`,
      [
        trackId,
        String(title).trim(),
        artist.id,
        albumId,
        coverUrl,
        inspected.durationSec,
        String(genre),
        String(language),
        releaseYear ? Number(releaseYear) : new Date().getFullYear(),
        trackId,
        audioFile.path,
        inspected.format,
        inspected.codec,
        inspected.bitrateKbps,
        inspected.sampleRateHz,
        inspected.bitDepth,
        inspected.maxQuality,
        String(licenseName),
        licenseUrl ? String(licenseUrl) : null,
        copyrightStatus === 'licensed_catalog' ? 'licensed_catalog' : 'artist_owned',
        isDownloadAllowed,
        isLyricsLicensed ? String(lyricsText) : null,
        isLyricsLicensed,
        ['vn', 'global', 'kpop', 'vpop', 'rap_viet'].includes(chartRegion) ? chartRegion : 'vn',
        req.user!.sub,
      ],
    );

    await db.run(
      `INSERT INTO track_sources (
         id, track_id, quality_tier, format, codec, bitrate_kbps, sample_rate_hz,
         bit_depth, file_path_or_url, file_size_bytes, mime_type, verified_real_lossless
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `${trackId}_src_0`,
        trackId,
        inspected.maxQuality,
        inspected.format,
        inspected.codec,
        inspected.bitrateKbps,
        inspected.sampleRateHz,
        inspected.bitDepth,
        audioFile.path,
        audioFile.size,
        inspected.mimeType,
        inspected.verifiedRealLossless ? 1 : 0,
      ],
    );

    const slugs = String(moodHubSlugs)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const slug of slugs) {
      const hub = await db.get<{ id: string }>('SELECT id FROM mood_hubs WHERE slug = ?', [slug]);
      if (hub) {
        await db.run(
          'INSERT INTO mood_hub_tracks (mood_hub_id, track_id, position) VALUES (?, ?, 0) ON CONFLICT DO NOTHING',
          [hub.id, trackId],
        );
      }
    }

    // Automatically index acoustic fingerprint for uploaded track
    let fingerprinted = false;
    const fp = await extractFingerprintFromFile(audioFile.path);
    if (fp) {
      await saveTrackFingerprint(db, trackId, fp);
      fingerprinted = true;
    }

    await writeAuditLog(req.user!.sub, 'UPLOAD_TRACK', 'track', trackId, {
      title,
      artistName,
      detectedQuality: inspected.maxQuality,
      codec: inspected.codec,
      bitDepth: inspected.bitDepth,
      sampleRateHz: inspected.sampleRateHz,
      fingerprinted,
    });

    res.status(201).json({
      trackId,
      inspected,
      fingerprinted,
    });
  },
);

router.patch('/tracks/:id', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const { allowStream, allowDownload, copyrightStatus, isFeatured, lyricsText, lyricsLicensed } =
    req.body || {};
  const existing = await db.get<any>('SELECT * FROM tracks WHERE id = ?', [req.params.id]);
  if (!existing) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }

  await db.run(
    `UPDATE tracks SET
       allow_stream = COALESCE(?, allow_stream),
       allow_download = COALESCE(?, allow_download),
       copyright_status = COALESCE(?, copyright_status),
       is_featured = COALESCE(?, is_featured),
       lyrics_text = COALESCE(?, lyrics_text),
       lyrics_licensed = COALESCE(?, lyrics_licensed)
     WHERE id = ?`,
    [
      allowStream !== undefined ? (allowStream ? 1 : 0) : null,
      allowDownload !== undefined ? (allowDownload ? 1 : 0) : null,
      copyrightStatus ?? null,
      isFeatured !== undefined ? (isFeatured ? 1 : 0) : null,
      lyricsText ?? null,
      lyricsLicensed !== undefined ? (lyricsLicensed ? 1 : 0) : null,
      req.params.id,
    ],
  );

  await writeAuditLog(req.user!.sub, 'UPDATE_TRACK', 'track', req.params.id, req.body || {});
  res.json({ updated: true });
});

router.delete('/tracks/:id', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  await db.run('DELETE FROM tracks WHERE id = ?', [req.params.id]);
  await writeAuditLog(req.user!.sub, 'DELETE_TRACK', 'track', req.params.id);
  res.json({ deleted: true });
});

router.post('/artists', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const { name, bio = '', country = 'VN', avatarUrl = '/covers/hub-v-pop-hot.svg', verified = true } =
    req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Artist name is required' });
    return;
  }
  const db = await getDb();
  const id = createId('art');
  const slug =
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    id.slice(-4);
  await db.run(
    `INSERT INTO artists (id, name, slug, bio, country, avatar_url, verified) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, String(name).trim(), slug, bio, country, avatarUrl, verified ? 1 : 0],
  );
  await writeAuditLog(req.user!.sub, 'CREATE_ARTIST', 'artist', id, { name });
  res.status(201).json({ id, name, slug });
});

router.post('/albums', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const { title, artistId, coverUrl = '/covers/hub-indie.svg', releaseYear, genre = 'Pop', label = 'Independent' } =
    req.body || {};
  if (!title || !artistId) {
    res.status(400).json({ error: 'Album title and artistId are required' });
    return;
  }
  const db = await getDb();
  const id = createId('alb');
  await db.run(
    `INSERT INTO albums (id, title, artist_id, cover_url, release_year, genre, label) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, String(title).trim(), artistId, coverUrl, releaseYear || new Date().getFullYear(), genre, label],
  );
  await writeAuditLog(req.user!.sub, 'CREATE_ALBUM', 'album', id, { title, artistId });
  res.status(201).json({ id, title });
});

router.patch('/mood-hubs/:id', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const { title, description, accentColor, coverUrl } = req.body || {};
  const db = await getDb();
  await db.run(
    `UPDATE mood_hubs SET
       title = COALESCE(?, title),
       description = COALESCE(?, description),
       accent_color = COALESCE(?, accent_color),
       cover_url = COALESCE(?, cover_url),
       updated_at = datetime('now')
     WHERE id = ? OR slug = ?`,
    [title ?? null, description ?? null, accentColor ?? null, coverUrl ?? null, req.params.id, req.params.id],
  );
  await writeAuditLog(req.user!.sub, 'UPDATE_MOOD_HUB', 'mood_hub', req.params.id, req.body || {});
  res.json({ updated: true });
});

router.post('/mood-hubs/:id/tracks', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const { trackId } = req.body || {};
  if (!trackId) {
    res.status(400).json({ error: 'trackId is required' });
    return;
  }
  const db = await getDb();
  await db.run(
    'INSERT INTO mood_hub_tracks (mood_hub_id, track_id, position) VALUES (?, ?, 0) ON CONFLICT DO NOTHING',
    [req.params.id, trackId],
  );
  await writeAuditLog(req.user!.sub, 'ADD_TRACK_TO_HUB', 'mood_hub', req.params.id, { trackId });
  res.json({ added: true });
});

router.delete(
  '/mood-hubs/:id/tracks/:trackId',
  requireRole('admin', 'moderator'),
  async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    await db.run('DELETE FROM mood_hub_tracks WHERE mood_hub_id = ? AND track_id = ?', [
      req.params.id,
      req.params.trackId,
    ]);
    await writeAuditLog(req.user!.sub, 'REMOVE_TRACK_FROM_HUB', 'mood_hub', req.params.id, {
      trackId: req.params.trackId,
    });
    res.json({ removed: true });
  },
);

router.get('/providers', requireRole('admin', 'moderator'), async (_req, res) => {
  const db = await getDb();
  const providers = await db.query('SELECT * FROM providers ORDER BY id ASC');
  res.json({ providers });
});

router.post('/providers/check', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const healths = await syncProvidersHealth(db);
  await writeAuditLog(req.user!.sub, 'CHECK_PROVIDERS', 'provider', null, {
    count: healths.length,
  });
  res.json({ providers: healths });
});

router.get('/catalog/sync', requireRole('admin', 'moderator'), async (_req, res) => {
  const db = await getDb();
  res.json(await getSyncState(db));
});

router.post('/catalog/sync', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  if (isSyncRunning()) {
    res.status(409).json({ error: 'Đang đồng bộ, đợi xong rồi thử lại.' });
    return;
  }
  // Chạy nền; theo dõi bằng GET /api/admin/catalog/sync
  syncRealCatalog(db).catch((err) => console.warn('[MUNICTRIS] Sync lỗi:', err?.message || err));
  await writeAuditLog(req.user!.sub, 'SYNC_REAL_CATALOG', 'catalog', null, {});
  res.status(202).json({ started: true });
});

router.get('/reports', requireRole('admin', 'moderator'), async (_req, res) => {
  const db = await getDb();
  const reports = await db.query(
    `SELECT cr.*, t.title AS track_title, t.provider_id
     FROM copyright_reports cr
     JOIN tracks t ON t.id = cr.track_id
     ORDER BY cr.created_at DESC`,
  );
  res.json({ reports });
});

router.patch('/reports/:id', requireRole('admin', 'moderator'), async (req: AuthenticatedRequest, res) => {
  const { status, resolutionNotes = '' } = req.body || {};
  if (!['open', 'reviewing', 'resolved_removed', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  const db = await getDb();
  const report = await db.get<{ id: string; track_id: string }>(
    'SELECT id, track_id FROM copyright_reports WHERE id = ?',
    [req.params.id],
  );
  if (!report) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  await db.run(
    `UPDATE copyright_reports SET status = ?, resolution_notes = ?, resolved_at = datetime('now') WHERE id = ?`,
    [status, resolutionNotes, report.id],
  );

  if (status === 'resolved_removed') {
    await db.run(
      `UPDATE tracks SET allow_stream = 0, allow_download = 0, copyright_status = 'suspended' WHERE id = ?`,
      [report.track_id],
    );
  }

  await writeAuditLog(req.user!.sub, 'RESOLVE_COPYRIGHT_REPORT', 'report', report.id, {
    status,
    trackId: report.track_id,
  });
  res.json({ updated: true });
});

router.get('/users', requireRole('admin'), async (_req, res) => {
  const db = await getDb();
  const users = await db.query(
    `SELECT id, email, username, display_name AS displayName, role, preferred_quality AS preferredQuality, is_active AS isActive, created_at AS createdAt
     FROM users ORDER BY created_at DESC`,
  );
  res.json({ users });
});

router.patch('/users/:id', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  const { role, isActive } = req.body || {};
  const db = await getDb();
  await db.run(
    `UPDATE users SET
       role = COALESCE(?, role),
       is_active = COALESCE(?, is_active),
       updated_at = datetime('now')
     WHERE id = ?`,
    [
      role && ['user', 'artist', 'moderator', 'admin'].includes(role) ? role : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      req.params.id,
    ],
  );
  await writeAuditLog(req.user!.sub, 'UPDATE_USER_ACCESS', 'user', req.params.id, { role, isActive });
  res.json({ updated: true });
});

router.get('/stream-errors', requireRole('admin', 'moderator'), async (_req, res) => {
  const db = await getDb();
  const errors = await db.query(
    `SELECT se.*, t.title AS track_title
     FROM stream_errors se
     LEFT JOIN tracks t ON t.id = se.track_id
     ORDER BY se.created_at DESC LIMIT 100`,
  );
  res.json({ errors });
});

router.get('/audit-logs', requireRole('admin'), async (_req, res) => {
  const db = await getDb();
  const logs = await db.query(
    `SELECT al.*, u.username AS actor_username
     FROM admin_audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC LIMIT 150`,
  );
  res.json({ logs });
});

router.post('/identify/index', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const result = await indexMissingCatalogFingerprints(db, 10);
  await writeAuditLog(req.user!.sub, 'INDEX_AUDIO_FINGERPRINTS', 'identify', null, result);
  res.json(result);
});

export default router;
