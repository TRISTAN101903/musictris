import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';
import { SCHEMA_SQL } from './schema.js';

export type Param = string | number | null;

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(env.sqliteDbPath), { recursive: true });
  const db = new DatabaseSync(env.sqliteDbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  _db = db;
  return db;
}

export function all<T>(sql: string, params: Param[] = []): T[] {
  return getDb()
    .prepare(sql)
    .all(...params) as unknown as T[];
}

export function one<T>(sql: string, params: Param[] = []): T | undefined {
  return getDb()
    .prepare(sql)
    .get(...params) as unknown as T | undefined;
}

export function run(sql: string, params: Param[] = []): { changes: number } {
  const r = getDb()
    .prepare(sql)
    .run(...params);
  return { changes: Number(r.changes ?? 0) };
}

export function transaction(fn: () => void): void {
  const db = getDb();
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
