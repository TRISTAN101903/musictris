import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/connection.js';
import { seedDatabase } from './db/seed.js';

async function start() {
  const db = await getDb();
  await seedDatabase(db);

  const app = createApp();
  app.listen(env.port, () => {
    console.log(
      `[MUNICTRIS] Server running on http://localhost:${env.port} | DB=${env.dbClient} | Founder: NM TRISTAN`,
    );
  });
}

start().catch((err) => {
  console.error('[MUNICTRIS] Failed to start server:', err);
  process.exit(1);
});
