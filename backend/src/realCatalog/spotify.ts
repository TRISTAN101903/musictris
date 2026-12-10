/**
 * Spotify (TÙY CHỌN): chỉ dùng để tìm đúng bài trên Spotify và mở bản ĐẦY ĐỦ bằng
 * trình phát nhúng / app Spotify. MUNICTRIS không tải hay phát lại âm thanh của Spotify
 * (điều khoản Spotify không cho phép) — chỉ trỏ người nghe sang Spotify.
 *
 * Cần SPOTIFY_CLIENT_ID + SPOTIFY_CLIENT_SECRET (tạo app miễn phí ở developer.spotify.com).
 * Không có key thì app vẫn chạy: nút "Nghe đầy đủ" mở trang tìm kiếm Spotify.
 *
 * Từ 02/2026 Spotify giới hạn /search tối đa 10 kết quả/lần -> ta chỉ xin 1-3.
 */
import { spotifyCredentials } from './config.js';

export interface SpotifyMatch {
  id: string;
  url: string;
  embedUrl: string;
}

let cachedToken: { value: string; expiresAt: number } | null = null;
const lookupCache = new Map<string, SpotifyMatch | null>();

async function getToken(): Promise<string | null> {
  const creds = spotifyCredentials();
  if (!creds) return null;
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) return cachedToken.value;

  const basic = Buffer.from(`${creds.id}:${creds.secret}`).toString('base64');
  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return cachedToken.value;
}

async function searchOnce(q: string, token: string): Promise<SpotifyMatch | null> {
  const resp = await fetch(
    `https://api.spotify.com/v1/search?type=track&limit=1&q=${encodeURIComponent(q)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) },
  );
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    tracks?: { items?: { id?: string; external_urls?: { spotify?: string } }[] };
  };
  const item = json.tracks?.items?.[0];
  if (!item?.id) return null;
  return {
    id: item.id,
    url: item.external_urls?.spotify || `https://open.spotify.com/track/${item.id}`,
    embedUrl: `https://open.spotify.com/embed/track/${item.id}`,
  };
}

/** Tìm bài trên Spotify bằng ISRC (chính xác nhất), không có thì theo tên + nghệ sĩ. */
export async function spotifyFindTrack(input: {
  isrc?: string | null;
  title: string;
  artist: string;
}): Promise<SpotifyMatch | null> {
  const key = `${input.isrc || ''}|${input.title}|${input.artist}`;
  if (lookupCache.has(key)) return lookupCache.get(key) ?? null;

  try {
    const token = await getToken();
    if (!token) return null;
    let match: SpotifyMatch | null = null;
    if (input.isrc) match = await searchOnce(`isrc:${input.isrc}`, token);
    if (!match) {
      const clean = (s: string) => s.replace(/["']/g, ' ').replace(/\s+/g, ' ').trim();
      match = await searchOnce(`track:${clean(input.title)} artist:${clean(input.artist)}`, token);
    }
    lookupCache.set(key, match);
    return match;
  } catch {
    return null;
  }
}

export function spotifySearchUrl(title: string, artist: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`.trim())}`;
}
