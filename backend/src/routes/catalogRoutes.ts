import { Router } from 'express';
import { getDb, type DatabaseAdapter } from '../db/connection.js';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getProviderAdapter, providerAdapters } from '../providers/registry.js';
import type { ProviderTrackResult } from '../providers/types.js';
import { isRealCatalogEnabled } from '../realCatalog/config.js';
import { fetchJson } from '../realCatalog/http.js';
import { importAlbumTracks, importArtistTop, searchAndImportReal } from '../realCatalog/importer.js';
import { getSyncState } from '../realCatalog/sync.js';
import { spotifyFindTrack, spotifySearchUrl } from '../realCatalog/spotify.js';
import { createId } from '../utils/crypto.js';

const router = Router();

interface RawTrackRow {
  id: string;
  title: string;
  artist_id: string;
  artist_name: string;
  artist_country: string;
  album_id: string | null;
  album_title: string | null;
  cover_url: string | null;
  duration_sec: number;
  genre: string;
  language: string;
  release_year: number | null;
  provider_id: string;
  provider_track_id: string | null;
  source_url: string;
  audio_format: string;
  codec: string;
  bitrate_kbps: number | null;
  sample_rate_hz: number | null;
  bit_depth: number | null;
  max_quality: string;
  license_name: string;
  license_url: string | null;
  copyright_status: string;
  allow_stream: number;
  allow_download: number;
  lyrics_text: string | null;
  lyrics_licensed: number;
  is_featured: number;
  is_new_release: number;
  chart_region: string;
  created_at: string;
  valid_plays?: number;
  external_url?: string | null;
  full_duration_sec?: number | null;
  isrc?: string | null;
  chart_position?: number | null;
  preview_only?: number | null;
}

export async function hydrateTracks(db: DatabaseAdapter, rows: RawTrackRow[]) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const sources = await db.query<{
    id: string;
    track_id: string;
    quality_tier: string;
    format: string;
    codec: string;
    bitrate_kbps: number | null;
    sample_rate_hz: number | null;
    bit_depth: number | null;
    file_path_or_url: string;
    file_size_bytes: number | null;
    mime_type: string;
    verified_real_lossless: number;
  }>(`SELECT * FROM track_sources WHERE track_id IN (${placeholders})`, ids);

  const sourcesByTrack = new Map<string, any[]>();
  for (const s of sources) {
    const list = sourcesByTrack.get(s.track_id) || [];
    list.push({
      id: s.id,
      qualityTier: s.quality_tier,
      format: s.format,
      codec: s.codec,
      bitrateKbps: s.bitrate_kbps,
      sampleRateHz: s.sample_rate_hz,
      bitDepth: s.bit_depth,
      fileSizeBytes: s.file_size_bytes,
      mimeType: s.mime_type,
      verifiedRealLossless: Boolean(s.verified_real_lossless),
    });
    sourcesByTrack.set(s.track_id, list);
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    artistId: r.artist_id,
    artistName: r.artist_name,
    artistCountry: r.artist_country,
    albumId: r.album_id,
    albumTitle: r.album_title,
    coverUrl: r.cover_url,
    durationSec: r.duration_sec,
    genre: r.genre,
    language: r.language,
    releaseYear: r.release_year,
    providerId: r.provider_id,
    providerTrackId: r.provider_track_id,
    audioFormat: r.audio_format,
    codec: r.codec,
    bitrateKbps: r.bitrate_kbps,
    sampleRateHz: r.sample_rate_hz,
    bitDepth: r.bit_depth,
    maxQuality: r.max_quality,
    licenseName: r.license_name,
    licenseUrl: r.license_url,
    copyrightStatus: r.copyright_status,
    allowStream: Boolean(r.allow_stream),
    allowDownload: Boolean(r.allow_download),
    lyricsText: r.lyrics_licensed ? r.lyrics_text : null,
    lyricsLicensed: Boolean(r.lyrics_licensed),
    isFeatured: Boolean(r.is_featured),
    isNewRelease: Boolean(r.is_new_release),
    chartRegion: r.chart_region,
    chartPosition: r.chart_position ?? null,
    previewOnly: Boolean(r.preview_only),
    fullDurationSec: r.full_duration_sec ?? null,
    externalUrl: r.external_url ?? null,
    isrc: r.isrc ?? null,
    validPlays: Number(r.valid_plays ?? 0),
    streamEndpoint: `/api/stream/${r.id}`,
    downloadEndpoint: r.allow_download ? `/api/tracks/${r.id}/download` : null,
    sources: sourcesByTrack.get(r.id) || [],
    createdAt: r.created_at,
  }));
}

const BASE_TRACK_SELECT = `
  SELECT t.*, a.name AS artist_name, a.country AS artist_country, al.title AS album_title,
         COALESCE((SELECT COUNT(*) FROM play_events pe WHERE pe.track_id = t.id AND pe.is_valid_play = 1), 0) AS valid_plays
  FROM tracks t
  JOIN artists a ON a.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
`;

router.get('/catalog/home', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();

  const allTrackRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT} WHERE t.allow_stream = 1 AND t.copyright_status != 'suspended'
     ORDER BY t.is_featured DESC, (t.chart_position IS NULL) ASC, t.chart_position ASC, t.created_at DESC
     LIMIT 700`,
  );
  const allTracks = await hydrateTracks(db, allTrackRows);

  // Bảng xếp hạng thật: theo thứ hạng của chart (nếu có), sau đó mới tới lượt nghe hợp lệ
  const byChart = (a: (typeof allTracks)[number], b: (typeof allTracks)[number]) =>
    (a.chartPosition ?? 9999) - (b.chartPosition ?? 9999) ||
    b.validPlays - a.validPlays ||
    Number(b.isFeatured) - Number(a.isFeatured);

  const vietnamCharts = [...allTracks]
    .filter((t) => t.chartRegion === 'vn' || t.chartRegion === 'vpop' || t.chartRegion === 'rap_viet')
    .sort(byChart)
    .slice(0, 10);

  const newReleases = allTracks.filter((t) => t.isNewRelease).slice(0, 12);
  const recommendedTracks = [...allTracks]
    .sort((a, b) => b.validPlays - a.validPlays || Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, 12);
  const internationalTracks = allTracks
    .filter((t) => t.chartRegion === 'global' || t.chartRegion === 'kpop')
    .sort(byChart)
    .slice(0, 12);
  const fullRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT} WHERE t.allow_stream = 1 AND t.provider_id IN ('audius', 'jamendo') AND t.copyright_status != 'suspended'
     ORDER BY t.created_at DESC LIMIT 24`,
  );
  const fullTracks = await hydrateTracks(db, fullRows);
  const sync = await getSyncState(db).catch(() => ({ running: false, lastSyncAt: null, realTrackCount: 0 }));

  const topArtists = await db.query<{
    id: string;
    name: string;
    slug: string;
    bio: string;
    country: string;
    avatar_url: string | null;
    verified: number;
    valid_plays: number;
    track_count: number;
  }>(
    `SELECT a.*,
            COALESCE((SELECT COUNT(*) FROM play_events pe JOIN tracks tr ON tr.id = pe.track_id WHERE tr.artist_id = a.id AND pe.is_valid_play = 1), 0) AS valid_plays,
            (SELECT COUNT(*) FROM tracks tr WHERE tr.artist_id = a.id AND tr.allow_stream = 1) AS track_count
     FROM artists a
     WHERE EXISTS (SELECT 1 FROM tracks tr WHERE tr.artist_id = a.id AND tr.allow_stream = 1)
     ORDER BY valid_plays DESC, track_count DESC, a.name ASC
     LIMIT 14`,
  );

  const featuredAlbums = await db.query<{
    id: string;
    title: string;
    artist_id: string;
    artist_name: string;
    cover_url: string | null;
    release_year: number | null;
    genre: string;
    label: string;
    track_count: number;
  }>(
    `SELECT al.*, a.name AS artist_name,
            (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id AND t.allow_stream = 1) AS track_count
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     WHERE EXISTS (SELECT 1 FROM tracks t WHERE t.album_id = al.id AND t.allow_stream = 1)
     ORDER BY al.release_year DESC, al.title ASC
     LIMIT 12`,
  );

  const featuredPlaylists = await db.query<{
    id: string;
    title: string;
    description: string;
    cover_url: string | null;
    share_slug: string | null;
    track_count: number;
  }>(
    `SELECT p.id, p.title, p.description, p.cover_url, p.share_slug,
            (SELECT COUNT(*) FROM playlist_tracks pt JOIN tracks tt ON tt.id = pt.track_id
              WHERE pt.playlist_id = p.id AND tt.allow_stream = 1) AS track_count
     FROM playlists p
     WHERE p.is_featured = 1 AND p.is_public = 1
     ORDER BY p.created_at ASC`,
  );

  const moodHubs = await db.query<{
    id: string;
    slug: string;
    title: string;
    description: string;
    cover_url: string | null;
    accent_color: string;
    sort_order: number;
    track_count: number;
  }>(
    `SELECT mh.*, (SELECT COUNT(*) FROM mood_hub_tracks mht JOIN tracks tt ON tt.id = mht.track_id
                    WHERE mht.mood_hub_id = mh.id AND tt.allow_stream = 1) AS track_count
     FROM mood_hubs mh
     ORDER BY mh.sort_order ASC`,
  );

  let recentlyPlayed: any[] = [];
  if (req.user) {
    const recentRows = await db.query<RawTrackRow>(
      `${BASE_TRACK_SELECT}
       JOIN listening_history lh ON lh.track_id = t.id
       WHERE lh.user_id = ? AND t.allow_stream = 1
       GROUP BY t.id
       ORDER BY MAX(lh.played_at) DESC
       LIMIT 10`,
      [req.user.sub],
    );
    recentlyPlayed = await hydrateTracks(db, recentRows);
  }

  res.json({
    brand: {
      name: 'MUNICTRIS',
      founder: 'NM TRISTAN',
      slogan: 'Every Sound Has a Name.',
    },
    vietnamCharts,
    topArtists: topArtists.map((a) => ({
      id: a.id,
      name: a.name,
      slug: a.slug,
      bio: a.bio,
      country: a.country,
      avatarUrl: a.avatar_url,
      verified: Boolean(a.verified),
      validPlays: Number(a.valid_plays ?? 0),
      trackCount: Number(a.track_count ?? 0),
    })),
    featuredAlbums: featuredAlbums.map((al) => ({
      id: al.id,
      title: al.title,
      artistId: al.artist_id,
      artistName: al.artist_name,
      coverUrl: al.cover_url,
      releaseYear: al.release_year,
      genre: al.genre,
      label: al.label,
      trackCount: Number(al.track_count ?? 0),
    })),
    newReleases,
    recommendedTracks,
    recentlyPlayed,
    featuredPlaylists: featuredPlaylists.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      coverUrl: p.cover_url,
      shareSlug: p.share_slug,
      trackCount: Number(p.track_count ?? 0),
    })),
    moodHubs: moodHubs.map((m) => ({
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      coverUrl: m.cover_url,
      accentColor: m.accent_color,
      sortOrder: m.sort_order,
      trackCount: Number(m.track_count ?? 0),
    })),
    internationalTracks,
    fullTracks,
    sync,
    chartsUpdatedAt: sync.lastSyncAt || new Date().toISOString(),
  });
});

router.get('/tracks', async (req, res) => {
  const db = await getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
  const quality = typeof req.query.quality === 'string' ? req.query.quality.trim() : '';
  const provider = typeof req.query.provider === 'string' ? req.query.provider.trim() : '';
  const limit = Math.min(Number(req.query.limit || 50), 100);
  const offset = Math.max(Number(req.query.offset || 0), 0);

  const conditions: string[] = ["t.allow_stream = 1", "t.copyright_status != 'suspended'"];
  const params: any[] = [];

  if (q) {
    conditions.push('(LOWER(t.title) LIKE ? OR LOWER(a.name) LIKE ? OR LOWER(t.genre) LIKE ?)');
    const like = `%${q.toLowerCase()}%`;
    params.push(like, like, like);
  }
  if (genre) {
    conditions.push('LOWER(t.genre) LIKE ?');
    params.push(`%${genre.toLowerCase()}%`);
  }
  if (quality && quality !== 'all' && quality !== 'auto') {
    conditions.push('t.max_quality = ?');
    params.push(quality);
  }
  if (provider) {
    conditions.push('t.provider_id = ?');
    params.push(provider);
  }

  params.push(limit, offset);
  const rows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY valid_plays DESC, t.is_featured DESC, t.created_at DESC LIMIT ? OFFSET ?`,
    params,
  );
  const tracks = await hydrateTracks(db, rows);
  res.json({ tracks, total: tracks.length });
});

router.get('/tracks/:id', async (req, res) => {
  const db = await getDb();
  const row = await db.get<RawTrackRow>(`${BASE_TRACK_SELECT} WHERE t.id = ?`, [req.params.id]);
  if (!row) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  const [track] = await hydrateTracks(db, [row]);
  res.json({ track });
});

router.get('/search', async (req, res) => {
  const db = await getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const includeExternal = req.query.external === 'true';

  if (!q) {
    res.json({ tracks: [], artists: [], albums: [], externalResults: [] });
    return;
  }

  // Nhạc thật: tìm trên Deezer rồi nhập luôn vào catalog để phát / yêu thích / thêm playlist.
  // Lỗi mạng thì bỏ qua, vẫn trả kết quả trong DB.
  if (isRealCatalogEnabled() && q.length >= 2) {
    try {
      await Promise.race([
        searchAndImportReal(db, q, 20),
        new Promise((_, reject) => setTimeout(() => reject(new Error('search import timeout')), 8000)),
      ]);
    } catch {
      /* offline hoặc upstream lỗi: dùng dữ liệu đã có */
    }
  }

  const like = `%${q.toLowerCase()}%`;
  const trackRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT}
     WHERE t.allow_stream = 1 AND t.copyright_status != 'suspended'
       AND (LOWER(t.title) LIKE ? OR LOWER(a.name) LIKE ? OR LOWER(t.genre) LIKE ? OR LOWER(COALESCE(al.title,'')) LIKE ?)
     ORDER BY valid_plays DESC, t.is_featured DESC, (t.chart_position IS NULL) ASC, t.chart_position ASC
     LIMIT 30`,
    [like, like, like, like],
  );
  const tracks = await hydrateTracks(db, trackRows);

  const artists = await db.query(
    `SELECT id, name, slug, bio, country, avatar_url AS avatarUrl, verified
     FROM artists WHERE LOWER(name) LIKE ? OR LOWER(bio) LIKE ? LIMIT 12`,
    [like, like],
  );

  const albums = await db.query(
    `SELECT al.id, al.title, al.artist_id AS artistId, a.name AS artistName, al.cover_url AS coverUrl, al.release_year AS releaseYear, al.genre
     FROM albums al JOIN artists a ON a.id = al.artist_id
     WHERE LOWER(al.title) LIKE ? OR LOWER(a.name) LIKE ? LIMIT 12`,
    [like, like],
  );

  let externalResults: ProviderTrackResult[] = [];
  if (includeExternal) {
    const settled = await Promise.allSettled(
      providerAdapters
        .filter((p) => p.id !== 'local-upload' && p.isConfigured())
        .map((p) => p.search(q, 6)),
    );
    externalResults = settled
      .filter((r): r is PromiseFulfilledResult<ProviderTrackResult[]> => r.status === 'fulfilled')
      .flatMap((r) => r.value);
  }

  res.json({ tracks, artists, albums, externalResults });
});

router.post('/catalog/import-provider-track', async (req, res) => {
  const { providerId, providerTrackId, chartRegion = 'global' } = req.body || {};
  if (!providerId || !providerTrackId) {
    res.status(400).json({ error: 'providerId and providerTrackId are required' });
    return;
  }

  const db = await getDb();
  const existing = await db.get<{ id: string }>(
    'SELECT id FROM tracks WHERE provider_id = ? AND provider_track_id = ?',
    [providerId, providerTrackId],
  );
  if (existing) {
    const row = await db.get<RawTrackRow>(`${BASE_TRACK_SELECT} WHERE t.id = ?`, [existing.id]);
    const [track] = row ? await hydrateTracks(db, [row]) : [];
    res.json({ track, imported: false });
    return;
  }

  const adapter = getProviderAdapter(providerId);
  if (!adapter || !adapter.isConfigured()) {
    res.status(400).json({ error: `Provider ${providerId} is unavailable or not configured` });
    return;
  }

  let item: ProviderTrackResult | null = null;
  if (providerId === 'internet-archive' && 'getItemAsTrack' in adapter) {
    item = await (adapter as any).getItemAsTrack(providerTrackId);
  } else {
    const found = await adapter.search(providerTrackId, 1);
    item = found[0] || null;
  }

  if (!item || !item.license.allowedToStream || item.sources.length === 0) {
    res.status(422).json({ error: 'Track could not be verified with an eligible streaming license' });
    return;
  }

  const artistSlug = item.artistName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || createId('artist');
  let artist = await db.get<{ id: string }>('SELECT id FROM artists WHERE slug = ?', [artistSlug]);
  if (!artist) {
    const artistId = createId('art');
    await db.run(
      `INSERT INTO artists (id, name, slug, country, avatar_url, verified) VALUES (?, ?, ?, 'Global', ?, 0)`,
      [artistId, item.artistName, artistSlug, item.coverUrl],
    );
    artist = { id: artistId };
  }

  const trackId = createId('trk');
  const primary = item.sources[0];
  await db.run(
    `INSERT INTO tracks (
       id, title, artist_id, cover_url, duration_sec, genre, language, release_year,
       provider_id, provider_track_id, source_url, audio_format, codec, bitrate_kbps,
       sample_rate_hz, bit_depth, max_quality, license_name, license_url,
       copyright_status, allow_stream, allow_download, is_new_release, chart_region
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?)`,
    [
      trackId,
      item.title,
      artist.id,
      item.coverUrl,
      item.durationSec,
      item.genre,
      item.language,
      item.releaseYear,
      item.providerId,
      item.providerTrackId,
      primary.urlOrPath,
      primary.format,
      primary.codec,
      primary.bitrateKbps,
      primary.sampleRateHz,
      primary.bitDepth,
      primary.qualityTier,
      item.license.licenseName,
      item.license.licenseUrl,
      item.license.copyrightStatus,
      item.license.allowedToDownload ? 1 : 0,
      chartRegion,
    ],
  );

  for (let i = 0; i < item.sources.length; i++) {
    const s = item.sources[i];
    await db.run(
      `INSERT INTO track_sources (
         id, track_id, quality_tier, format, codec, bitrate_kbps, sample_rate_hz,
         bit_depth, file_path_or_url, file_size_bytes, mime_type, verified_real_lossless
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `${trackId}_src_${i}`,
        trackId,
        s.qualityTier,
        s.format,
        s.codec,
        s.bitrateKbps,
        s.sampleRateHz,
        s.bitDepth,
        s.urlOrPath,
        s.fileSizeBytes,
        s.mimeType,
        s.verifiedRealLossless ? 1 : 0,
      ],
    );
  }

  const row = await db.get<RawTrackRow>(`${BASE_TRACK_SELECT} WHERE t.id = ?`, [trackId]);
  const [track] = row ? await hydrateTracks(db, [row]) : [];
  res.status(201).json({ track, imported: true });
});

/** Liên kết nghe đầy đủ: Deezer / Apple / Spotify (nếu có khoá API, không thì link tìm kiếm). */
const lyricsCache = new Map<string, { at: number; data: { plain: string | null; synced: string | null } }>();

function cleanForLyrics(title: string): string {
  return title
    .replace(/\s*[([][^)\]]*(feat|ft\.|with|remaster|live|version|prod|radio|edit)[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+(remaster|single|radio|live|from).*$/i, '')
    .trim();
}

/** Lời bài hát từ LRCLIB (cộng đồng, miễn phí, không cần khoá). */
router.get('/tracks/:id/lyrics', async (req, res) => {
  const db = await getDb();
  const row = await db.get<{ title: string; artist_name: string; full_duration_sec: number | null; duration_sec: number }>(
    `SELECT t.title, t.full_duration_sec, t.duration_sec, a.name AS artist_name
     FROM tracks t JOIN artists a ON a.id = t.artist_id WHERE t.id = ?`,
    [req.params.id],
  );
  if (!row) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  const cached = lyricsCache.get(req.params.id);
  if (cached && Date.now() - cached.at < 6 * 3600_000) {
    res.json({ ...cached.data, source: 'LRCLIB' });
    return;
  }

  const title = cleanForLyrics(row.title);
  const artist = row.artist_name;
  const dur = row.full_duration_sec || row.duration_sec;
  let found: { plainLyrics?: string | null; syncedLyrics?: string | null } | null = null;
  try {
    found = await fetchJson(
      `https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}&duration=${dur}`,
      { retries: 0, timeoutMs: 6000 },
    );
  } catch {
    /* thử tìm kiếm */
  }
  if (!found || (!found.plainLyrics && !found.syncedLyrics)) {
    try {
      const list = await fetchJson<any[]>(
        `https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`,
        { retries: 0, timeoutMs: 6000 },
      );
      found = (Array.isArray(list) ? list : []).find((x) => x?.plainLyrics || x?.syncedLyrics) || null;
    } catch {
      found = null;
    }
  }
  const data = { plain: found?.plainLyrics || null, synced: found?.syncedLyrics || null };
  lyricsCache.set(req.params.id, { at: Date.now(), data });
  res.json({ ...data, source: 'LRCLIB' });
});

const ytCache = new Map<string, { at: number; id: string | null }>();

/** Tìm video nhạc chính thức để phát bằng khung nhúng của YouTube (cần YOUTUBE_API_KEY). */
router.get('/tracks/:id/youtube', async (req, res) => {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    res.json({ videoId: null, embedUrl: null });
    return;
  }
  const db = await getDb();
  const row = await db.get<{ title: string; artist_name: string }>(
    `SELECT t.title, a.name AS artist_name FROM tracks t JOIN artists a ON a.id = t.artist_id WHERE t.id = ?`,
    [req.params.id],
  );
  if (!row) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  let hit = ytCache.get(req.params.id);
  if (!hit || Date.now() - hit.at > 24 * 3600_000) {
    const q = `${cleanForLyrics(row.title)} ${row.artist_name}`;
    const data = await fetchJson<any>(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=1&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`,
      { retries: 0, timeoutMs: 6000 },
    ).catch(() => null);
    hit = { at: Date.now(), id: data?.items?.[0]?.id?.videoId ?? null };
    // lỗi/hết hạn mức thì không nhớ lâu để thử lại sau
    if (data) ytCache.set(req.params.id, hit);
  }
  res.json({
    videoId: hit.id,
    embedUrl: hit.id ? `https://www.youtube-nocookie.com/embed/${hit.id}?playsinline=1&rel=0` : null,
  });
});

router.get('/tracks/:id/links', async (req, res) => {
  const db = await getDb();
  const row = await db.get<{
    title: string;
    isrc: string | null;
    external_url: string | null;
    provider_id: string;
    artist_name: string;
  }>(
    `SELECT t.title, t.isrc, t.external_url, t.provider_id, a.name AS artist_name
     FROM tracks t JOIN artists a ON a.id = t.artist_id WHERE t.id = ?`,
    [req.params.id],
  );
  if (!row) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  const spotify = await spotifyFindTrack({ isrc: row.isrc, title: row.title, artist: row.artist_name });
  res.json({
    source: row.provider_id,
    sourceUrl: row.external_url,
    spotify: spotify ? { url: spotify.url, embedUrl: spotify.embedUrl } : null,
    spotifySearchUrl: spotifySearchUrl(row.title, row.artist_name),
    previewOnly: row.provider_id === 'deezer' || row.provider_id === 'itunes',
  });
});

router.get('/artists/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();

  // Nghệ sĩ lấy từ Deezer: lần đầu mở thì nạp các bài nổi bật (lỗi mạng thì bỏ qua)
  if (isRealCatalogEnabled() && req.params.id.startsWith('art_dz_')) {
    const have = await db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM tracks WHERE artist_id = ? AND allow_stream = 1',
      [req.params.id],
    );
    if (Number(have?.c ?? 0) < 8) {
      await importArtistTop(db, req.params.id.slice('art_dz_'.length), 25).catch(() => 0);
    }
  }

  const artist = await db.get<any>(
    `SELECT a.*,
            (SELECT COUNT(*) FROM followed_artists fa WHERE fa.artist_id = a.id) AS followers_count,
            COALESCE((SELECT COUNT(*) FROM play_events pe JOIN tracks t ON t.id = pe.track_id WHERE t.artist_id = a.id AND pe.is_valid_play = 1), 0) AS valid_plays
     FROM artists a WHERE a.id = ? OR a.slug = ?`,
    [req.params.id, req.params.id],
  );
  if (!artist) {
    res.status(404).json({ error: 'Artist not found' });
    return;
  }

  const trackRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT} WHERE t.artist_id = ? AND t.allow_stream = 1 ORDER BY valid_plays DESC`,
    [artist.id],
  );
  const tracks = await hydrateTracks(db, trackRows);
  const albums = await db.query(
    `SELECT id, title, cover_url AS coverUrl, release_year AS releaseYear, genre, label FROM albums WHERE artist_id = ? ORDER BY release_year DESC`,
    [artist.id],
  );

  let isFollowing = false;
  if (req.user) {
    const f = await db.get(
      'SELECT 1 FROM followed_artists WHERE user_id = ? AND artist_id = ?',
      [req.user.sub, artist.id],
    );
    isFollowing = Boolean(f);
  }

  res.json({
    artist: {
      id: artist.id,
      name: artist.name,
      slug: artist.slug,
      bio: artist.bio,
      country: artist.country,
      avatarUrl: artist.avatar_url,
      verified: Boolean(artist.verified),
      followersCount: Number(artist.followers_count ?? 0),
      validPlays: Number(artist.valid_plays ?? 0),
      isFollowing,
    },
    tracks,
    albums,
  });
});

router.get('/albums/:id', async (req, res) => {
  const db = await getDb();

  if (isRealCatalogEnabled() && req.params.id.startsWith('alb_dz_')) {
    const have = await db.get<{ c: number }>(
      'SELECT COUNT(*) AS c FROM tracks WHERE album_id = ? AND allow_stream = 1',
      [req.params.id],
    );
    if (Number(have?.c ?? 0) < 4) {
      await importAlbumTracks(db, req.params.id.slice('alb_dz_'.length)).catch(() => 0);
    }
  }

  const album = await db.get<any>(
    `SELECT al.*, a.name AS artist_name FROM albums al JOIN artists a ON a.id = al.artist_id WHERE al.id = ?`,
    [req.params.id],
  );
  if (!album) {
    res.status(404).json({ error: 'Album not found' });
    return;
  }
  const trackRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT} WHERE t.album_id = ? AND t.allow_stream = 1 ORDER BY t.created_at ASC, t.id ASC`,
    [album.id],
  );
  const tracks = await hydrateTracks(db, trackRows);
  res.json({
    album: {
      id: album.id,
      title: album.title,
      artistId: album.artist_id,
      artistName: album.artist_name,
      coverUrl: album.cover_url,
      releaseYear: album.release_year,
      genre: album.genre,
      label: album.label,
    },
    tracks,
  });
});

router.get('/mood-hubs', async (_req, res) => {
  const db = await getDb();
  const hubs = await db.query<any>(
    `SELECT mh.*, (SELECT COUNT(*) FROM mood_hub_tracks mht JOIN tracks tt ON tt.id = mht.track_id
                    WHERE mht.mood_hub_id = mh.id AND tt.allow_stream = 1) AS track_count
     FROM mood_hubs mh ORDER BY mh.sort_order ASC`,
  );
  res.json({
    moodHubs: hubs.map((m) => ({
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      coverUrl: m.cover_url,
      accentColor: m.accent_color,
      sortOrder: m.sort_order,
      trackCount: Number(m.track_count ?? 0),
      updatedAt: m.updated_at,
    })),
  });
});

router.get('/mood-hubs/:slug', async (req, res) => {
  const db = await getDb();
  const hub = await db.get<any>('SELECT * FROM mood_hubs WHERE slug = ? OR id = ?', [
    req.params.slug,
    req.params.slug,
  ]);
  if (!hub) {
    res.status(404).json({ error: 'Mood Hub not found' });
    return;
  }

  const trackRows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT}
     JOIN mood_hub_tracks mht ON mht.track_id = t.id
     WHERE mht.mood_hub_id = ? AND t.allow_stream = 1 AND t.copyright_status != 'suspended'
     ORDER BY mht.position ASC, valid_plays DESC`,
    [hub.id],
  );
  const tracks = await hydrateTracks(db, trackRows);

  const artistIds = Array.from(new Set(tracks.map((t) => t.artistId)));
  let artists: any[] = [];
  if (artistIds.length > 0) {
    const placeholders = artistIds.map(() => '?').join(',');
    artists = await db.query(
      `SELECT id, name, slug, country, avatar_url AS avatarUrl, verified FROM artists WHERE id IN (${placeholders})`,
      artistIds,
    );
  }

  const playlists = await db.query(
    `SELECT id, title, description, cover_url AS coverUrl, share_slug AS shareSlug
     FROM playlists WHERE is_public = 1 AND (mood_hub_id = ? OR is_featured = 1) LIMIT 4`,
    [hub.id],
  );

  res.json({
    moodHub: {
      id: hub.id,
      slug: hub.slug,
      title: hub.title,
      description: hub.description,
      coverUrl: hub.cover_url,
      accentColor: hub.accent_color,
      updatedAt: hub.updated_at,
    },
    tracks,
    artists,
    playlists,
  });
});

router.get('/charts', async (req, res) => {
  const db = await getDb();
  const type = typeof req.query.type === 'string' ? req.query.type : 'top_50_vn';

  const chartMeta: Record<string, { title: string; filterSql: string; limit: number }> = {
    top_50_vn: {
      title: 'Top 50 Việt Nam',
      filterSql: "AND t.chart_region IN ('vn', 'vpop', 'rap_viet')",
      limit: 50,
    },
    top_100_global: {
      title: 'Top 100 Quốc Tế',
      filterSql: '',
      limit: 100,
    },
    top_rap_viet: {
      title: 'Top Rap Việt',
      filterSql: "AND (t.chart_region = 'rap_viet' OR LOWER(t.genre) LIKE '%rap%' OR LOWER(t.genre) LIKE '%hip-hop%')",
      limit: 50,
    },
    top_vpop: {
      title: 'Top V-Pop',
      filterSql: "AND t.chart_region IN ('vpop', 'vn')",
      limit: 50,
    },
    top_kpop: {
      title: 'Top K-Pop',
      filterSql: "AND (t.chart_region = 'kpop' OR LOWER(t.genre) LIKE '%k-pop%')",
      limit: 50,
    },
    trending: {
      title: 'Trending Songs (24h Valid Plays)',
      filterSql: '',
      limit: 50,
    },
    rising_artists: {
      title: 'Rising Artists',
      filterSql: '',
      limit: 30,
    },
  };

  const cfg = chartMeta[type] || chartMeta.top_50_vn;

  if (type === 'rising_artists') {
    const artists = await db.query<any>(
      `SELECT a.id, a.name, a.slug, a.country, a.avatar_url AS avatarUrl, a.verified,
              COALESCE((SELECT COUNT(*) FROM play_events pe JOIN tracks t ON t.id = pe.track_id WHERE t.artist_id = a.id AND pe.is_valid_play = 1), 0) AS validPlays,
              (SELECT COUNT(*) FROM tracks t WHERE t.artist_id = a.id AND t.allow_stream = 1) AS trackCount
       FROM artists a
       ORDER BY validPlays DESC, trackCount DESC, a.created_at DESC
       LIMIT ?`,
      [cfg.limit],
    );
    res.json({
      type,
      title: cfg.title,
      source: 'Lượt nghe hợp lệ (≥15s) trên MUNICTRIS',
      updatedAt: new Date().toISOString(),
      tracks: [],
      artists,
    });
    return;
  }

  const rows = await db.query<RawTrackRow>(
    `${BASE_TRACK_SELECT}
     WHERE t.allow_stream = 1 AND t.copyright_status != 'suspended' ${cfg.filterSql}
     ORDER BY ${type === 'trending' ? 'valid_plays DESC, (t.chart_position IS NULL) ASC, t.chart_position ASC' : 'valid_plays DESC, (t.chart_position IS NULL) ASC, t.chart_position ASC, t.is_featured DESC'}, t.created_at DESC
     LIMIT ?`,
    [cfg.limit],
  );
  const tracks = await hydrateTracks(db, rows);

  res.json({
    type,
    title: cfg.title,
    source: 'Thứ hạng từ Apple Music & Deezer, cộng lượt nghe hợp lệ (≥15s) trên MUNICTRIS',
    updatedAt: new Date().toISOString(),
    tracks,
    artists: [],
  });
});

router.get('/providers', async (_req, res) => {
  const db = await getDb();
  const rows = await db.query('SELECT * FROM providers ORDER BY id ASC');
  res.json({ providers: rows });
});

export default router;
