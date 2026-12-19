import { expect, type Locator, type Page } from '@playwright/test';
import type { Upload } from './data';
import type { TC } from './tc';

const FINAL_RE = /^(OK|WARN|ALERT|INVALID|ERROR)$/;

export function row(page: Page, item: string): Locator {
  return page.locator(`[data-testid="result-row"][data-item="${item}"]`);
}

/** Fill the real login form. */
export async function uiLogin(tc: TC, user: string, password: string): Promise<void> {
  const { page } = tc;
  await tc.goto('/login');
  await tc.step(`login form: ${user} / ${password === 'Hw-test-pass' ? 'correct password' : 'wrong password'}`);
  await page.getByTestId('login-username').fill(user);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

/** Upload through /submit like a user; returns the submit-error text ('' when accepted). */
export async function uiSubmit(tc: TC, files: Upload[], urgent = false): Promise<string> {
  const { page } = tc;
  if (!page.url().endsWith('/submit')) await tc.goto('/submit');
  await tc.step(`/submit: choose ${files.length} file(s)${urgent ? ' + urgent' : ''}: ${files.slice(0, 3).map((f) => f.name).join(', ')}${files.length > 3 ? ' ...' : ''}`);
  await page.getByTestId('submit-files').setInputFiles(files.map((f) => ({ name: f.name, mimeType: f.mimeType, buffer: f.buffer })));
  const box = page.getByTestId('submit-urgent');
  if (urgent !== (await box.isChecked())) await box.setChecked(urgent);
  await page.waitForTimeout(400);
  const resp = page.waitForResponse((r) => r.url().endsWith('/api/batches') && r.request().method() === 'POST', { timeout: 120_000 });
  await page.getByTestId('submit-send').click();
  const r = await resp;
  if (r.status() === 201) {
    await expect(page.locator('.success-box')).toBeVisible();
    await page.waitForTimeout(300);
    return '';
  }
  const err = page.getByTestId('submit-error');
  await expect(err).toBeVisible();
  await page.waitForTimeout(500);
  return (await err.textContent()) ?? '';
}

/** Open /results and wait until the row for `item` has a final status; returns its data-status. */
export async function waitRowFinal(tc: TC, item: string, timeoutMs = 60_000): Promise<string> {
  const { page } = tc;
  if (!page.url().endsWith('/results')) await tc.goto('/results');
  await tc.step(`/results: wait for ${item} to reach a final status`);
  const r = row(page, item);
  await expect(r).toHaveCount(1, { timeout: timeoutMs });
  await expect(r).toHaveAttribute('data-status', FINAL_RE, { timeout: timeoutMs });
  await highlight(r);
  return (await r.getAttribute('data-status')) ?? '';
}

export async function highlight(loc: Locator): Promise<void> {
  await loc.first().scrollIntoViewIfNeeded().catch(() => undefined);
  await loc.first().evaluate((el) => {
    (el as HTMLElement).style.outline = '4px solid #f59e0b';
    (el as HTMLElement).style.outlineOffset = '2px';
    el.scrollIntoView({ block: 'center' });
  }).catch(() => undefined);
}

export async function attrs(loc: Locator, names: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const n of names) out[n] = await loc.getAttribute(n);
  return out;
}

/** Render a small evidence page (for service / config checks that have no web screen). */
export async function evidencePage(tc: TC, title: string, rows: Array<[string, string]>, pre = ''): Promise<void> {
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
  const html = `<html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0f172a;color:#e2e8f0;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;padding:14px 16px 110px}
    h1{font-size:16px;color:#38bdf8;margin:0 0 10px} table{border-collapse:collapse;width:100%}
    td{border-bottom:1px solid #1e293b;padding:4px 6px;vertical-align:top} td:first-child{color:#94a3b8;width:34%}
    pre{background:#020617;border:1px solid #1e293b;padding:8px;white-space:pre-wrap;word-break:break-all;font-size:11.5px;color:#cbd5e1}
  </style></head><body><h1>${esc(title)}</h1><table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>${pre ? `<pre>${esc(pre)}</pre>` : ''}</body></html>`;
  await tc.page.setContent(html);
  await tc.hud.sync();
  await tc.page.waitForTimeout(600);
}
