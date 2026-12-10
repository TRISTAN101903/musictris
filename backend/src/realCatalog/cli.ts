/**
 * Chạy tay: npm run sync        (từ thư mục gốc)
 * Lấy bảng xếp hạng + ảnh bìa thật từ Deezer / Apple Music vào DB.
 */
import 'dotenv/config';
import { getDb } from '../db/connection.js';
import { seedDatabase } from '../db/seed.js';
import { expandCatalog } from './expand.js';
import { syncRealCatalog } from './sync.js';

async function main() {
  const db = await getDb();
  await seedDatabase(db);
  console.log('Đang lấy nhạc thật (Deezer / Apple Music)... khoảng 30-60 giây.');
  const stats = await syncRealCatalog(db, { expand: false });
  console.log(JSON.stringify(stats, null, 2));
  console.log('Đang nạp thêm nhạc của ~100 nghệ sĩ (1-3 phút)...');
  console.log('Đã thêm/cập nhật', await expandCatalog(db), 'bài.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Đồng bộ lỗi:', err?.message || err);
  process.exit(1);
});
