import { test, type TC } from '../lib/tc';
import { items, sleep, submit, telemetry, waitAllFinal } from '../lib/api';
import { photo, series } from '../lib/data';
import { sql } from '../lib/docker';
import { attrs, highlight, row, uiSubmit, waitRowFinal } from '../lib/ui';

const ROW_ATTRS = ['data-item', 'data-unit', 'data-urgent', 'data-status', 'data-original-status', 'data-seq', 'data-attempts', 'data-upstream', 'data-request-id'];

test('TC-FR06-01 reviewer sees 300 rows on one page, newest first, all row attributes', async ({ tc }) => {
  test.setTimeout(300_000);
  const { page } = tc;
  await tc.reset();
  const s1 = await tc.api('staff1');
  const s2 = await tc.api('staff2');
  const adm = await tc.api('admin1');
  for (let b = 0; b < 10; b += 1) {
    // G6 caps normal pending at 200, so wait for room before each batch of 30
    while ((await telemetry(adm)).pending_normal > 170) await sleep(300);
    await tc.step(`submit batch ${b + 1}/10 (30 photos, ${b % 2 ? 'staff2 U2' : 'staff1 U1'})`);
    const r = await submit(b % 2 ? s2 : s1, series(b % 2 ? 'p5_nh0_nm1_nv0' : 'p3_nh0_nm0_nv0', `b${String(b).padStart(2, '0')}_`, 30));
    if (r.status() !== 201) throw new Error(`batch ${b} HTTP ${r.status()}`);
  }
  await tc.loginAs('reviewer1', '/results');
  await tc.step('wait until all 300 are final');
  const rev = await tc.api('reviewer1');
  await waitAllFinal(rev, 300, 180_000);
  await tc.goto('/results');
  const rows = page.locator('[data-testid="result-row"]');
  await test.expect(rows).toHaveCount(300, { timeout: 30_000 });
  await tc.eq('result-row count (one page, no paging)', await rows.count(), 300);
  const all = await rows.evaluateAll((els, names) => els.map((e) => names.map((n) => e.getAttribute(n))), ROW_ATTRS);
  const missing = all.filter((vals) => vals.some((v) => v === null || v === '')).length;
  await tc.eq('rows with an empty required attribute', missing, 0);
  await tc.eq('first row = newest upload', all[0][0], 'p5_nh0_nm1_nv0_b09_30.jpg');
  await tc.eq('last row = oldest upload', all[299][0], 'p3_nh0_nm0_nv0_b00_01.jpg');
  await tc.eq('units present', [...new Set(all.map((v) => v[1]))].sort(), ['U1', 'U2']);
  const seqs = all.map((v) => Number(v[5])).sort((a, b) => a - b);
  await tc.eq('data-seq is 1..300 without gaps', seqs.every((s, i) => s === i + 1), true);
  tc.note('sample_row', Object.fromEntries(ROW_ATTRS.map((n, i) => [n, all[0][i]])));
  await tc.step('scroll through the 300 rows');
  for (const frac of [0.25, 0.5, 0.75, 1]) {
    await page.evaluate((f) => window.scrollTo(0, document.body.scrollHeight * f), frac);
    await page.waitForTimeout(500);
  }
  await highlight(rows.last());
  await page.waitForTimeout(600);
});

test('TC-FR06-02 status filter, photo and box overlay, P/NH/NM/NV tiles', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  const mix = ['p3_nh0_nm0_nv0_f1.jpg', 'p1_nh0_nm0_nv0_f2.jpg', 'p5_nh0_nm1_nv0_f3.jpg', 'p5_nh1_nm0_nv0_f4.jpg', 'p0_nh0_nm0_nv0_f5.jpg'];
  await uiSubmit(tc, mix.map((n) => photo(n)));
  await waitAllFinal(await tc.api('staff1'), 5);
  await tc.loginAs('reviewer1', '/results');
  await page.waitForTimeout(1200);
  for (const [status, n] of [['OK', 2], ['WARN', 1], ['ALERT', 1], ['INVALID', 1], ['ALL', 5]] as const) {
    await tc.step(`filter ${status}`);
    await page.getByRole('button', { name: new RegExp(`^${status} \\(`) }).click();
    await page.waitForTimeout(700);
    const visible = page.locator('[data-testid="result-row"]');
    const statuses = await visible.evaluateAll((els) => els.map((e) => e.getAttribute('data-status')));
    await tc.eq(`filter ${status}: rows`, statuses.length, n);
    if (status !== 'ALL') await tc.eq(`filter ${status}: only ${status}`, statuses.every((s) => s === status), true);
  }
  const r = row(page, 'p5_nh1_nm0_nv0_f4.jpg');
  await highlight(r);
  const img = r.locator('img');
  await test.expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth), { timeout: 10_000 }).toBeGreaterThan(0);
  await tc.eq('photo shown at 640 px source width', await img.evaluate((e) => (e as HTMLImageElement).naturalWidth), 640);
  await tc.eq('overlay boxes = P+NH+NM+NV (conf 0.9 >= 0.25)', await r.locator('svg.result-overlay > g').count(), 6);
  const tiles = await r.locator('.count-val').allTextContents();
  await tc.eq('P / NH / NM / NV tiles', tiles.map((t) => t.trim()), ['5', '1', '0', '0']);
  await page.waitForTimeout(800);
});

async function openOverride(tc: TC, item: string): Promise<void> {
  const r = row(tc.page, item);
  await highlight(r);
  await r.getByTestId('override-open').click();
  await tc.page.getByTestId('override-reason').waitFor();
}

async function override(tc: TC, item: string, status: string, reason: string): Promise<string> {
  await tc.step(`override ${item} -> ${status}, reason "${reason}" (${[...reason.trim()].length} code points after trim)`);
  await openOverride(tc, item);
  await tc.page.getByTestId('override-status').selectOption(status);
  await tc.page.getByTestId('override-reason').fill(reason);
  await tc.page.waitForTimeout(400);
  await tc.page.getByTestId('override-submit').click();
  const err = tc.page.getByTestId('override-error');
  const closed = tc.page.getByTestId('override-reason');
  await Promise.race([err.waitFor({ state: 'visible' }), closed.waitFor({ state: 'detached' })]);
  await tc.page.waitForTimeout(600);
  if (await err.isVisible()) {
    const text = ((await err.textContent()) ?? '').trim();
    await tc.page.getByRole('button', { name: 'ปิด' }).click();
    return text;
  }
  return '';
}

test('TC-G8-01 override reasons of 9 and 4 code points are rejected', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const name = 'p5_nh0_nm1_nv0_g8.jpg';
  await submit(await tc.api('staff1'), [photo(name)]);
  await tc.loginAs('reviewer1', '/results');
  await tc.eq('item is WARN', await waitRowFinal(tc, name), 'WARN');
  for (const reason of ['เงาบังหัว', 'ผ่าน']) {
    const err = await override(tc, name, 'OK', reason);
    await tc.truthy(`"${reason}" (${[...reason].length}) -> override-error`, err.length > 0, err);
  }
  await page.waitForTimeout(1200);
  const a = await attrs(row(page, name), ['data-status', 'data-original-status']);
  await tc.eq('status unchanged', [a['data-status'], a['data-original-status']], ['WARN', 'WARN']);
  await tc.eq('audit rows', Number(sql('SELECT count(*) FROM overrides')[0][0]), 0);
});

test('TC-G8-02 reasons of 10 / 11 / padded 10 accepted, padded 9 rejected; original kept; audit', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const names = ['p5_nh0_nm1_nv0_g8a.jpg', 'p5_nh0_nm1_nv0_g8b.jpg', 'p5_nh0_nm1_nv0_g8c.jpg'];
  await submit(await tc.api('staff1'), names.map((n) => photo(n)));
  await tc.loginAs('reviewer1', '/results');
  for (const n of names) await waitRowFinal(tc, n);
  await tc.eq('"เงาบังหมวก" (10) accepted', await override(tc, names[0], 'OK', 'เงาบังหมวก'), '');
  await tc.eq('"คนยืนไกลมาก" (11) accepted', await override(tc, names[1], 'ALERT', 'คนยืนไกลมาก'), '');
  const rej = await override(tc, names[2], 'OK', ' เงาบังหัว ');
  await tc.truthy('" เงาบังหัว " (9 after trim) rejected', rej.length > 0, rej);
  await tc.eq('"  เงาบังหมวก  " (10 after trim) accepted', await override(tc, names[2], 'OK', '  เงาบังหมวก  '), '');
  await page.waitForTimeout(1500);
  const got = [];
  for (const n of names) {
    const a = await attrs(row(page, n), ['data-status', 'data-original-status']);
    got.push([a['data-status'], a['data-original-status']]);
  }
  await tc.eq('status / original-status', got, [['OK', 'WARN'], ['ALERT', 'WARN'], ['OK', 'WARN']]);
  const rev = await tc.api('reviewer1');
  const list = await items(rev);
  const audit = await (await rev.get(`/api/items/${list.find((i) => i.item === names[2])!.id}/overrides`)).json();
  tc.note('audit_g8c', audit);
  await tc.eq('audit entry (before/after/user/reason trimmed)', audit.map((x: Record<string, string>) => [x.status_before, x.status_after, x.edited_by, x.reason]), [['WARN', 'OK', 'reviewer1', 'เงาบังหมวก']]);
  await tc.truthy('audit has edit time', Boolean(audit[0]?.edited_at), audit[0]?.edited_at);
  await tc.eq('audit rows total', Number(sql('SELECT count(*) FROM overrides')[0][0]), 3);
  await highlight(row(page, names[2]));
  await page.waitForTimeout(600);
});

test('TC-G8-03 staff1 / admin1 cannot override (403, no button, no audit)', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const name = 'p5_nh0_nm1_nv0_g8s.jpg';
  const s1 = await tc.api('staff1');
  await submit(s1, [photo(name)]);
  await tc.loginAs('staff1', '/results');
  await waitRowFinal(tc, name);
  await tc.eq('staff1 sees no override-open', await page.getByTestId('override-open').count(), 0);
  const id = (await items(s1))[0].id;
  const body = { status: 'OK', reason: 'ทดสอบสิทธิ์แก้ผลยี่สิบตัวอักษร' };
  await tc.eq('staff1 POST override -> 403', (await s1.post(`/api/items/${id}/override`, { data: body })).status(), 403);
  const adm = await tc.api('admin1');
  await tc.eq('admin1 POST override -> 403', (await adm.post(`/api/items/${id}/override`, { data: body })).status(), 403);
  await tc.eq('status unchanged', (await items(s1))[0].status, 'WARN');
  await tc.eq('audit rows', Number(sql('SELECT count(*) FROM overrides')[0][0]), 0);
  await tc.loginAs('admin1');
  await tc.step('admin1 opens /results (not allowed)');
  await tc.goto('/results');
  await tc.eq('admin1 /results -> /login', new URL(page.url()).pathname, '/login');

});
