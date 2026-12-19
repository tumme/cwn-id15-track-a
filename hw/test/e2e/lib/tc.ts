import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { apiAs, reset, setPaused } from './api';
import { GIF_DIR, MODE, RUN_DIR } from './env';
import { GifRecorder, type GifStats } from './gif';
import { Hud, HUD_INIT } from './hud';

export interface CheckRecord {
  ok: boolean;
  label: string;
  actual: unknown;
  expected: unknown;
}

/** Per-Test-Case helper: HUD steps, recorded assertions, API clients, evidence notes. */
export class TC {
  readonly checks: CheckRecord[] = [];
  readonly notes: Record<string, unknown> = {};
  private clients: APIRequestContext[] = [];
  private admin: APIRequestContext | null = null;

  constructor(readonly page: Page, readonly hud: Hud, readonly id: string) {}

  async step(text: string): Promise<void> {
    await this.hud.step(text);
  }

  /** Assert deep equality; the check is recorded and drawn on the HUD before expect() runs. */
  async eq(label: string, actual: unknown, expected: unknown): Promise<void> {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    this.checks.push({ ok, label, actual, expected });
    await this.hud.check({ ok, label: ok ? label : `${label}: got ${short(actual)} want ${short(expected)}` });
    expect(actual, label).toEqual(expected);
  }

  async truthy(label: string, cond: boolean, actual: unknown = cond, expected: unknown = true): Promise<void> {
    this.checks.push({ ok: cond, label, actual, expected });
    await this.hud.check({ ok: cond, label: cond ? label : `${label}: got ${short(actual)}` });
    expect(cond, `${label} (actual ${short(actual)})`).toBe(true);
  }

  note(key: string, value: unknown): void {
    this.notes[key] = value;
  }

  /** Separate HTTP client logged in as `user` (closed automatically). */
  async api(user?: string, baseURL?: string): Promise<APIRequestContext> {
    const c = await apiAs(user, baseURL);
    this.clients.push(c);
    return c;
  }

  /** Anonymous client used for the Test API (reset / dispatcher). */
  async testClient(): Promise<APIRequestContext> {
    if (!this.admin) this.admin = await this.api();
    return this.admin;
  }

  async reset(): Promise<void> {
    await this.step('POST /api/test/reset (X-Test-Key)');
    const failed = await reset(await this.testClient());
    if (failed) this.note('reset_503_retries', ((this.notes.reset_503_retries as number) ?? 0) + failed);
  }

  async pause(paused: boolean): Promise<void> {
    await this.step(`POST /api/test/dispatcher {"paused": ${paused}}`);
    await setPaused(await this.testClient(), paused);
  }

  /** Log the browser in through the API (cookie shared with the page) and open `to`. */
  async loginAs(user: string, to?: string): Promise<void> {
    await this.page.context().clearCookies();
    await this.step(`login ${user}`);
    const r = await this.page.request.post('/api/auth/login', { data: { username: user, password: 'Hw-test-pass' } });
    expect(r.status(), `login ${user}`).toBe(200);
    if (to) await this.goto(to);
  }

  async goto(url: string): Promise<void> {
    await this.page.goto(url);
    await this.hud.sync();
  }

  async dispose(): Promise<void> {
    for (const c of this.clients) await c.dispose().catch(() => undefined);
    this.clients = [];
  }
}

function short(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? 'undefined' : s.length > 60 ? `${s.slice(0, 57)}...` : s;
}

export const test = base.extend<{ tc: TC }>({
  tc: async ({ page }, use, testInfo) => {
    const [id, ...rest] = testInfo.title.split(' ');
    const title = rest.join(' ');
    await page.addInitScript(HUD_INIT);
    const hud = new Hud(page, id, title, MODE === 'bughunt' ? 'BUG_MODE=1 run' : 'mock mode');
    await page.goto('about:blank');
    await page.setContent('<html><body style="margin:0;background:#0f172a"></body></html>');
    await hud.sync();
    const rec = new GifRecorder(page);
    await rec.start();
    await rec.snap();
    const tc = new TC(page, hud, id);
    const t0 = Date.now();
    try {
      await use(tc);
    } finally {
      const failed = testInfo.errors.length > 0 || (testInfo.status !== undefined && testInfo.status !== 'skipped' && testInfo.status !== testInfo.expectedStatus);
      // BLOCKED = the TC cannot run here (e.g. needs files from the real Modal GPU run); recorded as its own outcome, never as a pass
      const blockedBy = testInfo.annotations.find((a) => a.type === 'BLOCKED')?.description;
      const blocked = !failed && blockedBy !== undefined;
      const firstError = testInfo.errors[0]?.message?.split('\n')[0]?.replace(/\u001b\[[0-9;]*m/g, '') ?? '';
      // make sure the result screen is drawn even after a failure, then hold it ~1.5 s
      try {
        // after a failure, leave a clean stack (no paused queue, no leftover items still being dispatched)
        if (testInfo.errors.length > 0) await reset(await tc.testClient()).catch(() => undefined);
        await hud.verdict(failed ? 'FAIL' : blocked ? 'BLOCKED' : 'PASS', failed ? firstError.slice(0, 140) : blocked ? String(blockedBy).slice(0, 140) : `${tc.checks.length} checks passed`);
        await page.waitForTimeout(1500);
      } catch {
        /* page gone */
      }
      await rec.stop();
      let gif: GifStats | { error: string };
      const keepGif = MODE !== 'bughunt' || failed;
      try {
        gif = keepGif ? rec.encode(path.join(GIF_DIR, `${id}.gif`)) : { error: 'not kept (bug-hunt run, test passed)' };
      } catch (e) {
        gif = { error: String(e) };
      }
      await tc.dispose();
      const record = {
        id,
        title,
        mode: MODE,
        status: failed ? 'failed' : blocked ? 'blocked' : 'passed',
        blocked_reason: blocked ? blockedBy : undefined,
        error: testInfo.errors.map((e) => (e.message ?? '').replace(/\u001b\[[0-9;]*m/g, '')).join('\n---\n') || null,
        duration_s: Number(((Date.now() - t0) / 1000).toFixed(1)),
        finished_utc: new Date().toISOString(),
        checks: tc.checks,
        notes: tc.notes,
        gif: 'file' in gif ? { ...gif, file: path.relative(path.resolve(RUN_DIR, '..', '..', '..'), gif.file) } : gif,
      };
      fs.mkdirSync(path.join(RUN_DIR, 'tc'), { recursive: true });
      fs.writeFileSync(path.join(RUN_DIR, 'tc', `${id}.json`), JSON.stringify(record, null, 1));
      await testInfo.attach('tc-record', { body: JSON.stringify(record, null, 1), contentType: 'application/json' });
    }
  },
});

export { expect };
