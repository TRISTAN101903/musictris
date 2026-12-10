/**
 * Apple:
 *  - Bảng xếp hạng Apple Music theo quốc gia (RSS Marketing Tools, không cần key)
 *  - iTunes Search/Lookup API (không cần key) — có previewUrl 30 giây + ảnh bìa
 */
import { fetchJson } from './http.js';

export interface AppleChartItem {
  id: string;
  name: string;
  artistName: string;
  artworkUrl100?: string;
  releaseDate?: string;
  url?: string;
  genres?: { genreId?: string; name?: string }[];
}

export interface ItunesSong {
  trackId: number;
  trackName: string;
  artistId: number;
  artistName: string;
  collectionId?: number;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  releaseDate?: string;
  trackViewUrl?: string;
  kind?: string;
  wrapperType?: string;
}

// Apple đã chuyển host; thử host mới trước, host cũ sau.
const RSS_HOSTS = ['https://rss.marketingtools.apple.com', 'https://rss.applemarketingtools.com'];

export async function fetchAppleChart(country = 'vn', limit = 50): Promise<AppleChartItem[]> {
  let lastError: unknown;
  for (const host of RSS_HOSTS) {
    try {
      const data = await fetchJson<{ feed?: { results?: AppleChartItem[] } }>(
        `${host}/api/v2/${country}/music/most-played/${limit}/songs.json`,
        { retries: 0 },
      );
      const results = data?.feed?.results;
      if (Array.isArray(results) && results.length > 0) return results;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Không lấy được bảng xếp hạng Apple Music');
}

function onlySongs(results: unknown): ItunesSong[] {
  if (!Array.isArray(results)) return [];
  return (results as ItunesSong[]).filter(
    (r) => r && typeof r.trackId === 'number' && (r.kind === 'song' || r.wrapperType === 'track'),
  );
}

export async function itunesLookup(ids: string[], country = 'vn'): Promise<ItunesSong[]> {
  if (ids.length === 0) return [];
  const data = await fetchJson<{ results?: unknown }>(
    `https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${country}&entity=song`,
  );
  return onlySongs(data?.results);
}

export async function itunesSearch(term: string, country = 'vn', limit = 20): Promise<ItunesSong[]> {
  const data = await fetchJson<{ results?: unknown }>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=music&entity=song&limit=${limit}`,
  );
  return onlySongs(data?.results);
}

/** Đổi ảnh bìa Apple (…/100x100bb.jpg) sang kích thước lớn hơn. */
export function appleArtwork(url: string | undefined | null, size = 600): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+(bb|cc)?\.(jpg|png|webp)(\?.*)?$/i, `/${size}x${size}bb.$2`);
}
