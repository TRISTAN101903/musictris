/**
 * Đồng bộ "nhạc thật" vào MUNICTRIS:
 *  1. Bảng xếp hạng Apple Music Việt Nam  -> ghép với bản Deezer (ảnh bìa đẹp, ảnh nghệ sĩ, preview)
 *  2. Bảng xếp hạng toàn cầu của Deezer
 *  3. 13 Mood Hub (từ chart theo thể loại + tìm theo nghệ sĩ)
 *  4. Playlist nổi bật cho trang chủ
 *
 * Nguyên tắc an toàn:
 *  - Lấy dữ liệu về bộ nhớ TRƯỚC; nếu mạng lỗi hoàn toàn thì KHÔNG đụng gì tới DB.
 *  - Từng mục lỗi (một hub, một nghệ sĩ) chỉ bị bỏ qua, không làm hỏng cả lượt.
 *  - Chỉ động vào dòng của provider 'deezer' / 'itunes' (không đụng nhạc bạn tự tải lên).
 */
import type { DatabaseAdapter } from '../db/connection.js';
import { VERIFIED_SEED_TRACKS } from '../db/seed.js';
import { chartCountry, isExpandEnabled, keepCreativeCommonsSeed, syncMaxAgeHours } from './config.js';
import { expandCatalog } from './expand.js';
import {
  DEEZER_GENRES,
  dzChartTracks,
  dzSearchArtists,
  dzSearchByArtist,
  dzSearchTracks,
  dzArtistPicture,
  type DzTrack,
} from './deezer.js';
import {
  ensureRealProviders,
  linkTrackToHub,
  upsertDeezerTrack,
  upsertItunesTrack,
  type ChartRegion,
} from './importer.js';
import { mapLimit, normalizeText } from './http.js';
import { fetchAppleChart, itunesLookup, type AppleChartItem, type ItunesSong } from './itunes.js';

export interface SyncStats {
  startedAt: string;
  finishedAt: string;
  vnChartTracks: number;
  globalChartTracks: number;
  hubsFilled: number;
  playlists: number;
  realTracksTotal: number;
  errors: string[];
}

const META_LAST_SYNC = 'real_catalog_last_sync';

// ---------------------------------------------------------------------------
// Kế hoạch cho 13 Mood Hub
// ---------------------------------------------------------------------------
type HubSource =
  | { kind: 'chart'; genreId: number; take: number }
  | { kind: 'query'; q: string; take: number }
  | { kind: 'artists'; names: string[]; perArtist: number };

interface HubPlan {
  genre: string;
  language: string;
  region: ChartRegion;
  country: string;
  limit: number;
  /** Gán chart_position theo độ phổ biến (cho K-Pop / Rap Việt) */
  ranked?: boolean;
  sources: HubSource[];
}

export const HUB_PLANS: Record<string, HubPlan> = {
  'us-uk-hits': {
    genre: 'Pop',
    language: 'English',
    region: 'global',
    country: 'Global',
    limit: 30,
    sources: [
      { kind: 'chart', genreId: DEEZER_GENRES.pop, take: 25 },
      { kind: 'chart', genreId: DEEZER_GENRES.alternative, take: 8 },
    ],
  },
  'rap-viet': {
    genre: 'Rap Việt',
    language: 'Tiếng Việt',
    region: 'rap_viet',
    country: 'VN',
    limit: 30,
    ranked: true,
    sources: [
      {
        kind: 'artists',
        perArtist: 3,
        names: ['Đen', 'HIEUTHUHAI', 'MCK', 'Tlinh', 'Wxrdie', 'Obito', 'B Ray', 'Karik', 'Binz', 'Low G', 'Rhymastic', 'Suboi', 'Andree Right Hand', 'RPT MCK'],
      },
    ],
  },
  'k-pop': {
    genre: 'K-Pop',
    language: 'Korean',
    region: 'kpop',
    country: 'KR',
    limit: 30,
    ranked: true,
    sources: [
      {
        kind: 'artists',
        perArtist: 3,
        names: ['NewJeans', 'BLACKPINK', 'BTS', 'aespa', 'IVE', 'LE SSERAFIM', 'Stray Kids', 'SEVENTEEN', 'TWICE', '(G)I-DLE', 'ITZY', 'TXT', 'JENNIE', 'ROSÉ'],
      },
    ],
  },
  edm: {
    genre: 'EDM',
    language: 'Instrumental',
    region: 'global',
    country: 'Global',
    limit: 30,
    sources: [
      { kind: 'chart', genreId: DEEZER_GENRES.electro, take: 22 },
      { kind: 'chart', genreId: DEEZER_GENRES.dance, take: 10 },
    ],
  },
  vinahouse: {
    genre: 'Vinahouse',
    language: 'Tiếng Việt',
    region: 'global',
    country: 'VN',
    limit: 24,
    sources: [
      { kind: 'query', q: 'vinahouse', take: 12 },
      { kind: 'query', q: 'nhạc vinahouse', take: 10 },
      { kind: 'query', q: 'việt mix remix', take: 10 },
    ],
  },
  'lofi-chill': {
    genre: 'Lo-fi',
    language: 'Instrumental',
    region: 'global',
    country: 'Global',
    limit: 24,
    sources: [
      { kind: 'query', q: 'lofi hip hop chill', take: 12 },
      { kind: 'query', q: 'lofi chill beats', take: 12 },
      { kind: 'query', q: 'lofi nhạc việt', take: 8 },
    ],
  },
  acoustic: {
    genre: 'Acoustic',
    language: 'International',
    region: 'global',
    country: 'Global',
    limit: 26,
    sources: [
      { kind: 'artists', perArtist: 4, names: ['Ed Sheeran', 'Passenger', 'Jason Mraz', 'Hà Anh Tuấn', 'Thùy Chi', 'Phan Mạnh Quỳnh', 'Tạ Quang Thắng'] },
    ],
  },
  indie: {
    genre: 'Indie',
    language: 'International',
    region: 'global',
    country: 'Global',
    limit: 26,
    sources: [
      { kind: 'artists', perArtist: 3, names: ['Cigarettes After Sex', 'Arctic Monkeys', 'Phoebe Bridgers', 'Mac DeMarco', 'Vũ.', 'Ngọt', 'Cá Hồi Hoang', 'Chillies', 'The Neighbourhood'] },
    ],
  },
  'sad-music': {
    genre: 'Ballad buồn',
    language: 'International',
    region: 'global',
    country: 'Global',
    limit: 26,
    sources: [
      { kind: 'artists', perArtist: 3, names: ['Adele', 'Lewis Capaldi', 'Billie Eilish', 'Hoàng Dũng', 'Vũ.', 'Phan Mạnh Quỳnh', 'Văn Mai Hương', 'Hoài Lâm'] },
    ],
  },
  'love-songs': {
    genre: 'Love Songs',
    language: 'International',
    region: 'global',
    country: 'Global',
    limit: 26,
    sources: [
      { kind: 'artists', perArtist: 3, names: ['Taylor Swift', 'Bruno Mars', 'Ed Sheeran', 'Bích Phương', 'Mỹ Tâm', 'Hòa Minzy', 'Erik', 'Noo Phước Thịnh'] },
    ],
  },
  'study-music': {
    genre: 'Focus / Study',
    language: 'Instrumental',
    region: 'global',
    country: 'Global',
    limit: 24,
    sources: [
      { kind: 'artists', perArtist: 4, names: ['Ludovico Einaudi', 'Yiruma', 'Joe Hisaishi', 'Nujabes', 'Tycho'] },
      { kind: 'query', q: 'lofi study focus', take: 8 },
    ],
  },
  'night-drive': {
    genre: 'Night Drive',
    language: 'International',
    region: 'global',
    country: 'Global',
    limit: 24,
    sources: [
      { kind: 'artists', perArtist: 3, names: ['The Weeknd', 'Kavinsky', 'Dua Lipa', 'Daft Punk', 'Gunship', 'FM-84'] },
    ],
  },
};

/** V-Pop Hot dùng bảng xếp hạng Apple Music VN; nếu chart lỗi thì dự phòng bằng các nghệ sĩ này. */
const VPOP_FALLBACK_ARTISTS = ['Sơn Tùng M-TP', 'HIEUTHUHAI', 'MONO', 'Hoàng Dũng', 'AMEE', 'Bích Phương', 'Đen', 'Min', 'Jack - J97', 'Mỹ Tâm', 'Vũ.', 'Orange'];

// ---------------------------------------------------------------------------
// Tiện ích so khớp
// ---------------------------------------------------------------------------
function cleanQueryPart(s: string): string {
  return s.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
}

function firstArtist(name: string): string {
  return name.split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\bvà\b)\s*/i)[0]?.trim() || name;
}

function artistMatches(dzName: string, wanted: string): boolean {
  const a = normalizeText(dzName);
  const w = normalizeText(wanted);
  if (!a || !w) return false;
  if (a === w) return true;
  if (a.startsWith(`${w} `) || a.endsWith(` ${w}`)) return true;
  if (w.startsWith(`${a} `) || w.endsWith(` ${a}`)) return true;
  return w.includes(' ') && (a.includes(w) || w.includes(a));
}

function titleMatches(dzTitle: string, wanted: string): boolean {
  const a = normalizeText(dzTitle);
  const w = normalizeText(wanted);
  if (!a || !w) return false;
  if (a === w) return true;
  if (Math.min(a.length, w.length) >= 4 && (a.startsWith(w) || w.startsWith(a))) return true;
  return false;
}

function isRecent(dateStr: string | undefined, days = 120): boolean {
  const t = Date.parse(dateStr || '');
  return Number.isFinite(t) && Date.now() - t >= 0 && Date.now() - t <= days * 86400_000;
}

/** Ghép một bài trong bảng xếp hạng Apple với bài tương ứng trên Deezer. */
async function findOnDeezer(item: AppleChartItem): Promise<DzTrack | null> {
  const artist = firstArtist(item.artistName);
  try {
    const results = await dzSearchTracks(
      `track:"${cleanQueryPart(item.name)}" artist:"${cleanQueryPart(artist)}"`,
      5,
    );
    return (
      results.find(
        (r) => r.preview && titleMatches(r.title_short || r.title, item.name) && artistMatches(r.artist?.name || '', artist),
      ) || null
    );
  } catch {
    return null;
  }
}

/** Xen kẽ nhiều danh sách để không có 3 bài liên tiếp của cùng một nghệ sĩ. */
function interleave(lists: DzTrack[][], limit: number): DzTrack[] {
  const out: DzTrack[] = [];
  const seen = new Set<number>();
  const maxLen = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < maxLen && out.length < limit; i++) {
    for (const list of lists) {
      const t = list[i];
      if (t && t.preview && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
        if (out.length >= limit) break;
      }
    }
  }
  return out;
}

async function gatherHubTracks(plan: HubPlan, errors: string[], hubSlug: string): Promise<DzTrack[]> {
  const lists: DzTrack[][] = [];
  for (const source of plan.sources) {
    try {
      if (source.kind === 'chart') {
        lists.push((await dzChartTracks(source.genreId, source.take)).slice(0, source.take));
      } else if (source.kind === 'query') {
        lists.push((await dzSearchTracks(source.q, source.take)).slice(0, source.take));
      } else {
        const perArtist: DzTrack[][] = [];
        for (const name of source.names) {
          try {
            const found = await dzSearchByArtist(name, source.perArtist + 3);
            perArtist.push(found.filter((t) => artistMatches(t.artist?.name || '', name)).slice(0, source.perArtist));
          } catch {
            // một nghệ sĩ lỗi thì bỏ qua
          }
        }
        // đã xen kẽ theo nghệ sĩ: mỗi "list" là 1 nghệ sĩ
        lists.push(...perArtist);
      }
    } catch (err) {
      errors.push(`hub ${hubSlug}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return interleave(lists, plan.limit);
}

// ---------------------------------------------------------------------------
// Ghi DB
// ---------------------------------------------------------------------------
async function setMeta(db: DatabaseAdapter, key: string, value: string): Promise<void> {
  await db.run(
    `INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()],
  );
}

async function getMeta(db: DatabaseAdapter, key: string): Promise<string | null> {
  const row = await db.get<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

async function setHubCover(db: DatabaseAdapter, hubId: string): Promise<void> {
  const first = await db.get<{ cover_url: string | null }>(
    `SELECT t.cover_url FROM mood_hub_tracks mht
       JOIN tracks t ON t.id = mht.track_id
      WHERE mht.mood_hub_id = ? AND t.cover_url IS NOT NULL AND t.allow_stream = ?
      ORDER BY mht.position ASC LIMIT 1`,
    [hubId, 1],
  );
  if (first?.cover_url) {
    await db.run('UPDATE mood_hubs SET cover_url = ?, updated_at = ? WHERE id = ?', [
      first.cover_url,
      new Date().toISOString(),
      hubId,
    ]);
  }
}

async function refreshFeaturedPlaylist(
  db: DatabaseAdapter,
  def: { id: string; slug: string; title: string; description: string; trackIds: string[] },
): Promise<boolean> {
  if (def.trackIds.length < 3) return false;
  const cover = await db.get<{ cover_url: string | null }>('SELECT cover_url FROM tracks WHERE id = ?', [def.trackIds[0]]);
  await db.run(
    `INSERT INTO playlists (id, title, description, cover_url, is_public, share_slug, is_featured)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title, description = excluded.description, cover_url = excluded.cover_url,
       is_featured = excluded.is_featured, updated_at = ?`,
    [def.id, def.title, def.description, cover?.cover_url ?? null, 1, def.slug, 1, new Date().toISOString()],
  );
  await db.run('DELETE FROM playlist_tracks WHERE playlist_id = ?', [def.id]);
  for (let i = 0; i < def.trackIds.length; i++) {
    await db.run(
      'INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
      [def.id, def.trackIds[i], i],
    );
  }
  return true;
}

async function idsWhere(db: DatabaseAdapter, sql: string, params: (string | number)[] = []): Promise<string[]> {
  const rows = await db.query<{ id: string }>(sql, params);
  return rows.map((r) => r.id);
}

async function hubTrackIds(db: DatabaseAdapter, hubId: string, limit: number): Promise<string[]> {
  return idsWhere(
    db,
    `SELECT mht.track_id AS id FROM mood_hub_tracks mht
       JOIN tracks t ON t.id = mht.track_id
      WHERE mht.mood_hub_id = ? AND t.allow_stream = ?
      ORDER BY mht.position ASC LIMIT ${Math.max(1, Math.floor(limit))}`,
    [hubId, 1],
  );
}

async function setSeedVisibility(db: DatabaseAdapter, visible: boolean): Promise<void> {
  const ids = VERIFIED_SEED_TRACKS.map((t) => t.id);
  const marks = ids.map(() => '?').join(',');
  await db.run(`UPDATE tracks SET allow_stream = ? WHERE id IN (${marks}) AND copyright_status <> 'suspended'`, [
    visible ? 1 : 0,
    ...ids,
  ]);
  await db.run(
    `UPDATE playlists SET is_featured = ? WHERE id IN ('pl_munictris_hires_vault','pl_midnight_neon_drive','pl_club_energy_shift','pl_focus_study_flow')`,
    [visible ? 1 : 0],
  );
}

/** Nghệ sĩ lấy từ Apple (không có ảnh) -> tìm ảnh trên Deezer. */
async function enrichMissingAvatars(db: DatabaseAdapter, errors: string[]): Promise<void> {
  const rows = await db.query<{ id: string; name: string }>(
    `SELECT id, name FROM artists WHERE avatar_url IS NULL AND id LIKE 'art_it_%' LIMIT 25`,
  );
  await mapLimit(rows, 2, async (row) => {
    try {
      const found = await dzSearchArtists(row.name, 3);
      const hit = found.find((a) => normalizeText(a.name) === normalizeText(row.name));
      const pic = dzArtistPicture(hit);
      if (pic) await db.run('UPDATE artists SET avatar_url = ? WHERE id = ?', [pic, row.id]);
    } catch (err) {
      errors.push(`avatar ${row.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}

// ---------------------------------------------------------------------------
// Điều phối
// ---------------------------------------------------------------------------
let running: Promise<SyncStats> | null = null;

export function isSyncRunning(): boolean {
  return running !== null;
}

export function syncRealCatalog(db: DatabaseAdapter, opts: { expand?: boolean } = {}): Promise<SyncStats> {
  if (running) return running;
  const wantExpand = opts.expand ?? isExpandEnabled();
  running = doSync(db)
    .then((stats) => {
      // Mở rộng kho nhạc ở nền: không giữ trạng thái "đang đồng bộ" của trang chủ
      if (wantExpand) {
        void expandCatalog(db).catch((err) => console.warn('[MUNICTRIS] Mở rộng kho nhạc lỗi:', err?.message || err));
      }
      return stats;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

interface VnEntry {
  rank: number;
  item: AppleChartItem;
  dz: DzTrack | null;
  it: ItunesSong | null;
}

async function doSync(db: DatabaseAdapter): Promise<SyncStats> {
  const stats: SyncStats = {
    startedAt: new Date().toISOString(),
    finishedAt: '',
    vnChartTracks: 0,
    globalChartTracks: 0,
    hubsFilled: 0,
    playlists: 0,
    realTracksTotal: 0,
    errors: [],
  };
  const errors = stats.errors;
  const country = chartCountry();

  await ensureRealProviders(db);

  // ---- Giai đoạn A: lấy dữ liệu về bộ nhớ (chưa đụng DB) ---------------------------------
  let vnEntries: VnEntry[] = [];
  try {
    const chart = await fetchAppleChart(country, 50);
    let itunesById = new Map<string, ItunesSong>();
    try {
      const songs = await itunesLookup(
        chart.map((c) => c.id),
        country,
      );
      itunesById = new Map(songs.map((s) => [String(s.trackId), s]));
    } catch (err) {
      errors.push(`itunes lookup: ${err instanceof Error ? err.message : String(err)}`);
    }
    vnEntries = await mapLimit(chart, 3, async (item, i) => ({
      rank: i + 1,
      item,
      dz: await findOnDeezer(item),
      it: itunesById.get(String(item.id)) ?? null,
    }));
  } catch (err) {
    errors.push(`apple chart: ${err instanceof Error ? err.message : String(err)}`);
  }

  let globalChart: DzTrack[] = [];
  try {
    globalChart = await dzChartTracks(DEEZER_GENRES.all, 50);
  } catch (err) {
    errors.push(`deezer chart: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (vnEntries.length === 0 && globalChart.length === 0) {
    stats.finishedAt = new Date().toISOString();
    throw new Error(
      `Không kết nối được Deezer / Apple Music (kiểm tra mạng). Chi tiết: ${errors.join(' | ') || 'không rõ'}`,
    );
  }

  // ---- Giai đoạn B: ghi DB ---------------------------------------------------------------
  await db.run(
    `UPDATE tracks SET chart_position = NULL, is_featured = ?, is_new_release = ? WHERE provider_id IN ('deezer','itunes')`,
    [0, 0],
  );

  // B1. Bảng xếp hạng VN
  const vnTrackIds: string[] = [];
  for (const e of vnEntries) {
    const opts = {
      chartRegion: 'vn' as const,
      chartPosition: e.rank,
      genre: e.item.genres?.[0]?.name || 'Pop',
      language: 'International',
      country: 'VN',
      featured: e.rank <= 10,
      isNew: isRecent(e.item.releaseDate),
    };
    try {
      let id: string | null = null;
      if (e.dz) id = await upsertDeezerTrack(db, e.dz, opts);
      if (!id && e.it) id = await upsertItunesTrack(db, e.it, opts);
      if (id) vnTrackIds.push(id);
    } catch (err) {
      errors.push(`vn #${e.rank}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  stats.vnChartTracks = vnTrackIds.length;

  // B2. Bảng xếp hạng toàn cầu
  for (let i = 0; i < globalChart.length; i++) {
    try {
      const id = await upsertDeezerTrack(db, globalChart[i], {
        chartRegion: 'global',
        chartPosition: i + 1,
        genre: 'Pop',
        featured: i < 10,
      });
      if (id) stats.globalChartTracks++;
    } catch (err) {
      errors.push(`global #${i + 1}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // B3. Mood Hubs
  const hubRows = await db.query<{ id: string; slug: string }>('SELECT id, slug FROM mood_hubs');
  const hubIdBySlug = new Map(hubRows.map((h) => [h.slug, h.id]));

  const replaceHubTracks = async (hubId: string, trackIds: string[]) => {
    if (trackIds.length === 0) return false;
    await db.run(
      `DELETE FROM mood_hub_tracks WHERE mood_hub_id = ? AND track_id IN
         (SELECT id FROM tracks WHERE provider_id IN ('deezer','itunes'))`,
      [hubId],
    );
    for (let i = 0; i < trackIds.length; i++) await linkTrackToHub(db, hubId, trackIds[i], i);
    await setHubCover(db, hubId);
    return true;
  };

  // V-Pop Hot = bảng xếp hạng VN
  const vpopHub = hubIdBySlug.get('v-pop-hot');
  if (vpopHub) {
    let ids = vnTrackIds.slice(0, 30);
    if (ids.length < 10) {
      const found = await gatherHubTracks(
        {
          genre: 'V-Pop',
          language: 'Tiếng Việt',
          region: 'vn',
          country: 'VN',
          limit: 30,
          sources: [{ kind: 'artists', names: VPOP_FALLBACK_ARTISTS, perArtist: 3 }],
        },
        errors,
        'v-pop-hot',
      );
      for (const t of found) {
        try {
          const id = await upsertDeezerTrack(db, t, { genre: 'V-Pop', language: 'Tiếng Việt', country: 'VN' });
          if (id && !ids.includes(id)) ids.push(id);
        } catch {
          // bỏ qua
        }
      }
    }
    if (await replaceHubTracks(vpopHub, ids)) stats.hubsFilled++;
  }

  const slugs = Object.keys(HUB_PLANS);
  await mapLimit(slugs, 2, async (slug) => {
    const hubId = hubIdBySlug.get(slug);
    if (!hubId) return;
    const plan = HUB_PLANS[slug];
    try {
      const tracks = await gatherHubTracks(plan, errors, slug);
      const ordered = plan.ranked ? [...tracks].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0)) : tracks;
      const ids: string[] = [];
      for (let i = 0; i < ordered.length; i++) {
        const id = await upsertDeezerTrack(db, ordered[i], {
          chartRegion: plan.region,
          chartPosition: plan.ranked ? i + 1 : null,
          genre: plan.genre,
          language: plan.language,
          country: plan.country,
        });
        if (id) ids.push(id);
      }
      if (await replaceHubTracks(hubId, ids)) stats.hubsFilled++;
    } catch (err) {
      errors.push(`hub ${slug}: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  // B4. Playlist nổi bật
  try {
    const defs = [
      {
        id: 'pl_rt_top_vn',
        slug: 'top-viet-nam-hom-nay',
        title: 'Top Việt Nam hôm nay',
        description: 'Những bài đang được nghe nhiều nhất tại Việt Nam, cập nhật mỗi ngày.',
        trackIds: await idsWhere(
          db,
          `SELECT id FROM tracks WHERE provider_id IN ('deezer','itunes') AND chart_region = 'vn' AND chart_position IS NOT NULL AND allow_stream = ? ORDER BY chart_position ASC LIMIT 30`,
          [1],
        ),
      },
      {
        id: 'pl_rt_global_hot',
        slug: 'hot-toan-cau',
        title: 'Hot toàn cầu',
        description: 'Bảng xếp hạng quốc tế: các bản hit đang làm mưa làm gió.',
        trackIds: await idsWhere(
          db,
          `SELECT id FROM tracks WHERE provider_id = 'deezer' AND chart_region = 'global' AND chart_position IS NOT NULL AND allow_stream = ? ORDER BY chart_position ASC LIMIT 30`,
          [1],
        ),
      },
      {
        id: 'pl_rt_kpop_now',
        slug: 'k-pop-now',
        title: 'K-Pop Now',
        description: 'NewJeans, BLACKPINK, BTS, aespa… tất cả trong một playlist.',
        trackIds: hubIdBySlug.get('k-pop') ? await hubTrackIds(db, hubIdBySlug.get('k-pop')!, 30) : [],
      },
      {
        id: 'pl_rt_rap_viet',
        slug: 'rap-viet-hom-nay',
        title: 'Rap Việt hôm nay',
        description: 'Flow đường phố, beat nặng, lời đáng nghe.',
        trackIds: hubIdBySlug.get('rap-viet') ? await hubTrackIds(db, hubIdBySlug.get('rap-viet')!, 30) : [],
      },
      {
        id: 'pl_rt_chill_night',
        slug: 'chill-dem-khuya',
        title: 'Chill đêm khuya',
        description: 'Lofi, ballad và những giai điệu nhẹ cho buổi tối yên tĩnh.',
        trackIds: [
          ...(hubIdBySlug.get('lofi-chill') ? await hubTrackIds(db, hubIdBySlug.get('lofi-chill')!, 15) : []),
          ...(hubIdBySlug.get('sad-music') ? await hubTrackIds(db, hubIdBySlug.get('sad-music')!, 15) : []),
        ],
      },
      {
        id: 'pl_rt_night_drive',
        slug: 'night-drive-playlist',
        title: 'Night Drive',
        description: 'Synthwave và nhịp điện tử cho những cung đường đêm.',
        trackIds: hubIdBySlug.get('night-drive') ? await hubTrackIds(db, hubIdBySlug.get('night-drive')!, 30) : [],
      },
    ];
    for (const def of defs) {
      // loại trùng nhưng giữ thứ tự
      const unique = Array.from(new Set(def.trackIds));
      if (await refreshFeaturedPlaylist(db, { ...def, trackIds: unique })) stats.playlists++;
    }
  } catch (err) {
    errors.push(`playlists: ${err instanceof Error ? err.message : String(err)}`);
  }

  // B5. Ảnh nghệ sĩ còn thiếu (bài lấy từ Apple)
  await enrichMissingAvatars(db, errors);

  // B6. Ẩn / hiện 20 bài Creative Commons cũ
  const totalReal = Number(
    (
      await db.get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM tracks WHERE provider_id IN ('deezer','itunes') AND allow_stream = ?`,
        [1],
      )
    )?.c ?? 0,
  );
  stats.realTracksTotal = totalReal;
  if (keepCreativeCommonsSeed()) await setSeedVisibility(db, true);
  else if (totalReal >= 20) await setSeedVisibility(db, false);

  await setMeta(db, META_LAST_SYNC, new Date().toISOString());
  stats.finishedAt = new Date().toISOString();
  return stats;
}

// ---------------------------------------------------------------------------
// Trạng thái + tự động đồng bộ
// ---------------------------------------------------------------------------
export interface SyncState {
  running: boolean;
  lastSyncAt: string | null;
  realTrackCount: number;
}

export async function getSyncState(db: DatabaseAdapter): Promise<SyncState> {
  const count = await db.get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM tracks WHERE provider_id IN ('deezer','itunes') AND allow_stream = ?`,
    [1],
  );
  return {
    running: isSyncRunning(),
    lastSyncAt: await getMeta(db, META_LAST_SYNC),
    realTrackCount: Number(count?.c ?? 0),
  };
}

export async function shouldAutoSync(db: DatabaseAdapter): Promise<boolean> {
  const last = await getMeta(db, META_LAST_SYNC);
  if (!last) return true;
  const age = Date.now() - Date.parse(last);
  return !Number.isFinite(age) || age > syncMaxAgeHours() * 3600_000;
}
