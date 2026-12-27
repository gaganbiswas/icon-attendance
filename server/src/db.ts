import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { config } from './config.ts';

// Keep DATE as 'YYYY-MM-DD' and TIME as 'HH:MM'; JS Date would shift them by timezone.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1083, (v) => v.slice(0, 5));

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
export type Db = pg.Pool | pg.PoolClient;

export async function rows<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  return (await db.query(sql, params)).rows;
}
export async function row<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T | undefined> {
  return (await rows<T>(sql, params, db))[0];
}

export async function tx<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  const dir = new URL('../migrations/', import.meta.url);
  await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(727274)');
    await db.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
    const done = new Set((await rows('SELECT name FROM migrations', [], db)).map((r) => r.name));
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(file)) continue;
      await db.query(readFileSync(new URL(file, dir), 'utf8'));
      await db.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
    }
  });
}
