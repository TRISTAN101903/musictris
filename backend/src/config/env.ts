import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '../../..');

// Load root .env if present, fallback to backend/.env
dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(PROJECT_ROOT, 'backend/.env') });

function resolveFromRoot(p: string | undefined, fallback: string): string {
  const target = p && p.trim() ? p.trim() : fallback;
  return path.isAbsolute(target) ? target : path.resolve(PROJECT_ROOT, target);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'http://localhost:4000',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'munictris-dev-ephemeral-secret-change-in-env'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  dbClient: (process.env.DB_CLIENT || 'sqlite') as 'sqlite' | 'postgres',
  sqliteDbPath: resolveFromRoot(process.env.SQLITE_DB_PATH, 'backend/data/munictris.sqlite'),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  ffmpegPath: process.env.FFMPEG_PATH || '',
  storageDriver: (process.env.STORAGE_DRIVER || 'local') as 'local' | 's3',
  localStorageDir: resolveFromRoot(process.env.LOCAL_STORAGE_DIR, 'backend/storage'),
  jamendoClientId: process.env.JAMENDO_CLIENT_ID || '',
  internetArchiveEnabled: process.env.INTERNET_ARCHIVE_ENABLED !== 'false',
  // Nhạc thật (Deezer / Apple Music / Spotify tùy chọn): xem src/realCatalog/config.ts
  acoustidApiKey: process.env.ACOUSTID_API_KEY || '',
  auddApiToken: process.env.AUDD_API_TOKEN || '',
  adminBootstrapEmail: process.env.ADMIN_BOOTSTRAP_EMAIL || '',
  adminBootstrapPassword: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
  adminBootstrapName: process.env.ADMIN_BOOTSTRAP_NAME || 'NM TRISTAN',
};

if (!env.jwtSecret) {
  throw new Error('FATAL: JWT_SECRET must be set in production environment.');
}
