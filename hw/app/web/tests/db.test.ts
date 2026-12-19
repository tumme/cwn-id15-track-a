import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { poolQuery } = vi.hoisted(() => ({ poolQuery: vi.fn() }));

vi.mock('pg', () => ({
  Pool: class MockPool {
    query(...args: unknown[]) {
      return poolQuery(...args);
    }
  },
}));

import { ensureDatabase } from '../lib/db';

const globalDb = globalThis as typeof globalThis & { sitegateBoot?: Promise<void> };
const savedMode = process.env.AI_MODE;
const savedPassword = process.env.ACCOUNT_PASSWORD;

describe('database account seeding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalDb.sitegateBoot = undefined;
    poolQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  afterEach(() => {
    globalDb.sitegateBoot = undefined;
    if (savedMode === undefined) delete process.env.AI_MODE;
    else process.env.AI_MODE = savedMode;
    if (savedPassword === undefined) delete process.env.ACCOUNT_PASSWORD;
    else process.env.ACCOUNT_PASSWORD = savedPassword;
  });

  it('refreshes all four account hashes for the active mode on every boot', async () => {
    process.env.AI_MODE = 'gpu';
    process.env.ACCOUNT_PASSWORD = 'new-gpu-password';
    await ensureDatabase();

    globalDb.sitegateBoot = undefined;
    process.env.AI_MODE = 'mock';
    delete process.env.ACCOUNT_PASSWORD;
    await ensureDatabase();

    const seedCalls = poolQuery.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO users'));
    expect(seedCalls).toHaveLength(2);
    for (const [sql] of seedCalls) {
      expect(String(sql)).toContain('ON CONFLICT (username) DO UPDATE');
      expect(String(sql)).toContain('SET password_hash = EXCLUDED.password_hash');
    }
    expect(seedCalls[0][1]).toHaveLength(1);
    expect(seedCalls[1][1]).toHaveLength(1);
    expect(seedCalls[0][1][0]).not.toBe(seedCalls[1][1][0]);
  });
});
