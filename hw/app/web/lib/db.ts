import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

const scrypt = promisify(scryptCb);

const globalDb = globalThis as typeof globalThis & { sitegatePool?: Pool; sitegateBoot?: Promise<void> };

export const pool = globalDb.sitegatePool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.PGHOST ?? 'db',
  port: Number(process.env.PGPORT ?? 5432),
  user: process.env.POSTGRES_USER ?? 'sitegate',
  password: process.env.POSTGRES_PASSWORD ?? 'sitegate',
  database: process.env.POSTGRES_DB ?? 'sitegate',
  max: 20,
  idleTimeoutMillis: 30_000,
});
globalDb.sitegatePool = pool;

export const query = <Row extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<Row>> =>
  pool.query<Row>(text, values);

export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function passwordHash(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt.toString('hex')}:${derived.toString('hex')}`;
}

export async function ensureDatabase(): Promise<void> {
  if (globalDb.sitegateBoot) return globalDb.sitegateBoot;
  globalDb.sitegateBoot = (async () => {
    const schemaPath = path.join(process.cwd(), 'db', 'schema.sql');
    const schema = await readFile(schemaPath, 'utf8');
    await query(schema);

    const password = process.env.AI_MODE === 'gpu' ? process.env.ACCOUNT_PASSWORD : 'Hw-test-pass';
    if (!password) throw new Error('ACCOUNT_PASSWORD is required when AI_MODE=gpu');
    const hash = await passwordHash(password);
    await query(
      `INSERT INTO users (username, password_hash, role, unit_code) VALUES
        ('staff1', $1, 'staff', 'U1'),
        ('staff2', $1, 'staff', 'U2'),
        ('reviewer1', $1, 'reviewer', NULL),
        ('admin1', $1, 'admin', NULL)
       ON CONFLICT (username) DO UPDATE
         SET password_hash = EXCLUDED.password_hash`,
      [hash],
    );
  })().catch((error) => {
    globalDb.sitegateBoot = undefined;
    throw error;
  });
  return globalDb.sitegateBoot;
}

export async function resetDatabase(): Promise<void> {
  // A reset can still meet a lock cycle with a request that locks `items` before another table
  // (e.g. an override: items FOR UPDATE -> INSERT overrides). PostgreSQL then aborts one side
  // with 40P01; retry the whole reset a few times instead of answering 503 (DEF-01).
  for (let attempt = 1; ; attempt += 1) {
    try {
      await inTransaction(async (client) => {
        // Match the dispatcher's lock order (dispatcher_state, then items) so a
        // reset cannot deadlock with a worker claiming or completing an item.
        await client.query("SET LOCAL lock_timeout = '10s'");
        await client.query('SELECT id FROM dispatcher_state WHERE id = 1 FOR UPDATE');
        await client.query('UPDATE dispatcher_state SET paused = false, urgent_streak = 0, next_seq = 0, epoch = epoch + 1 WHERE id = 1');
        await client.query('TRUNCATE overrides, attempts, item_blobs, items, batches, upstream_stats');
      });
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (attempt >= 5 || (code !== '40P01' && code !== '55P03')) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}
