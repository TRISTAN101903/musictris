import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env, PROJECT_ROOT } from '../config/env.js';

export type DbParam = string | number | boolean | null | Uint8Array;

export interface DatabaseAdapter {
  client: 'sqlite' | 'postgres';
  exec(sql: string): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: DbParam[]): Promise<T | undefined>;
  run(sql: string, params?: DbParam[]): Promise<{ changes: number; lastInsertRowid?: number | bigint }>;
  close(): Promise<void>;
}

function normalizeSqliteParams(params: DbParam[] = []): (string | number | null | Uint8Array)[] {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p === undefined) return null;
    return p;
  });
}

function toPostgresPlaceholders(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

class SqliteAdapter implements DatabaseAdapter {
  public readonly client = 'sqlite' as const;
  private db: DatabaseSync;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async query<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...normalizeSqliteParams(params)) as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    return stmt.get(...normalizeSqliteParams(params)) as T | undefined;
  }

  async run(sql: string, params: DbParam[] = []) {
    const stmt = this.db.prepare(sql);
    const res = stmt.run(...normalizeSqliteParams(params));
    return {
      changes: Number(res.changes ?? 0),
      lastInsertRowid: res.lastInsertRowid,
    };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresAdapter implements DatabaseAdapter {
  public readonly client = 'postgres' as const;
  private pool: any;

  constructor(pool: any) {
    this.pool = pool;
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async query<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T[]> {
    const res = await this.pool.query(toPostgresPlaceholders(sql), params);
    return res.rows as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: DbParam[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows[0];
  }

  async run(sql: string, params: DbParam[] = []) {
    const res = await this.pool.query(toPostgresPlaceholders(sql), params);
    return { changes: res.rowCount ?? 0 };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

let cachedDb: DatabaseAdapter | null = null;

export async function getDb(): Promise<DatabaseAdapter> {
  if (cachedDb) return cachedDb;

  if (env.dbClient === 'postgres') {
    if (!env.databaseUrl) {
      throw new Error('DATABASE_URL is required when DB_CLIENT=postgres');
    }
    try {
      const pgModule = await import('pg' as string);
      const Pool = pgModule.Pool || pgModule.default?.Pool;
      const pool = new Pool({ connectionString: env.databaseUrl });
      cachedDb = new PostgresAdapter(pool);
      return cachedDb;
    } catch (err) {
      throw new Error(
        `PostgreSQL client enabled (DB_CLIENT=postgres) but "pg" package is not installed. Run "npm install pg" in backend/. Original error: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  cachedDb = new SqliteAdapter(env.sqliteDbPath);
  return cachedDb;
}

/**
 * Thêm cột mới cho database đã tồn tại (CREATE TABLE IF NOT EXISTS không tự thêm cột).
 * An toàn khi chạy nhiều lần.
 */
async function migrateTrackColumns(db: DatabaseAdapter): Promise<void> {
  const wanted: [string, string][] = [
    ['external_url', 'TEXT'],
    ['full_duration_sec', 'INTEGER'],
    ['isrc', 'TEXT'],
    ['chart_position', 'INTEGER'],
    ['preview_only', db.client === 'postgres' ? 'BOOLEAN NOT NULL DEFAULT FALSE' : 'INTEGER NOT NULL DEFAULT 0'],
  ];

  if (db.client === 'sqlite') {
    const info = await db.query<{ name: string }>('PRAGMA table_info(tracks)');
    const have = new Set(info.map((c) => c.name));
    for (const [name, type] of wanted) {
      if (!have.has(name)) await db.exec(`ALTER TABLE tracks ADD COLUMN ${name} ${type}`);
    }
  } else {
    for (const [name, type] of wanted) {
      await db.exec(`ALTER TABLE tracks ADD COLUMN IF NOT EXISTS ${name} ${type}`);
    }
  }
  await db.exec('CREATE INDEX IF NOT EXISTS idx_tracks_chart_position ON tracks(chart_position)');
}

export async function initSchema(db: DatabaseAdapter): Promise<void> {
  const schemaFile = path.join(PROJECT_ROOT, 'database', db.client, 'schema.sql');
  const sql = fs.readFileSync(schemaFile, 'utf8');
  await db.exec(sql);
  await migrateTrackColumns(db);
}

export async function resetDbForTests(sqlitePath: string): Promise<DatabaseAdapter> {
  if (cachedDb) {
    await cachedDb.close();
    cachedDb = null;
  }
  const adapter = new SqliteAdapter(sqlitePath);
  cachedDb = adapter;
  await initSchema(adapter);
  return adapter;
}
