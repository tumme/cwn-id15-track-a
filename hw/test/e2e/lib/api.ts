import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { BASE_URL, FINAL, PASSWORD, TEST_KEY } from './env';
import type { Upload } from './data';

export interface Item {
  id: string;
  item: string;
  unit: string;
  urgent: boolean;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  upstream: string | null;
  request_id: string | null;
  P: number | null;
  NH: number | null;
  NM: number | null;
  NV: number | null;
  last_error: string | null;
  received_at: string;
}

export interface ReportRow {
  unit: string;
  total: number;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
  ok_rate: string;
  red: boolean;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A separate HTTP client (own cookie jar) logged in as `user` (or anonymous). */
export async function apiAs(user?: string, baseURL = BASE_URL): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({ baseURL });
  if (user) await login(ctx, user);
  return ctx;
}

export async function login(ctx: APIRequestContext, user: string, password = PASSWORD): Promise<APIResponse> {
  const r = await ctx.post('/api/auth/login', { data: { username: user, password } });
  if (r.status() !== 200 && password === PASSWORD) throw new Error(`login ${user} failed: HTTP ${r.status()}`);
  return r;
}

export async function testApi(ctx: APIRequestContext, pathname: string, body?: unknown, key: string | null = TEST_KEY): Promise<APIResponse> {
  const headers: Record<string, string> = {};
  if (key !== null) headers['X-Test-Key'] = key;
  return ctx.post(pathname, { headers, data: body ?? {} });
}

/**
 * POST /api/test/reset. DEF-01 (deadlock between TRUNCATE and the dispatcher) is fixed in the web; the harness
 * still retries up to 4 times so a regression cannot hide every other result, and returns how many attempts
 * failed so each TC records it (notes.reset_503_retries). TC-FR13-01 checks reset without any retry.
 */
export async function reset(ctx: APIRequestContext): Promise<number> {
  let failures = 0;
  for (let i = 0; i < 5; i += 1) {
    const r = await testApi(ctx, '/api/test/reset');
    if (r.status() === 200) return failures;
    failures += 1;
    await sleep(300);
  }
  throw new Error(`reset failed ${failures} times in a row`);
}

export async function setPaused(ctx: APIRequestContext, paused: boolean): Promise<void> {
  const r = await testApi(ctx, '/api/test/dispatcher', { paused });
  if (r.status() !== 200) throw new Error(`dispatcher paused=${paused} failed: HTTP ${r.status()}`);
}

export async function submit(ctx: APIRequestContext, files: Upload[], urgent = false): Promise<APIResponse> {
  const fd = new FormData();
  for (const f of files) fd.append('files', new Blob([new Uint8Array(f.buffer)], { type: f.mimeType }), f.name);
  fd.append('urgent', urgent ? 'true' : 'false');
  return ctx.post('/api/batches', { multipart: fd, timeout: 120_000 });
}

export async function items(ctx: APIRequestContext): Promise<Item[]> {
  const r = await ctx.get('/api/items');
  if (r.status() !== 200) throw new Error(`GET /api/items HTTP ${r.status()}`);
  return (await r.json()) as Item[];
}

export const isFinal = (s: string) => (FINAL as readonly string[]).includes(s);

/** Poll /api/items until `count` items (or all items) are final. */
export async function waitAllFinal(ctx: APIRequestContext, count?: number, timeoutMs = 120_000): Promise<Item[]> {
  const end = Date.now() + timeoutMs;
  let last: Item[] = [];
  while (Date.now() < end) {
    last = await items(ctx);
    const fin = last.filter((i) => isFinal(i.status));
    if ((count === undefined || last.length >= count) && fin.length === last.length && last.length > 0) return last;
    await sleep(300);
  }
  const pending = last.filter((i) => !isFinal(i.status)).map((i) => `${i.item}:${i.status}`);
  throw new Error(`items not final after ${timeoutMs} ms: ${pending.slice(0, 8).join(', ')}`);
}

export async function report(ctx: APIRequestContext, date?: string): Promise<ReportRow[]> {
  const r = await ctx.get(`/api/report${date ? `?date=${date}` : ''}`);
  if (r.status() !== 200) throw new Error(`GET /api/report HTTP ${r.status()}`);
  const body = (await r.json()) as ReportRow[] | { rows: ReportRow[] };
  return Array.isArray(body) ? body : body.rows;
}

export async function telemetry(ctx: APIRequestContext): Promise<{ pending_normal: number; paused: boolean; upstreams: Array<{ upstream: string; state: string; count: number }> }> {
  const r = await ctx.get('/api/telemetry');
  if (r.status() !== 200) throw new Error(`GET /api/telemetry HTTP ${r.status()}`);
  return r.json();
}

export function bangkokToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export { sleep };
