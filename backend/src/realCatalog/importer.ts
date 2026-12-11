/**
 * Ghi bài hát / nghệ sĩ / album "thật" (từ Deezer, Apple) vào database của MUNICTRIS.
 *
 * Quy ước:
 *  - id ổn định:  trk_dz_<id>, art_dz_<id>, alb_dz_<id>  (Apple: trk_it_*, art_it_*, alb_it_*)
 *  - Chỉ có bản NGHE THỬ 30 giây  -> preview_only = 1, duration_sec = 30
 *  - Độ dài bài đầy đủ lưu ở full_duration_sec, link bài đầy đủ ở external_url
 *  - Nguồn Deezer lưu "deezer:<id>" (URL preview hết hạn nên được lấy mới lúc phát)
 */
import type { DatabaseAdapter, DbParam } from '../db/connection.js';
import {
  dzArtistPicture,
  dzArtistTop,
  dzAlbum,
  dzCover,
  dzSearchArtists,
  dzSearchTracks,
  type DzAlbum,
  type DzArtist,
  type DzTrack,
} from './deezer.js';
import { appleArtwork, type ItunesSong } from './itunes.js';
import { auArtwork, auAvatar, auSearchTracks, type AuTrack } from './audius.js';
import { jmSearch, type JmTrack } from './jamendo.js';

export type ChartRegion = 'vn' | 'global' | 'kpop' | 'vpop' | 'rap_viet';

export interface ImportOptions {
  chartRegion?: ChartRegion;
  chartPosition?: number | null;
  genre?: string;
  language?: string;
  country?: string;
  featured?: boolean;
  isNew?: boolean;
}

export interface ImportFallback {
  artist?: DzArtist;
  album?: DzAlbum;
}

export const DEEZER_LICENSE_URL = 'https://developers.deezer.com/termsofuse';
export const APPLE_LICENSE_URL = 'https://www.apple.com/legal/internet-services/itunes/';

export async function ensureRealProviders(db: DatabaseAdapter): Promise<void> {
  const rows: [string, string, string, string][] = [
    [
      'deezer',
      'Deezer (nghe thử 30 giây)',
      'deezer_public_api',
      'Chỉ phát bản nghe thử 30 giây theo API công khai của Deezer. Không tải xuống, không phát lại bài đầy đủ.',
    ],
    [
      'itunes',
      'Apple Music / iTunes (nghe thử 30 giây)',
      'itunes_public_api',
      'Chỉ phát bản nghe thử 30 giây theo iTunes Search API của Apple. Không tải xuống.',
    ],
    [
      'jamendo',
      'Jamendo (nhạc Creative Commons, nghe đầy đủ)',
      'jamendo_public_api',
      'Phát trọn bài nhạc Creative Commons theo API công khai của Jamendo. Không tải xuống.',
    ],
    [
      'audius',
      'Audius (nghe đầy đủ, nghệ sĩ độc lập)',
      'audius_public_api',
      'Phát trọn bài theo API công khai của Audius, chỉ với bài nghệ sĩ cho phép phát. Không tải xuống.',
    ],
  ];
  for (const [id, name, type, policy] of rows) {
    await db.run(
      `INSERT INTO providers (id, name, adapter_type, enabled, config_status, requires_env_keys, license_policy)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      [id, name, type, 1, 'active', '[]', policy],
    );
  }
}

function yearOf(date?: string | null): number | null {
  const m = /^(\d{4})/.exec(date || '');
  const y = m ? Number(m[1]) : NaN;
  return Number.isFinite(y) && y > 1900 ? y : null;
}

async function upsertArtistRow(
  db: DatabaseAdapter,
  id: string,
  name: string,
  slug: string,
  avatarUrl: string | null,
  country: string,
): Promise<void> {
  await db.run(
    `INSERT INTO artists (id, name, slug, bio, country, avatar_url, verified)
     VALUES (?, ?, ?, '', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       avatar_url = COALESCE(excluded.avatar_url, artists.avatar_url),
       country = CASE WHEN excluded.country <> 'Global' THEN excluded.country ELSE artists.country END`,
    [id, name, slug, country, avatarUrl, 1],
  );
}

async function upsertAlbumRow(
  db: DatabaseAdapter,
  id: string,
  title: string,
  artistId: string,
  cover: string | null,
  year: number | null,
  genre: string,
): Promise<void> {
  await db.run(
    `INSERT INTO albums (id, title, artist_id, cover_url, release_year, genre, label)
     VALUES (?, ?, ?, ?, ?, ?, '')
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       cover_url = COALESCE(excluded.cover_url, albums.cover_url),
       release_year = COALESCE(excluded.release_year, albums.release_year)`,
    [id, title, artistId, cover, year, genre],
  );
}

const TRACK_UPDATE_ON_CONFLICT = `
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title,
    album_id = COALESCE(excluded.album_id, tracks.album_id),
    cover_url = COALESCE(excluded.cover_url, tracks.cover_url),
    external_url = COALESCE(excluded.external_url, tracks.external_url),
    full_duration_sec = COALESCE(excluded.full_duration_sec, tracks.full_duration_sec),
    isrc = COALESCE(excluded.isrc, tracks.isrc),
    release_year = COALESCE(excluded.release_year, tracks.release_year),
    chart_region = CASE
      WHEN tracks.chart_position IS NOT NULL THEN tracks.chart_region
      WHEN excluded.chart_region = 'global' THEN tracks.chart_region
      ELSE excluded.chart_region END,
    chart_position = COALESCE(tracks.chart_position, excluded.chart_position),
    is_featured = CASE WHEN excluded.is_featured = 1 THEN 1 ELSE tracks.is_featured END,
    is_new_release = CASE WHEN excluded.is_new_release = 1 THEN 1 ELSE tracks.is_new_release END`;

async function insertTrackRow(db: DatabaseAdapter, fields: Record<string, DbParam>): Promise<void> {
  const cols = Object.keys(fields);
  await db.run(
    `INSERT INTO tracks (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ${TRACK_UPDATE_ON_CONFLICT}`,
    cols.map((c) => fields[c]),
  );
}

async function upsertSourceRow(
  db: DatabaseAdapter,
  trackId: string,
  fmt: { format: string; codec: string; bitrate: number | null; sampleRate: number | null; mime: string },
  target: string,
): Promise<void> {
  await db.run(
    `INSERT INTO track_sources (
       id, track_id, quality_tier, format, codec, bitrate_kbps, sample_rate_hz,
       bit_depth, file_path_or_url, file_size_bytes, mime_type, verified_real_lossless
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET file_path_or_url = excluded.file_path_or_url`,
    [`${trackId}_src_0`, trackId, 'standard', fmt.format, fmt.codec, fmt.bitrate, fmt.sampleRate, null, target, null, fmt.mime, 0],
  );
}

/** Ghi một bài của Deezer. Trả về id nội bộ, hoặc null nếu không phát được (không có preview). */
export async function upsertDeezerTrack(
  db: DatabaseAdapter,
  t: DzTrack,
  opts: ImportOptions = {},
  fallback: ImportFallback = {},
): Promise<string | null> {
  if (!t || !t.id || !t.title) return null;
  if (typeof t.preview !== 'string' || !t.preview.startsWith('http')) return null;

  const artist = t.artist?.id ? t.artist : fallback.artist;
  if (!artist?.id) return null;
  const album = t.album?.id ? t.album : fallback.album;

  const artistId = `art_dz_${artist.id}`;
  const photo =
    dzArtistPicture(artist) ??
    (fallback.artist?.id === artist.id ? dzArtistPicture(fallback.artist) : null);
  await upsertArtistRow(db, artistId, artist.name, `dz-${artist.id}`, photo, opts.country ?? 'Global');

  const genre = opts.genre ?? 'Pop';
  const cover = dzCover(album);
  let albumId: string | null = null;
  if (album?.id) {
    albumId = `alb_dz_${album.id}`;
    await upsertAlbumRow(db, albumId, album.title, artistId, cover, yearOf(album.release_date ?? t.release_date), genre);
  }

  const trackId = `trk_dz_${t.id}`;
  await insertTrackRow(db, {
    id: trackId,
    title: t.title_short || t.title,
    artist_id: artistId,
    album_id: albumId,
    cover_url: cover,
    duration_sec: 30,
    genre,
    language: opts.language ?? 'International',
    release_year: yearOf(t.release_date ?? album?.release_date),
    provider_id: 'deezer',
    provider_track_id: String(t.id),
    source_url: `deezer:${t.id}`,
    audio_format: 'MP3',
    codec: 'MP3',
    bitrate_kbps: 128,
    sample_rate_hz: 44100,
    bit_depth: null,
    max_quality: 'standard',
    license_name: 'Deezer · nghe thử 30 giây',
    license_url: DEEZER_LICENSE_URL,
    copyright_status: 'licensed_catalog',
    allow_stream: 1,
    allow_download: 0,
    lyrics_licensed: 0,
    is_featured: opts.featured ? 1 : 0,
    is_new_release: opts.isNew ? 1 : 0,
    chart_region: opts.chartRegion ?? 'global',
    external_url: t.link || `https://www.deezer.com/track/${t.id}`,
    full_duration_sec: Number.isFinite(t.duration) && t.duration > 0 ? Math.round(t.duration) : null,
    isrc: t.isrc || null,
    chart_position: opts.chartPosition ?? null,
    preview_only: 1,
  });
  await upsertSourceRow(
    db,
    trackId,
    { format: 'MP3', codec: 'MP3', bitrate: 128, sampleRate: 44100, mime: 'audio/mpeg' },
    `deezer:${t.id}`,
  );
  return trackId;
}

/** Dự phòng khi bài của Apple Music chart không có trên Deezer: dùng thẳng preview của Apple. */
export async function upsertItunesTrack(
  db: DatabaseAdapter,
  s: ItunesSong,
  opts: ImportOptions = {},
): Promise<string | null> {
  if (!s?.trackId || !s.trackName || !s.artistId) return null;
  if (typeof s.previewUrl !== 'string' || !s.previewUrl.startsWith('http')) return null;

  const artistId = `art_it_${s.artistId}`;
  await upsertArtistRow(db, artistId, s.artistName, `it-${s.artistId}`, null, opts.country ?? 'Global');

  const genre = opts.genre ?? s.primaryGenreName ?? 'Pop';
  const cover = appleArtwork(s.artworkUrl100, 600);
  let albumId: string | null = null;
  if (s.collectionId && s.collectionName) {
    albumId = `alb_it_${s.collectionId}`;
    await upsertAlbumRow(db, albumId, s.collectionName, artistId, cover, yearOf(s.releaseDate), genre);
  }

  const trackId = `trk_it_${s.trackId}`;
  await insertTrackRow(db, {
    id: trackId,
    title: s.trackName,
    artist_id: artistId,
    album_id: albumId,
    cover_url: cover,
    duration_sec: 30,
    genre,
    language: opts.language ?? 'International',
    release_year: yearOf(s.releaseDate),
    provider_id: 'itunes',
    provider_track_id: String(s.trackId),
    source_url: s.previewUrl,
    audio_format: 'M4A',
    codec: 'AAC',
    bitrate_kbps: null,
    sample_rate_hz: 44100,
    bit_depth: null,
    max_quality: 'standard',
    license_name: 'Apple Music · nghe thử 30 giây',
    license_url: APPLE_LICENSE_URL,
    copyright_status: 'licensed_catalog',
    allow_stream: 1,
    allow_download: 0,
    lyrics_licensed: 0,
    is_featured: opts.featured ? 1 : 0,
    is_new_release: opts.isNew ? 1 : 0,
    chart_region: opts.chartRegion ?? 'global',
    external_url: s.trackViewUrl || null,
    full_duration_sec: s.trackTimeMillis ? Math.round(s.trackTimeMillis / 1000) : null,
    isrc: null,
    chart_position: opts.chartPosition ?? null,
    preview_only: 1,
  });
  await upsertSourceRow(
    db,
    trackId,
    { format: 'M4A', codec: 'AAC', bitrate: null, sampleRate: 44100, mime: 'audio/mp4' },
    s.previewUrl,
  );
  return trackId;
}

export async function linkTrackToHub(
  db: DatabaseAdapter,
  hubId: string,
  trackId: string,
  position: number,
): Promise<void> {
  await db.run(
    `INSERT INTO mood_hub_tracks (mood_hub_id, track_id, position) VALUES (?, ?, ?)
     ON CONFLICT(mood_hub_id, track_id) DO UPDATE SET position = excluded.position`,
    [hubId, trackId, position],
  );
}

// ---------------------------------------------------------------------------
// Tìm kiếm trực tiếp: kết quả Deezer được nhập luôn vào catalog để phát/yêu thích/thêm playlist
// ---------------------------------------------------------------------------
export interface SearchImportResult {
  trackIds: string[];
  artistIds: string[];
}

export async function searchAndImportReal(
  db: DatabaseAdapter,
  query: string,
  trackLimit = 20,
): Promise<SearchImportResult> {
  const q = query.trim();
  if (!q) return { trackIds: [], artistIds: [] };

  const [tracks, artists, auTracks, jmTracks] = await Promise.all([
    dzSearchTracks(q, trackLimit).catch(() => [] as DzTrack[]),
    dzSearchArtists(q, 6).catch(() => [] as DzArtist[]),
    auSearchTracks(q, 8).catch(() => [] as AuTrack[]),
    jmSearch(q, 8).catch(() => [] as JmTrack[]),
  ]);

  await ensureRealProviders(db);
  const trackIds: string[] = [];
  const seen = new Set<number>();
  for (const t of tracks) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    const id = await upsertDeezerTrack(db, t);
    if (id) trackIds.push(id);
  }

  for (const t of jmTracks) {
    const id = await upsertJamendoTrack(db, t);
    if (id) trackIds.push(id);
  }

  for (const t of auTracks) {
    const id = await upsertAudiusTrack(db, t);
    if (id) trackIds.push(id);
  }

  const artistIds: string[] = [];
  for (const a of artists) {
    if (!a?.id || !a.name) continue;
    const id = `art_dz_${a.id}`;
    await upsertArtistRow(db, id, a.name, `dz-${a.id}`, dzArtistPicture(a), 'Global');
    artistIds.push(id);
  }
  return { trackIds, artistIds };
}

/** Khi mở trang nghệ sĩ: nạp các bài nổi bật của nghệ sĩ đó. */
export async function importArtistTop(db: DatabaseAdapter, deezerArtistId: string, limit = 25): Promise<number> {
  const tracks = await dzArtistTop(deezerArtistId, limit);
  await ensureRealProviders(db);
  let n = 0;
  for (const t of tracks) {
    if (await upsertDeezerTrack(db, t)) n++;
  }
  return n;
}

/** Khi mở trang album: nạp toàn bộ bài của album. */
export async function importAlbumTracks(db: DatabaseAdapter, deezerAlbumId: string): Promise<number> {
  const album = await dzAlbum(deezerAlbumId);
  const list = album?.tracks?.data ?? [];
  await ensureRealProviders(db);
  let n = 0;
  for (const t of list) {
    if (await upsertDeezerTrack(db, t, {}, { artist: album.artist, album })) n++;
  }
  return n;
}

/** Bài của Audius: phát TRỌN BÀI (không phải bản nghe thử). Id: trk_au_<id>. */
export async function upsertAudiusTrack(
  db: DatabaseAdapter,
  t: AuTrack,
  opts: ImportOptions = {},
): Promise<string | null> {
  if (!t?.id || !t.title || !t.user?.id) return null;
  if (t.is_streamable === false || t.is_delete) return null;
  const dur = Math.round(Number(t.duration) || 0);
  if (dur < 20) return null;

  const artistId = `art_au_${t.user.id}`;
  await upsertArtistRow(db, artistId, t.user.name || t.user.handle || 'Nghệ sĩ Audius', `au-${t.user.id}`, auAvatar(t), 'Global');

  const trackId = `trk_au_${t.id}`;
  const genre = t.genre || opts.genre || 'Indie';
  await insertTrackRow(db, {
    id: trackId,
    title: t.title,
    artist_id: artistId,
    album_id: null,
    cover_url: auArtwork(t),
    duration_sec: dur,
    genre,
    language: opts.language ?? 'International',
    release_year: null,
    provider_id: 'audius',
    provider_track_id: String(t.id),
    source_url: `audius:${t.id}`,
    audio_format: 'MP3',
    codec: 'MP3',
    bitrate_kbps: 320,
    sample_rate_hz: 44100,
    bit_depth: null,
    max_quality: 'standard',
    license_name: 'Audius · nghe đầy đủ',
    license_url: 'https://audius.co/legal/terms-of-use',
    copyright_status: 'licensed_catalog',
    allow_stream: 1,
    allow_download: 0,
    lyrics_licensed: 0,
    is_featured: 0,
    is_new_release: 0,
    chart_region: opts.chartRegion ?? 'global',
    external_url: t.permalink ? `https://audius.co${t.permalink}` : null,
    full_duration_sec: dur,
    isrc: null,
    chart_position: null,
    preview_only: 0,
  });
  await upsertSourceRow(
    db,
    trackId,
    { format: 'MP3', codec: 'MP3', bitrate: 320, sampleRate: 44100, mime: 'audio/mpeg' },
    `audius:${t.id}`,
  );
  return trackId;
}

/** Bài của Jamendo (Creative Commons): phát TRỌN BÀI. Id: trk_jm_<id>. */
export async function upsertJamendoTrack(
  db: DatabaseAdapter,
  t: JmTrack,
  opts: ImportOptions = {},
): Promise<string | null> {
  if (!t?.id || !t.name || !t.audio || !t.artist_id) return null;
  const dur = Math.round(Number(t.duration) || 0);
  if (dur < 20) return null;

  const artistId = `art_jm_${t.artist_id}`;
  await upsertArtistRow(db, artistId, t.artist_name || 'Nghệ sĩ Jamendo', `jm-${t.artist_id}`, null, 'Global');

  const trackId = `trk_jm_${t.id}`;
  const genre = t.musicinfo?.tags?.genres?.[0] || opts.genre || 'Indie';
  await insertTrackRow(db, {
    id: trackId,
    title: t.name,
    artist_id: artistId,
    album_id: null,
    cover_url: t.image || null,
    duration_sec: dur,
    genre,
    language: opts.language ?? 'International',
    release_year: null,
    provider_id: 'jamendo',
    provider_track_id: String(t.id),
    source_url: t.audio,
    audio_format: 'MP3',
    codec: 'MP3',
    bitrate_kbps: 128,
    sample_rate_hz: 44100,
    bit_depth: null,
    max_quality: 'standard',
    license_name: 'Creative Commons · nghe đầy đủ',
    license_url: t.license_ccurl || 'https://creativecommons.org/licenses/',
    copyright_status: 'licensed_catalog',
    allow_stream: 1,
    allow_download: 0,
    lyrics_licensed: 0,
    is_featured: 0,
    is_new_release: 0,
    chart_region: opts.chartRegion ?? 'global',
    external_url: t.shareurl || null,
    full_duration_sec: dur,
    isrc: null,
    chart_position: null,
    preview_only: 0,
  });
  await upsertSourceRow(
    db,
    trackId,
    { format: 'MP3', codec: 'MP3', bitrate: 128, sampleRate: 44100, mime: 'audio/mpeg' },
    t.audio,
  );
  return trackId;
}
