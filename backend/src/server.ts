import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/connection.js';
import { seedDatabase } from './db/seed.js';
import { isAutoSyncEnabled, isRealCatalogEnabled } from './realCatalog/config.js';
import { shouldAutoSync, syncRealCatalog } from './realCatalog/sync.js';

async function start() {
  const db = await getDb();
  await seedDatabase(db);

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      `[MUNICTRIS] Server running on http://localhost:${env.port} | DB=${env.dbClient} | Founder: NM TRISTAN`,
    );
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\n[MUNICTRIS] Cổng ${env.port} đang bị chiếm (thường do bản cũ vẫn chạy).\n` +
          '  Chạy:  bash chay.sh   (tự tắt bản cũ rồi chạy lại)\n' +
          '  Hoặc tắt tay: kill -9 $(ps -ef | grep -E "node|tsx|vite" | grep -v grep | awk \'{print $2}\')\n',
      );
    } else {
      console.error('[MUNICTRIS] Lỗi server:', err);
    }
    process.exit(1);
  });

  // Nhạc thật: chạy nền sau khi server đã lên (lần đầu ~30-60s), không chặn việc mở app.
  // Không có mạng thì bỏ qua, dữ liệu cũ vẫn giữ nguyên.
  if (isRealCatalogEnabled() && isAutoSyncEnabled()) {
    shouldAutoSync(db)
      .then((due) => {
        if (!due) return;
        console.log('[MUNICTRIS] Đang lấy nhạc thật (Deezer / Apple Music)...');
        return syncRealCatalog(db).then((s) => console.log('[MUNICTRIS] Đồng bộ xong:', JSON.stringify(s)));
      })
      .catch((err) => console.warn('[MUNICTRIS] Bỏ qua đồng bộ nhạc thật:', err?.message || err));
  }
}

start().catch((err) => {
  console.error('[MUNICTRIS] Failed to start server:', err);
  process.exit(1);
});
