const TOKEN_KEY = 'munictris_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const contentType = resp.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
  if (!resp.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as any).error)
        : `HTTP ${resp.status}`;
    throw new Error(message);
  }
  return data as T;
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function qualityLabel(quality: string): string {
  switch (quality) {
    case 'hi_res':
      return 'HI-RES 24-BIT';
    case 'lossless':
      return 'LOSSLESS FLAC';
    case 'high':
      return 'HIGH QUALITY';
    case 'standard':
      return 'STANDARD';
    default:
      return 'AUTO';
  }
}

/** Độ dài hiển thị trong danh sách: ưu tiên độ dài bài đầy đủ (bản phát thử chỉ 30 giây). */
export function displayDuration(track: { durationSec: number; fullDurationSec?: number | null }): string {
  return formatDuration(track.fullDurationSec || track.durationSec);
}
