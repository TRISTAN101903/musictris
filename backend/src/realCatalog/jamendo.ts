/**
 * Jamendo: nhạc Creative Commons do nghệ sĩ đăng, được phép phát TRỌN BÀI.
 * Cần khoá miễn phí JAMENDO_CLIENT_ID (đăng ký tại devportal.jamendo.com). Không có khoá thì bỏ qua.
 */
import { fetchJson } from './http.js';

const API = 'https://api.jamendo.com/v3.0';

export interface JmTrack {
  id: string;
  name: string;
  duration?: number;
  artist_id?: string;
  artist_name?: string;
  album_name?: string;
  image?: string;
  audio?: string;
  shareurl?: string;
  license_ccurl?: string;
  musicinfo?: { tags?: { genres?: string[] } };
}

export function jamendoKey(): string {
  return process.env.JAMENDO_CLIENT_ID || '';
}

export async function jmTracks(params: Record<string, string>, limit = 40): Promise<JmTrack[]> {
  const key = jamendoKey();
  if (!key) return [];
  const qs = new URLSearchParams({
    client_id: key,
    format: 'json',
    limit: String(limit),
    imagesize: '500',
    include: 'musicinfo',
    audioformat: 'mp31',
    ...params,
  });
  const data = await fetchJson(`${API}/tracks/?${qs.toString()}`);
  return Array.isArray(data?.results) ? (data.results as JmTrack[]) : [];
}

export const jmPopular = (tag: string, limit = 40) => jmTracks({ order: 'popularity_month', tags: tag }, limit);
export const jmSearch = (q: string, limit = 8) => jmTracks({ search: q, order: 'relevance' }, limit);
