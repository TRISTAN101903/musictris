import { createApp } from './app.js';
import { syncArchive } from './catalog/archive.js';
import { seedBlender, seedGenres, movieCount } from './catalog/seed.js';
import { env } from './config/env.js';
import { getDb } from './db/connection.js';

function start() {
  getDb();
  seedGenres();
  seedBlender();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[TRISFLIX] Chạy tại http://localhost:${env.port} | ${movieCount()} phim sẵn có`);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') console.error(`[TRISFLIX] Cổng ${env.port} đang bị chiếm bởi bản chạy cũ.`);
    else console.error('[TRISFLIX] Lỗi server:', err);
    process.exit(1);
  });

  if (env.archiveSync) {
    const run = () =>
      syncArchive()
        .then((s) => console.log(`[TRISFLIX] Đồng bộ kho phim xong: +${s.added} phim, ${s.errors} lỗi, tổng ${movieCount()}`))
        .catch((e) => console.warn('[TRISFLIX] Bỏ qua đồng bộ kho phim:', (e as Error).message));
    void run();
    setInterval(() => void run(), 24 * 60 * 60 * 1000).unref();
  }
}

start();
