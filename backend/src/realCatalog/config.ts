/**
 * Cấu hình "nhạc thật". Đọc process.env mỗi lần gọi (không cache) để:
 *  - test có thể tắt bằng REAL_CATALOG_ENABLED=false
 *  - bạn sửa .env trên Termux rồi restart là có hiệu lực ngay.
 */

function flag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  return !['false', '0', 'no', 'off'].includes(raw.trim().toLowerCase());
}

/** Bật kéo nhạc thật từ Deezer + Apple Music (mặc định: bật). */
export function isRealCatalogEnabled(): boolean {
  return flag('REAL_CATALOG_ENABLED', true);
}

/** Tự đồng bộ khi server khởi động (nếu chưa có nhạc thật hoặc dữ liệu đã cũ). */
export function isAutoSyncEnabled(): boolean {
  return flag('REAL_CATALOG_AUTO_SYNC', true);
}

/** Giữ lại 20 bài Creative Commons cũ hiển thị cạnh nhạc thật (mặc định: ẩn đi). */
export function keepCreativeCommonsSeed(): boolean {
  return flag('KEEP_CC_SEED', false);
}

/** Mã quốc gia cho bảng xếp hạng Apple Music (vn, us, kr...). */
export function chartCountry(): string {
  const c = (process.env.REAL_CATALOG_COUNTRY || 'vn').trim().toLowerCase();
  return /^[a-z]{2}$/.test(c) ? c : 'vn';
}

/** Số giờ tối đa trước khi dữ liệu bảng xếp hạng bị coi là cũ. */
export function syncMaxAgeHours(): number {
  const n = Number(process.env.REAL_CATALOG_REFRESH_HOURS || 12);
  return Number.isFinite(n) && n >= 1 ? n : 12;
}

export function spotifyCredentials(): { id: string; secret: string } | null {
  const id = (process.env.SPOTIFY_CLIENT_ID || '').trim();
  const secret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
  return id && secret ? { id, secret } : null;
}

/** Sau đồng bộ chính, nạp thêm nhạc của ~100 nghệ sĩ ở nền (mặc định: bật). */
export function isExpandEnabled(): boolean {
  return flag('REAL_CATALOG_EXPAND', true);
}
