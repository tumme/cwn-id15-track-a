import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test, type TC } from '../lib/tc';
import { bangkokToday, items, setPaused, sleep, submit, telemetry, waitAllFinal } from '../lib/api';
import { photo, series, type Upload } from '../lib/data';
import { ACCESS_LOG, ERROR_LOG, accessLog, compose, docker, logSize, logTail, sql, waitHealthy } from '../lib/docker';
import { COMPOSE_DIR, NGINX_PORT, NGINX_URL, RUN_DIR, SIDE_PORT_B } from '../lib/env';
import { dropDb, startSideWeb, stopContainer, webEnvKey } from '../lib/sidecar';
import { attrs, evidencePage, highlight, row, uiSubmit } from '../lib/ui';

const NGINX = NGINX_URL;
const P3 = 'p3_nh0_nm0_nv0';

async function detect(file: Upload, headers: Record<string, string>): Promise<{ status: number; ms: number; body: any; h: Headers }> {
  const fd = new FormData();
  fd.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimeType }), file.name);
  const t0 = Date.now();
  const r = await fetch(`${NGINX}/v1/detect`, { method: 'POST', body: fd, headers });
  const ms = Date.now() - t0;
  const text = await r.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, ms, body, h: r.headers };
}

test('TC-FR12-01 mock contract: name parsing, suffix, fallback, poison, fail2, delay', async ({ tc }) => {
  const auth = { Authorization: `Bearer ${webEnvKey()}` };
  const rows: Array<[string, string]> = [];
  await evidencePage(tc, `TC-FR12-01 · POST /v1/detect through NGINX :${NGINX_PORT} (mock pool)`, [['contract', 'multipart "file", Bearer key, X-Attempt, X-Item-Id']]);
  const a = await detect(photo('p6_nh0_nm1_nv3_a.jpg'), auth);
  rows.push(['p6_nh0_nm1_nv3_a.jpg', `${a.status} ${JSON.stringify(a.body.answer)} ${a.ms} ms`]);
  await tc.eq('suffix name parsed', [a.status, a.body.answer], [200, { P: 6, NH: 0, NM: 1, NV: 3 }]);
  await tc.eq('raw schema: boxes = 10, conf_threshold, imgsz', [a.body.raw.boxes.length, typeof a.body.raw.conf_threshold, a.body.raw.imgsz], [10, 'number', 640]);
  await tc.truthy('delay >= MOCK_DELAY_MS 200', a.ms >= 200, `${a.ms} ms`);
  const g = await detect(photo('gate.jpg'), auth);
  rows.push(['gate.jpg', `${g.status} ${JSON.stringify(g.body.answer)}`]);
  await tc.eq('fallback gate.jpg -> p3_nh0_nm0_nv0', g.body.answer, { P: 3, NH: 0, NM: 0, NV: 0 });
  const png = await detect(photo('IMG_0001.png'), auth);
  await tc.eq('fallback PNG IMG_0001.png', [png.status, png.body.answer], [200, { P: 3, NH: 0, NM: 0, NV: 0 }]);
  const poison: number[] = [];
  for (let i = 1; i <= 3; i += 1) poison.push((await detect(photo(`${P3}_poison.jpg`), { ...auth, 'X-Attempt': String(i), 'X-Item-Id': 'e2e-p' })).status);
  rows.push(['poison x3', poison.join(', ')]);
  await tc.eq('poison -> 500 every time', poison, [500, 500, 500]);
  const fail2: number[] = [];
  for (let i = 1; i <= 3; i += 1) fail2.push((await detect(photo('p5_nh1_nm0_nv0_fail2.jpg'), { ...auth, 'X-Attempt': String(i), 'X-Item-Id': 'e2e-f' })).status);
  rows.push(['fail2 attempts 1..3', fail2.join(', ')]);
  await tc.eq('fail2 -> 500, 500, 200', fail2, [500, 500, 200]);
  await evidencePage(tc, 'TC-FR12-01 · results', rows);
});

test('TC-FR16-01 NGINX: Bearer key checked, 401s never reach an upstream, ids returned', async ({ tc }) => {
  const from = logSize(ACCESS_LOG);
  const good = await detect(photo(`${P3}_sec.jpg`), { Authorization: `Bearer ${webEnvKey()}` });
  const none = await detect(photo(`${P3}_sec.jpg`), {});
  const wrong = await detect(photo(`${P3}_sec.jpg`), { Authorization: 'Bearer wrong-key' });
  const rid = good.h.get('x-request-id') ?? '';
  const ups = good.h.get('x-upstream') ?? '';
  await sleep(500);
  const lines = logTail(ACCESS_LOG, from).split('\n').filter(Boolean);
  await evidencePage(tc, `TC-FR16-01 · NGINX :${NGINX_PORT} /v1/detect`, [
    ['correct key', `HTTP ${good.status} · X-Request-Id ${rid} · X-Upstream ${ups}`],
    ['no Authorization', `HTTP ${none.status} · X-Upstream "${none.h.get('x-upstream') ?? ''}"`],
    ['wrong key', `HTTP ${wrong.status} · X-Upstream "${wrong.h.get('x-upstream') ?? ''}"`],
    ['new access-log lines', String(lines.length)],
  ], lines.join('\n'));
  await tc.eq('correct key -> 200 with answer', [good.status, Object.keys(good.body.answer).sort()], [200, ['NH', 'NM', 'NV', 'P']]);
  await tc.truthy('X-Request-Id is 32 hex', /^[0-9a-f]{32}$/.test(rid), rid);
  await tc.truthy('X-Upstream is host:port', /^[\d.]+:(8101|8201)/.test(ups), ups);
  await tc.eq('no key / wrong key -> 401', [none.status, wrong.status], [401, 401]);
  await tc.eq('401s reached no upstream (empty X-Upstream)', [none.h.get('x-upstream') ?? '', wrong.h.get('x-upstream') ?? ''], ['', '']);
  await tc.eq('access log: only the proxied request', lines.map((l) => l.split('|')[0]), [rid]);
  await tc.eq('log line has 9 fields ending with tag', [lines[0]?.split('|').length, lines[0]?.split('|')[8]], [9, 'hw-15a-c3bv3n']);
});

test('TC-LB-01 30 photos use both mock upstreams (telemetry + access log)', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const from = logSize(ACCESS_LOG);
  await tc.loginAs('staff1', '/submit');
  await tc.eq('30 photos accepted', await uiSubmit(tc, series(P3, 'lb', 30)), '');
  await tc.goto('/results');
  const done = await waitAllFinal(await tc.api('staff1'), 30);
  await page.waitForTimeout(1000);
  await tc.loginAs('admin1', '/telemetry');
  const ups = page.getByTestId('upstream-row');
  await test.expect(ups).toHaveCount(2, { timeout: 10_000 });
  await page.waitForTimeout(1200);
  await highlight(ups.first());
  const rows = await ups.evaluateAll((els) => els.map((e) => [e.getAttribute('data-upstream'), e.getAttribute('data-state'), Number(e.getAttribute('data-count'))]));
  tc.note('upstream_rows', rows);
  await tc.eq('2 upstream rows, both count > 0', rows.map((r) => (r[2] as number) > 0), [true, true]);
  await tc.eq('counts add up to 30', rows.reduce((s, r) => s + (r[2] as number), 0), 30);
  await tc.eq('both up', rows.map((r) => r[1]), ['up', 'up']);
  const lines = logTail(ACCESS_LOG, from).split('\n').filter(Boolean).map((l) => l.split('|'));
  const addrs = [...new Set(lines.map((f) => f[2]))];
  tc.note('access_upstreams', addrs);
  await tc.eq('access log: 2 upstream addresses', addrs.length, 2);
  await tc.eq('access log: 30 lines, 9 fields each', [lines.length, lines.every((f) => f.length === 9)], [30, true]);
  const log = accessLog();
  await tc.eq('every row request_id/upstream in log', done.every((i) => log.some((l) => l.request_id === i.request_id && l.upstream_addr === i.upstream)), true);
});

test('TC-FO-01 stop mock-ai-1, wait 10 s, 20 photos all final non-ERROR, telemetry down', async ({ tc }) => {
  test.setTimeout(300_000);
  const { page } = tc;
  await tc.reset();
  const errFrom = logSize(ERROR_LOG);
  try {
    await tc.loginAs('admin1', '/telemetry');
    await tc.step('docker compose stop mock-ai-1');
    compose(['stop', 'mock-ai-1']);
    await tc.step('wait 10 s');
    await page.waitForTimeout(10_000);
    const s1 = await tc.api('staff1');
    await tc.step('staff1 submits 20 photos');
    await tc.eq('20 accepted', (await submit(s1, series(P3, 'fo', 20))).status(), 201);
    const tLast = Date.now();
    const done = await waitAllFinal(s1, 20, 60_000);
    const secs = (Date.now() - tLast) / 1000;
    tc.note('final_after_s', secs);
    tc.note('items', done.map((i) => [i.item, i.status, i.attempts, i.upstream]));
    await tc.eq('20 final, none ERROR', done.filter((i) => i.status !== 'ERROR').length, 20);
    await tc.truthy('final within 30 s of the last submit', secs <= 30, `${secs.toFixed(1)} s`);
    await page.reload();
    await tc.hud.sync();
    const ups = page.getByTestId('upstream-row');
    await page.waitForTimeout(1500);
    const rows = await ups.evaluateAll((els) => els.map((e) => [e.getAttribute('data-upstream'), e.getAttribute('data-state'), e.getAttribute('data-count')]));
    tc.note('upstream_rows', rows);
    const r1 = rows.find((r) => String(r[0]).endsWith(':8201'));
    const r0 = rows.find((r) => String(r[0]).endsWith(':8101'));
    await highlight(page.locator('[data-testid="upstream-row"][data-state="down"]'));
    await tc.eq('mock-ai-1 (:8201) data-state', r1?.[1], 'down');
    await tc.eq('mock-ai-0 (:8101) data-state', r0?.[1], 'up');
    const failLines = logTail(ERROR_LOG, errFrom).split('\n')
      .filter((l) => l.includes(':8201') && /(connect\(\) failed|timed out|refused|unreachable|temporarily disabled)/i.test(l));
    tc.note('error_log', failLines.slice(0, 3));
    await tc.truthy('nginx_error.log has a line for the failed :8201 upstream', failLines.length > 0, failLines[0] ?? 'none');
  } finally {
    await tc.step('docker compose start mock-ai-1');
    compose(['start', 'mock-ai-1']);
    for (let i = 0; i < 40; i += 1) {
      if (docker(['inspect', '-f', '{{.State.Health.Status}}', 'app-mock-ai-1-1']).trim() === 'healthy') break;
      await sleep(1000);
    }
  }
});

test('TC-NFR06-01 concurrent batches at the cap, web restart mid-run, repeated override', async ({ tc }) => {
  test.setTimeout(400_000);
  const { page } = tc;
  await tc.reset();
  await tc.pause(true);
  const s1 = await tc.api('staff1');
  const s2 = await tc.api('staff2');
  for (let b = 0; b < 7; b += 1) {
    const k = b < 6 ? 30 : 10;
    await submit(b % 2 ? s2 : s1, Array.from({ length: k }, (_, i) => photo(`${P3}_c${b}${String(i + 1).padStart(2, '0')}.jpg`)));
  }
  await tc.eq('pending before the race', (await telemetry(await tc.api('admin1'))).pending_normal, 190);
  await tc.step('5 concurrent batches of 5 normal photos at P = 190');
  const res = await Promise.all(Array.from({ length: 5 }, (_, k) => submit(k % 2 ? s2 : s1, series(P3, `race${k}_`, 5))));
  const codes = res.map((r) => r.status()).sort();
  tc.note('race_codes', codes);
  await tc.eq('exactly 2 accepted, 3 rejected 429', codes, [201, 201, 429, 429, 429]);
  await tc.eq('rows = 200 (no partial batch)', Number(sql('SELECT count(*) FROM items')[0][0]), 200);
  await tc.loginAs('admin1', '/telemetry');
  await page.waitForTimeout(1200);
  await tc.eq('telemetry-pending = 200', ((await page.getByTestId('telemetry-pending').textContent()) ?? '').trim(), '200');
  await setPaused(await tc.testClient(), false);
  await tc.step('dispatcher running: restart the web container while items are PROCESSING');
  await page.waitForTimeout(2500);
  const inflight = Number(sql("SELECT count(*) FROM items WHERE status = 'PROCESSING'")[0][0]);
  tc.note('processing_at_restart', inflight);
  compose(['restart', 'web']);
  await waitHealthy(180_000);
  const t0 = Date.now();
  await tc.loginAs('admin1', '/telemetry');
  await tc.step('wait until every item is final again (leases expire after 90 s)');
  const rev = await tc.api('reviewer1');
  const done = await waitAllFinal(rev, 200, 300_000);
  tc.note('recovery_s', (Date.now() - t0) / 1000);
  await tc.eq('no PROCESSING / QUEUED left', Number(sql("SELECT count(*) FROM items WHERE status IN ('QUEUED','PROCESSING')")[0][0]), 0);
  await tc.eq('attempts within 1..3', done.every((i) => i.attempts >= 1 && i.attempts <= 3), true);
  const seqs = done.map((i) => Number(i.seq)).sort((a, b) => a - b);
  await tc.eq('seq unique and 1..200', seqs.every((s, i) => s === i + 1), true);
  await tc.eq('no ERROR after restart', done.filter((i) => i.status === 'ERROR').length, 0);
  await tc.step('reviewer overrides one item twice (WARN source photo not needed: OK -> WARN -> ALERT)');
  const target = done[0];
  for (const [st, reason] of [['WARN', 'เงาบังหมวกครั้งแรก'], ['ALERT', 'ตรวจซ้ำพบไม่สวมหมวก']] as const) {
    const r = await rev.post(`/api/items/${target.id}/override`, { data: { status: st, reason } });
    await tc.eq(`override -> ${st}`, r.status(), 200);
  }
  const audit = await (await rev.get(`/api/items/${target.id}/overrides`)).json();
  await tc.eq('audit is append-only (2 rows, in order)', audit.map((x: Record<string, string>) => [x.status_before, x.status_after]), [['OK', 'WARN'], ['WARN', 'ALERT']]);
  await tc.eq('original status kept', (await items(rev)).find((i) => i.id === target.id)?.original_status, 'OK');
  await tc.loginAs('reviewer1', '/results');
  await highlight(row(page, target.item));
  await page.waitForTimeout(800);
});

test('TC-NFR08-01 data-testid / data-* contract on every page; rules unit tests without DB', async ({ tc }) => {
  test.setTimeout(240_000);
  const { page } = tc;
  await tc.reset();
  const need = async (ids: string[], where: string) => {
    const missing: string[] = [];
    for (const id of ids) if ((await page.getByTestId(id).count()) === 0) missing.push(id);
    await tc.eq(`${where}: missing testids`, missing, []);
  };
  await page.context().clearCookies();
  await tc.goto('/login');
  await page.getByTestId('login-username').fill('staff1');
  await page.getByTestId('login-password').fill('bad');
  await page.getByTestId('login-submit').click();
  await page.getByTestId('login-error').waitFor();
  await need(['login-username', 'login-password', 'login-submit', 'login-error', 'build-stamp'], '/login');
  await tc.loginAs('staff1', '/submit');
  await page.getByTestId('submit-send').click();
  await page.getByTestId('submit-error').waitFor();
  await need(['submit-files', 'submit-urgent', 'submit-send', 'submit-error', 'build-stamp'], '/submit');
  await tc.eq('submit-files is a multi-file input', await page.getByTestId('submit-files').evaluate((e) => [(e as HTMLInputElement).type, (e as HTMLInputElement).multiple]), ['file', true]);
  await tc.eq('submit-urgent is a checkbox', await page.getByTestId('submit-urgent').getAttribute('type'), 'checkbox');
  await uiSubmit(tc, [photo('p5_nh0_nm1_nv0_c1.jpg')]);
  await waitAllFinal(await tc.api('staff1'), 1);
  await tc.loginAs('reviewer1', '/results');
  await page.getByTestId('result-row').first().waitFor();
  await need(['result-row', 'override-open', 'build-stamp'], '/results (reviewer)');
  const a = await attrs(page.getByTestId('result-row').first(), ['data-item', 'data-unit', 'data-urgent', 'data-status', 'data-original-status', 'data-seq', 'data-attempts', 'data-upstream', 'data-request-id']);
  await tc.eq('result-row attributes all present', Object.values(a).every((v) => v !== null), true);
  await page.getByTestId('override-open').first().click();
  await page.getByTestId('override-submit').click();
  await page.getByTestId('override-error').waitFor();
  await need(['override-status', 'override-reason', 'override-submit', 'override-error'], 'override dialog');
  await tc.eq('override-status is a select', await page.getByTestId('override-status').evaluate((e) => e.tagName), 'SELECT');
  await tc.goto('/report');
  await need(['report-date', 'report-row', 'report-export-csv', 'build-stamp'], '/report');
  await tc.eq('report-date is input type=date', await page.getByTestId('report-date').getAttribute('type'), 'date');
  const rr = await attrs(page.getByTestId('report-row').first(), ['data-unit', 'data-ok-rate', 'data-alert', 'data-total', 'data-n-ok', 'data-n-warn', 'data-n-alert', 'data-n-invalid', 'data-n-error']);
  await tc.eq('report-row attributes all present', Object.values(rr).every((v) => v !== null), true);
  await tc.loginAs('admin1', '/telemetry');
  await need(['telemetry-pending', 'upstream-row', 'build-stamp'], '/telemetry');
  const ur = await attrs(page.getByTestId('upstream-row').first(), ['data-upstream', 'data-state', 'data-count']);
  await tc.eq('upstream-row attributes all present', Object.values(ur).every((v) => v !== null), true);
  await tc.step('web unit tests (vitest, rules module, no database)');
  const webDir = path.join(COMPOSE_DIR, 'web');
  const out = path.join(RUN_DIR, 'web-vitest.json');
  let summary = '';
  try {
    execFileSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${out}`], { cwd: webDir, env: { ...process.env, DATABASE_URL: 'postgres://invalid:invalid@127.0.0.1:1/none', CI: '1' }, encoding: 'utf8', timeout: 180_000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    /* the json report says what failed */
  }
  const fs = await import('node:fs');
  const rep = JSON.parse(fs.readFileSync(out, 'utf8'));
  summary = `${rep.numPassedTests}/${rep.numTotalTests} passed`;
  await evidencePage(tc, 'TC-NFR08-01 · vitest (app/web/tests, DATABASE_URL unreachable)', [['result', summary], ['suites', String(rep.numTotalTestSuites)]]);
  await tc.truthy('rules unit tests pass with no reachable DB', rep.numTotalTests > 0 && rep.numFailedTests === 0, summary);
});

test('TC-NFR10-01 env switches tag, AI_MODE, base URL, key, port without code edits; Bangkok report date', async ({ tc }) => {
  test.setTimeout(300_000);
  const { page } = tc;
  let side: Awaited<ReturnType<typeof startSideWeb>> | null = null;
  try {
    await tc.step('compose config with other host ports');
    const cfg = JSON.parse(compose(['config', '--format', 'json'], { WEB_PORT: '3499', WEB_PORT_COMPAT: '3498' }));
    const published = (cfg.services.web.ports as Array<{ published: string }>).map((p) => String(p.published)).sort();
    await tc.eq('WEB_PORT / WEB_PORT_COMPAT change the host ports', published, ['3498', '3499']);
    await tc.step(`temporary web: AI_MODE=gpu, other tag, INSTANCE_ID, own DB, host port ${SIDE_PORT_B}`);
    side = await startSideWeb('nfr10', SIDE_PORT_B, {
      AI_MODE: 'gpu', STUDENT_TAG: 'hw-15a-envtest', INSTANCE_ID: 'modal-ta-e2e', ACCOUNT_PASSWORD: 'Hw-test-pass', AI_BASE_URL: 'http://nginx:8080',
    });
    await page.request.post(`${side.url}/api/auth/login`, { data: { username: 'staff1', password: 'Hw-test-pass' } });
    await tc.goto(`${side.url}/submit`);
    const stamp = ((await page.getByTestId('build-stamp').textContent()) ?? '').trim();
    tc.note('stamp', stamp);
    await tc.truthy('stamp shows new tag, gpu mode and instance id', /^hw-15a-envtest · gpu · \S+ · \S+Z · modal-ta-e2e$/.test(stamp), stamp);
    await tc.eq('photo processed through env AI_BASE_URL', await uiSubmit(tc, [photo('p5_nh0_nm1_nv0_env.jpg')]), '');
    const s1 = await tc.api('staff1', side.url);
    const done = await waitAllFinal(s1, 1, 60_000);
    await tc.eq('status via env-configured upstream', done[0].status, 'WARN');
    const tz = docker(['exec', side.name, 'date', '+%Z']).trim();
    const utcDay = new Date().toISOString().slice(0, 10);
    await page.request.post(`${side.url}/api/auth/login`, { data: { username: 'reviewer1', password: 'Hw-test-pass' } });
    await tc.goto(`${side.url}/report`);
    const day = await page.getByTestId('report-date').inputValue();
    await evidencePage(tc, 'TC-NFR10-01 · env only', [
      ['host ports', published.join(', ')], ['stamp', stamp], ['container TZ', tz], ['UTC day', utcDay], ['report-date default', day], ['Bangkok day', bangkokToday()],
    ]);
    await tc.eq('container clock is UTC', tz, 'UTC');
    await tc.eq('report-date default = Bangkok day', day, bangkokToday());
  } finally {
    if (side) {
      stopContainer(side.name);
      dropDb(side.db);
    }
  }
});
