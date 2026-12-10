/**
 * Deezer public API (không cần key): https://developers.deezer.com/api
 *  - /chart, /search, /artist/{id}/top, /album/{id}, /track/{id}
 *  - Mỗi track có `preview` = MP3 nghe thử 30 giây.
 *
 * LƯU Ý: URL preview có chữ ký và HẾT HẠN sau một thời gian, nên KHÔNG lưu vào DB.
 * Ta chỉ lưu id Deezer và gọi resolveDeezerPreview() lúc phát.
 */
import { fetchJson } from './http.js';

const API = 'https://api.deezer.com';

export interface DzArtist {
  id: number;
  name: string;
  picture_xl?: string;
  picture_big?: string;
  picture_medium?: string;
  nb_fan?: number;
}

export interface DzAlbum {
  id: number;
  title: string;
  cover_xl?: string;
  cover_big?: string;
  cover_medium?: string;
  release_date?: string;
}

export interface DzTrack {
  id: number;
  title: string;
  title_short?: string;
  duration: number;
  rank?: number;
  explicit_lyrics?: boolean;
  preview?: string;
  link?: string;
  isrc?: string;
  release_date?: string;
  readable?: boolean;
  artist: DzArtist;
  album?: DzAlbum;
}

interface DzList<T> {
  data?: T[];
}

export const DEEZER_GENRES = {
  all: 0,
  pop: 132,
  rapHipHop: 116,
  rock: 152,
  dance: 113,
  alternative: 85,
  electro: 106,
  asian: 16,
} as const;

function listOf<T>(payload: DzList<T> | undefined): T[] {
  return Array.isArray(payload?.data) ? (payload!.data as T[]) : [];
}

export async function dzChartTracks(genreId: number = 0, limit = 50): Promise<DzTrack[]> {
  const data = await fetchJson<DzList<DzTrack>>(`${API}/chart/${genreId}/tracks?limit=${limit}`);
  return listOf(data);
}

export async function dzSearchTracks(query: string, limit = 20): Promise<DzTrack[]> {
  const data = await fetchJson<DzList<DzTrack>>(
    `${API}/search?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return listOf(data);
}

/** Bài hát của đúng một nghệ sĩ (cú pháp tìm kiếm nâng cao artist:"..."). */
export async function dzSearchByArtist(artistName: string, limit = 5): Promise<DzTrack[]> {
  const q = `artist:"${artistName.replace(/"/g, '')}"`;
  return dzSearchTracks(q, limit);
}

export async function dzSearchArtists(query: string, limit = 6): Promise<DzArtist[]> {
  const data = await fetchJson<DzList<DzArtist>>(
    `${API}/search/artist?q=${encodeURIComponent(query)}&limit=${limit}`,
  );
  return listOf(data);
}

export async function dzArtistTop(artistId: number | string, limit = 20): Promise<DzTrack[]> {
  const data = await fetchJson<DzList<DzTrack>>(`${API}/artist/${artistId}/top?limit=${limit}`);
  return listOf(data);
}

export interface DzAlbumFull extends DzAlbum {
  artist?: DzArtist;
  tracks?: DzList<DzTrack>;
}

export async function dzAlbum(albumId: number | string): Promise<DzAlbumFull> {
  return fetchJson<DzAlbumFull>(`${API}/album/${albumId}`);
}

export async function dzTrack(trackId: number | string): Promise<DzTrack> {
  return fetchJson<DzTrack>(`${API}/track/${trackId}`);
}

export async function dzTrackByIsrc(isrc: string): Promise<DzTrack | null> {
  try {
    const t = await fetchJson<DzTrack>(`${API}/track/isrc:${encodeURIComponent(isrc)}`);
    return t && t.id ? t : null;
  } catch {
    return null;
  }
}

export function dzCover(album?: DzAlbum): string | null {
  return album?.cover_big || album?.cover_xl || album?.cover_medium || null;
}

export function dzArtistPicture(artist?: DzArtist): string | null {
  const url = artist?.picture_xl || artist?.picture_big || artist?.picture_medium || null;
  // Deezer trả ảnh mặc định (không có ảnh thật) với đường dẫn chứa /images/artist//
  if (url && /\/images\/artist\/\/\d/.test(url)) return null;
  return url;
}

// ---------------------------------------------------------------------------
// Preview URL có hạn dùng -> luôn lấy mới, cache ngắn trong bộ nhớ
// ---------------------------------------------------------------------------
const PREVIEW_TTL_MS = 10 * 60 * 1000;
const previewCache = new Map<string, { url: string; at: number }>();

export function clearDeezerPreviewCache(trackId?: string): void {
  if (trackId) previewCache.delete(trackId);
  else previewCache.clear();
}

export async function resolveDeezerPreview(trackId: string): Promise<string | null> {
  const hit = previewCache.get(trackId);
  if (hit && Date.now() - hit.at < PREVIEW_TTL_MS) return hit.url;
  try {
    const t = await dzTrack(trackId);
    const url = typeof t?.preview === 'string' && t.preview.startsWith('http') ? t.preview : null;
    if (url) {
      previewCache.set(trackId, { url, at: Date.now() });
      if (previewCache.size > 500) {
        const oldest = previewCache.keys().next().value;
        if (oldest) previewCache.delete(oldest);
      }
    }
    return url;
  } catch {
    return null;
  }
}
