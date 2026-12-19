import { test, type TC } from '../lib/tc';
import { items, submit, testApi } from '../lib/api';
import { series } from '../lib/data';
import { compose, waitHealthy } from '../lib/docker';
import { evidencePage } from '../lib/ui';

async function visit(tc: TC, user: string, path: string, allowed: boolean): Promise<void> {
  await tc.loginAs(user);
  await tc.step(`${user} opens ${path}`);
  const resp = await tc.page.goto(path);
  await tc.hud.sync();
  await tc.page.waitForTimeout(500);
  const landed = new URL(tc.page.url()).pathname;
  const ok = allowed ? landed === path && resp?.status() === 200 : landed === '/login' || resp?.status() === 403;
  await tc.truthy(`${user} ${path} ${allowed ? 'allowed' : 'denied (redirect /login or 403)'}`, ok, `${landed} HTTP ${resp?.status()}`);
}

test('TC-G12-01 staff2 sees only U2; reviewer sees U1 and U2', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await submit(await tc.api('staff1'), series('p3_nh0_nm0_nv0', 'g12u1_', 3));
  await submit(await tc.api('staff2'), series('p5_nh0_nm1_nv0', 'g12u2_', 2));
  await tc.loginAs('staff2', '/results');
  await page.locator('[data-testid="result-row"]').first().waitFor();
  await page.waitForTimeout(1000);
  const units2 = await page.locator('[data-testid="result-row"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-unit')));
  await tc.eq('staff2 rows', units2, ['U2', 'U2']);
  await tc.eq('staff2 API: no U1 items', (await items(await tc.api('staff2'))).some((i) => i.unit === 'U1'), false);
  await tc.loginAs('reviewer1', '/results');
  await page.locator('[data-testid="result-row"]').nth(4).waitFor();
  await page.waitForTimeout(1000);
  const unitsR = await page.locator('[data-testid="result-row"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-unit')));
  await tc.eq('reviewer rows per unit', [unitsR.filter((u) => u === 'U1').length, unitsR.filter((u) => u === 'U2').length], [3, 2]);
});

test('TC-G12-02 admin1 cannot submit / see results / report; staff1 cannot open telemetry / report', async ({ tc }) => {
  await tc.reset();
  for (const p of ['/submit', '/results', '/report']) await visit(tc, 'admin1', p, false);
  const adm = await tc.api('admin1');
  const r = await submit(adm, series('p3_nh0_nm0_nv0', 'g12adm', 1));
  await tc.eq('admin1 POST /api/batches', r.status(), 403);
  await tc.eq('admin1 GET /api/items', (await adm.get('/api/items')).status(), 403);
  await tc.eq('admin1 GET /api/report', (await adm.get('/api/report')).status(), 403);
  for (const p of ['/telemetry', '/report']) await visit(tc, 'staff1', p, false);
  const s1 = await tc.api('staff1');
  await tc.eq('staff1 GET /api/telemetry', (await s1.get('/api/telemetry')).status(), 403);
  await tc.eq('items after denied calls', (await items(s1)).length, 0);
});

test('TC-G12-03 reviewer1: results and report allowed, telemetry denied', async ({ tc }) => {
  await tc.reset();
  await visit(tc, 'reviewer1', '/results', true);
  await visit(tc, 'reviewer1', '/report', true);
  await visit(tc, 'reviewer1', '/telemetry', false);
  const rev = await tc.api('reviewer1');
  await tc.eq('reviewer1 GET /api/telemetry', (await rev.get('/api/telemetry')).status(), 403);
  await tc.eq('reviewer1 POST /api/batches', (await submit(rev, series('p3_nh0_nm0_nv0', 'g12rev', 1))).status(), 403);
});

test('TC-FR11-01 health schema and build-stamp on every role page', async ({ tc }) => {
  const anon = await tc.api();
  const h = await anon.get('/api/health');
  await tc.eq('GET /api/health', [h.status(), await h.json()], [200, { status: 'ok' }]);
  const stamps: Array<[string, string]> = [];
  const pages: Array<[string | null, string]> = [[null, '/login'], ['staff1', '/submit'], ['staff1', '/results'], ['reviewer1', '/report'], ['admin1', '/telemetry']];
  for (const [user, p] of pages) {
    if (user) await tc.loginAs(user);
    else await tc.page.context().clearCookies();
    await tc.goto(p);
    const s = tc.page.getByTestId('build-stamp');
    await s.scrollIntoViewIfNeeded();
    await tc.page.waitForTimeout(500);
    const text = ((await s.textContent()) ?? '').trim();
    stamps.push([`${user ?? 'anonymous'} ${p}`, text]);
    await tc.truthy(`${p}: build-stamp has tag, mode, UTC time`, /^hw-15a-c3bv3n · mock · \S+ · \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text), text);
  }
  tc.note('stamps', stamps);
  await evidencePage(tc, 'TC-FR11-01 · build-stamp per page', stamps);
  const commit = stamps[0][1].split(' · ')[2];
  await tc.truthy('short commit is 7 hex characters (FR-11)', /^[0-9a-f]{7}$/.test(commit), commit);
});

test('TC-FR13-01 Test API: key required, feature flag, reset reliable', async ({ tc }) => {
  test.setTimeout(300_000);
  const c = await tc.api();
  await evidencePage(tc, 'TC-FR13-01 · Test API', [['endpoints', 'POST /api/test/reset · POST /api/test/dispatcher'], ['header', 'X-Test-Key']]);
  await tc.eq('reset without key', (await testApi(c, '/api/test/reset', {}, null)).status(), 403);
  await tc.eq('reset with wrong key', (await testApi(c, '/api/test/reset', {}, 'wrong-key')).status(), 403);
  await tc.eq('dispatcher without key', (await testApi(c, '/api/test/dispatcher', { paused: true }, null)).status(), 403);
  await tc.eq('dispatcher with key', (await testApi(c, '/api/test/dispatcher', { paused: true })).status(), 200);
  await tc.eq('dispatcher bad body', (await testApi(c, '/api/test/dispatcher', { paused: 'yes' })).status(), 400);
  await tc.eq('dispatcher resume', (await testApi(c, '/api/test/dispatcher', { paused: false })).status(), 200);
  await tc.step('recreate web with ENABLE_TEST_API=0');
  try {
    compose(['up', '-d', '--no-build', '--no-deps', 'web'], { ENABLE_TEST_API: '0' });
    await waitHealthy(180_000);
    await tc.eq('flag off: reset with key -> 404', (await testApi(c, '/api/test/reset')).status(), 404);
    await tc.eq('flag off: dispatcher with key -> 404', (await testApi(c, '/api/test/dispatcher', { paused: true })).status(), 404);
  } finally {
    await tc.step('restore web with ENABLE_TEST_API=1');
    compose(['up', '-d', '--no-build', '--no-deps', 'web'], { ENABLE_TEST_API: '1' });
    await waitHealthy(180_000);
  }
  await tc.step('reliability: 40 resets in a row with the right key (idle dispatcher)');
  const codes: number[] = [];
  for (let i = 0; i < 40; i += 1) codes.push((await testApi(c, '/api/test/reset')).status());
  const bad = codes.filter((x) => x !== 200).length;
  tc.note('reset_codes', codes.join(','));
  await evidencePage(tc, 'TC-FR13-01 · 40 x POST /api/test/reset', [['HTTP codes', codes.join(' ')], ['non-200', String(bad)]]);
  await tc.eq('40/40 resets answer 200', bad, 0);

  // DEF-01 regression: the deadlock showed up when a reset met a worker holding dispatcher_state / items.
  await tc.step('reliability: 40 resets in a row while the dispatcher workers are processing');
  const staff = await tc.api('staff1');
  const busy: Array<{ round: number; processing: number; code: number }> = [];
  for (let i = 1; i <= 40; i += 1) {
    await submit(staff, series('p3_nh0_nm0_nv0', `rz${String(i).padStart(2, '0')}_`, 8));
    let processing = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      processing = (await items(staff)).filter((x) => x.status === 'PROCESSING').length;
      if (processing > 0) break;
      await tc.page.waitForTimeout(25);
    }
    busy.push({ round: i, processing, code: (await testApi(c, '/api/test/reset')).status() });
  }
  await tc.page.waitForTimeout(3000); // in-flight requests of truncated items finish and try to write
  const leftover = (await items(staff)).length;
  const busyBad = busy.filter((b) => b.code !== 200).length;
  tc.note('busy_reset_codes', busy.map((b) => b.code).join(','));
  tc.note('busy_processing_at_reset', busy.map((b) => b.processing).join(','));
  await evidencePage(tc, 'TC-FR13-01 · 40 x reset while workers run', [
    ['HTTP codes', busy.map((b) => b.code).join(' ')],
    ['rounds with PROCESSING items at reset', `${busy.filter((b) => b.processing > 0).length}/40`],
    ['non-200', String(busyBad)],
    ['items 3 s after the last reset', String(leftover)],
  ]);
  await tc.eq('busy dispatcher: 40/40 resets answer 200', busyBad, 0);
  await tc.truthy('busy dispatcher: every reset met PROCESSING items', busy.every((b) => b.processing > 0), busy.filter((b) => b.processing === 0).map((b) => b.round).join(',') || 'all');
  await tc.eq('no stale worker write after the last reset', leftover, 0);
});
