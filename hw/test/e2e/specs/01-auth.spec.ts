import { test } from '../lib/tc';
import { items, submit } from '../lib/api';
import { photo, series } from '../lib/data';
import { uiLogin } from '../lib/ui';

const STAMP_RE = /^(\S+) · (mock|gpu) · (\S+) · (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)/;

test('TC-AUTH-01 login staff1: redirect, HttpOnly session, build-stamp', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await page.context().clearCookies();
  await tc.step('open / without a session');
  await tc.goto('/');
  await tc.eq('anonymous / redirects to /login', new URL(page.url()).pathname, '/login');
  await uiLogin(tc, 'staff1', 'Hw-test-pass');
  await page.waitForURL('**/submit');
  await tc.hud.sync();
  await tc.eq('staff1 lands on /submit', new URL(page.url()).pathname, '/submit');
  const cookie = (await page.context().cookies()).find((c) => c.name === 'sg_session');
  await tc.truthy('session cookie is HttpOnly', Boolean(cookie?.httpOnly), cookie ? { httpOnly: cookie.httpOnly, sameSite: cookie.sameSite } : null);
  const stamp = ((await page.getByTestId('build-stamp').textContent()) ?? '').trim();
  tc.note('build_stamp', stamp);
  const m = STAMP_RE.exec(stamp);
  await tc.truthy('build-stamp = tag · mode · commit · UTC', Boolean(m), stamp);
  await tc.eq('STUDENT_TAG', m?.[1], 'hw-15a-c3bv3n');
  await tc.eq('AI_MODE', m?.[2], 'mock');
  const skew = m ? Math.abs(Date.parse(m[4]) - Date.now()) / 1000 : 999;
  await tc.truthy('stamp UTC within 120 s of now', skew < 120, `${skew.toFixed(0)} s`);
});

test('TC-AUTH-02 wrong password: login-error, no session', async ({ tc }) => {
  const { page } = tc;
  await page.context().clearCookies();
  await uiLogin(tc, 'staff1', 'wrong-pass-1');
  const err = page.getByTestId('login-error');
  await err.waitFor({ state: 'visible' });
  await tc.truthy('login-error visible', await err.isVisible(), (await err.textContent())?.trim());
  await tc.eq('still on /login', new URL(page.url()).pathname, '/login');
  const cookie = (await page.context().cookies()).find((c) => c.name === 'sg_session');
  await tc.eq('no session cookie', cookie?.value ?? null, null);
  await tc.step('try /submit without a session');
  await tc.goto('/submit');
  await tc.eq('/submit redirects to /login', new URL(page.url()).pathname, '/login');
});

test('TC-AUTH-03 role matrix pages and APIs; staff2 cannot see U1', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const s1 = await tc.api('staff1');
  await tc.step('staff1 submits 2 photos (U1) through the API');
  await submit(s1, series('p3_nh0_nm0_nv0', 'auth', 2));
  const matrix: Array<[string, string, boolean]> = [
    ['staff1', '/submit', true], ['staff1', '/results', true], ['staff1', '/report', false], ['staff1', '/telemetry', false],
    ['reviewer1', '/results', true], ['reviewer1', '/report', true], ['reviewer1', '/submit', false], ['reviewer1', '/telemetry', false],
    ['admin1', '/telemetry', true], ['admin1', '/submit', false], ['admin1', '/results', false], ['admin1', '/report', false],
  ];
  const seen: string[] = [];
  for (const [user, path, allowed] of matrix) {
    await tc.loginAs(user);
    await tc.step(`${user} opens ${path} (expect ${allowed ? 'allowed' : 'redirect /login or 403'})`);
    const resp = await page.goto(path);
    await tc.hud.sync();
    const landed = new URL(page.url()).pathname;
    const ok = allowed ? landed === path && resp?.status() === 200 : landed === '/login' || resp?.status() === 403;
    seen.push(`${user} ${path} -> ${landed} ${resp?.status()}`);
    await tc.truthy(`${user} ${path} ${allowed ? 'allowed' : 'denied'}`, ok, `${landed} HTTP ${resp?.status()}`);
  }
  tc.note('matrix', seen);
  await tc.step('staff2: /results and GET /api/items must not show U1');
  await tc.loginAs('staff2', '/results');
  await page.waitForTimeout(800);
  await tc.eq('staff2 result-row with data-unit=U1', await page.locator('[data-testid="result-row"][data-unit="U1"]').count(), 0);
  const s2 = await tc.api('staff2');
  const list = await items(s2);
  await tc.eq('staff2 API items of U1', list.filter((i) => i.unit === 'U1').length, 0);
  await tc.step('unauthorised API calls: anonymous items, admin batch submit');
  const anon = await tc.api();
  await tc.truthy('anonymous GET /api/items -> 401/403', [401, 403].includes((await anon.get('/api/items')).status()));
  const adm = await tc.api('admin1');
  const r = await submit(adm, [photo('p3_nh0_nm0_nv0_admin.jpg')]);
  await tc.eq('admin1 POST /api/batches status', r.status(), 403);
  await tc.eq('items after denied calls (no side effect)', (await items(s1)).length, 2);
});
