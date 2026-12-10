/**
 * Audius: nền tảng nhạc của nghệ sĩ độc lập. API công khai, KHÔNG cần khoá,
 * cho phép app khác phát TRỌN BÀI (không chỉ 30 giây). Dùng làm nguồn "nghe đầy đủ".
 */
import { fetchJson } from './http.js';

const API = 'https://api.audius.co/v1';
export const AUDIUS_APP = 'MUNICTRIS';

export interface AuTrack {
  id: string;
  title: string;
  duration?: number;
  genre?: string;
  permalink?: string;
  is_streamable?: boolean;
  is_delete?: boolean;
  artwork?: Record<string, string> | null;
  user?: {
    id: string;
    name: string;
    handle?: string;
    profile_picture?: Record<string, string> | null;
  };
}

function listOf(data: any): AuTrack[] {
  return Array.isArray(data?.data) ? (data.data as AuTrack[]) : [];
}

export async function auTrending(genre: string | null, limit = 30): Promise<AuTrack[]> {
  const g = genre ? `&genre=${encodeURIComponent(genre)}` : '';
  const data = await fetchJson(`${API}/tracks/trending?time=month&limit=${limit}${g}&app_name=${AUDIUS_APP}`);
  return listOf(data);
}

export async function auSearchTracks(query: string, limit = 10): Promise<AuTrack[]> {
  const data = await fetchJson(
    `${API}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=${AUDIUS_APP}`,
  );
  return listOf(data);
}

export function auStreamUrl(id: string): string {
  return `${API}/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP}`;
}

export function auArtwork(t: AuTrack): string | null {
  const a = t.artwork;
  return a?.['480x480'] || a?.['1000x1000'] || a?.['150x150'] || null;
}

export function auAvatar(t: AuTrack): string | null {
  const p = t.user?.profile_picture;
  return p?.['480x480'] || p?.['150x150'] || null;
}
