import { test, type TC } from '../lib/tc';
import { items, sleep, submit, telemetry, waitAllFinal, type Item } from '../lib/api';
import { photo, series } from '../lib/data';
import { ACCESS_LOG, accessLog, logSize, logTail, sql } from '../lib/docker';
import { SIDE_PORT_A } from '../lib/env';
import { killFakeServer, startFakeUpstream, startSideWeb, stopContainer, dropDb } from '../lib/sidecar';
import { attrs, evidencePage, highlight, row, uiSubmit, waitRowFinal } from '../lib/ui';

const P3 = 'p3_nh0_nm0_nv0';
const bySeq = (list: Item[]) => [...list].filter((i) => i.seq !== null).sort((a, b) => Number(a.seq) - Number(b.seq));
const tag = (i: Item) => i.item.replace(`${P3}_`, '').replace('.jpg', '');

test('TC-G4-01 urgent streak <= 4 while normal waits (10 normal, 5 + 5 urgent)', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.pause(true);
  const s1 = await tc.api('staff1');
  const s2 = await tc.api('staff2');
  await tc.step('paused: staff1 normal n01..n10, staff2 urgent u01..u05, staff1 urgent u06..u10');
  await tc.eq('normal 10 accepted', (await submit(s1, series(P3, 'n', 10))).status(), 201);
  await tc.eq('urgent 5 (staff2) accepted', (await submit(s2, series(P3, 'u', 5), true)).status(), 201);
  await tc.eq('urgent 5 (staff1) accepted', (await submit(s1, series(P3, 'u', 5, 6), true)).status(), 201);
  await tc.loginAs('reviewer1', '/results');
  await page.waitForTimeout(800);
  await tc.eq('all 20 waiting with empty data-seq', await page.locator('[data-testid="result-row"][data-seq=""]').count(), 20);
  await tc.pause(false);
  const rev = await tc.api('reviewer1');
  await waitAllFinal(rev, 20);
  await page.waitForTimeout(1500);
  const order = bySeq(await items(rev)).map(tag);
  tc.note('seq_order', order);
  const expected = ['u01', 'u02', 'u03', 'u04', 'n01', 'u05', 'u06', 'u07', 'u08', 'n02', 'u09', 'u10', 'n03', 'n04', 'n05', 'n06', 'n07', 'n08', 'n09', 'n10'];
  await evidencePage(tc, 'TC-G4-01 · data-seq order after resume', [
    ['actual (seq 1..20)', order.join(' ')],
    ['expected', expected.join(' ')],
  ]);
  await tc.eq('seq values are 1..20', bySeq(await items(rev)).map((i) => Number(i.seq)), Array.from({ length: 20 }, (_, i) => i + 1));
  let streak = 0;
  let maxStreak = 0;
  const normalsLeft = (k: number) => order.slice(k).some((t) => t.startsWith('n'));
  order.forEach((t, k) => {
    streak = t.startsWith('u') && normalsLeft(k) ? streak + 1 : 0;
    maxStreak = Math.max(maxStreak, streak);
  });
  await tc.truthy('max urgent streak while normal waits <= 4', maxStreak <= 4, maxStreak);
  const n03 = order.indexOf('n03') + 1;
  const lastUrgent = Math.max(...order.map((t, k) => (t.startsWith('u') ? k + 1 : 0)));
  await tc.truthy('every urgent seq < seq(n03)', lastUrgent < n03, `last urgent ${lastUrgent}, n03 ${n03}`);
  await tc.eq('exact order', order, expected);
  await tc.goto('/results');
  await highlight(row(page, `${P3}_n03.jpg`));
  await page.waitForTimeout(800);
});

test('TC-G4-02 only urgent waiting: urgent runs back to back, FIFO', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.pause(true);
  const s1 = await tc.api('staff1');
  const s2 = await tc.api('staff2');
  await tc.step('paused: urgent u01..u05 (staff1) then u06..u10 (staff2), no normal');
  await submit(s1, series(P3, 'u', 5), true);
  await submit(s2, series(P3, 'u', 5, 6), true);
  await tc.loginAs('reviewer1', '/results');
  await tc.pause(false);
  const rev = await tc.api('reviewer1');
  await waitAllFinal(rev, 10);
  await page.waitForTimeout(1200);
  const list = bySeq(await items(rev));
  const order = list.map(tag);
  tc.note('seq_order', order);
  await evidencePage(tc, 'TC-G4-02 · data-seq order (urgent only)', [['actual', order.join(' ')], ['expected', 'u01 … u10']]);
  await tc.eq('seq 1..10', list.map((i) => Number(i.seq)), Array.from({ length: 10 }, (_, i) => i + 1));
  await tc.eq('all urgent', list.every((i) => i.urgent), true);
  await tc.eq('FIFO order', order, Array.from({ length: 10 }, (_, i) => `u${String(i + 1).padStart(2, '0')}`));
});

test('TC-G5-01 ok / fail2 / poison: attempts 1 / 3 / 3, no 4th request', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  const from = logSize(ACCESS_LOG);
  await tc.loginAs('staff1', '/submit');
  const files = [photo(`${P3}_ok.jpg`), photo('p5_nh1_nm0_nv0_fail2.jpg'), photo(`${P3}_poison.jpg`)];
  await tc.eq('batch accepted', await uiSubmit(tc, files), '');
  const expect: Array<[string, string, string]> = [[`${P3}_ok.jpg`, 'OK', '1'], ['p5_nh1_nm0_nv0_fail2.jpg', 'ALERT', '3'], [`${P3}_poison.jpg`, 'ERROR', '3']];
  for (const [name, status, att] of expect) {
    await waitRowFinal(tc, name, 90_000);
    const a = await attrs(row(page, name), ['data-status', 'data-attempts']);
    await tc.eq(`${name.replace('.jpg', '')} status/attempts`, [a['data-status'], a['data-attempts']], [status, att]);
    await page.waitForTimeout(500);
  }
  await sleep(1500);
  const poisonAttempts = sql(`SELECT a.attempt_no, a.http_status, a.request_id FROM attempts a JOIN items i ON i.id = a.item_id WHERE i.filename = '${P3}_poison.jpg' ORDER BY a.attempt_no`);
  tc.note('poison_attempts', poisonAttempts);
  await tc.eq('poison attempt numbers (no 4th)', poisonAttempts.map((r) => Number(r[0])), [1, 2, 3]);
  await tc.eq('poison HTTP statuses', poisonAttempts.map((r) => r[1]), ['500', '500', '500']);
  const lines = logTail(ACCESS_LOG, from).split('\n').filter(Boolean);
  const ids = poisonAttempts.map((r) => r[2]);
  const hits = ids.map((id) => lines.filter((l) => l.startsWith(`${id}|`)).length);
  await tc.eq('each poison request_id in nginx_access.log once (3 lines)', hits, [1, 1, 1]);
  const fail2 = sql(`SELECT a.http_status FROM attempts a JOIN items i ON i.id = a.item_id WHERE i.filename = 'p5_nh1_nm0_nv0_fail2.jpg' ORDER BY a.attempt_no`).map((r) => r[0]);
  await tc.eq('fail2 HTTP statuses', fail2, ['500', '500', '200']);
});

test('TC-G5-02 resubmitted poison is a new item with its own attempts', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  const name = `${P3}_poison.jpg`;
  await uiSubmit(tc, [photo(name)]);
  await waitRowFinal(tc, name, 90_000);
  const s1 = await tc.api('staff1');
  const first = (await items(s1))[0];
  await tc.eq('first poison ERROR / 3', [first.status, first.attempts], ['ERROR', 3]);
  await tc.goto('/submit');
  await uiSubmit(tc, [photo(name)]);
  await tc.goto('/results');
  await tc.step('wait for the second poison item');
  await waitAllFinal(s1, 2, 90_000);
  await page.waitForTimeout(1500);
  const list = await items(s1);
  const second = list.find((i) => i.id !== first.id)!;
  await tc.truthy('new item id', Boolean(second) && second.id !== first.id, list.map((i) => i.id));
  await tc.eq('second poison ERROR / 3', [second.status, second.attempts], ['ERROR', 3]);
  const old = list.find((i) => i.id === first.id)!;
  await tc.eq('first poison unchanged', [old.status, old.attempts], ['ERROR', 3]);
  const per = sql('SELECT item_id, count(*) FROM attempts GROUP BY item_id ORDER BY item_id').map((r) => Number(r[1]));
  await tc.eq('attempt rows per item', per, [3, 3]);
  await tc.eq('two rows on /results', await row(page, name).count(), 2);
});

test('TC-G5-03 upstream timeout, bad answer, refused connection count as failures', async ({ tc }) => {
  test.setTimeout(300_000);
  const { page } = tc;
  const fake = 'g503-fake';
  let side: Awaited<ReturnType<typeof startSideWeb>> | null = null;
  try {
    await tc.step('start fake upstream + temporary web (own DB, AI_TIMEOUT_MS=1500) on the compose network');
    startFakeUpstream(fake);
    side = await startSideWeb('g503', SIDE_PORT_A, { AI_BASE_URL: `http://${fake}:9000`, AI_TIMEOUT_MS: '1500' });
    await evidencePage(tc, 'TC-G5-03 · temporary stack', [
      ['fake upstream', `${fake}:9000 (python, from app-mock-ai image)`],
      ['temporary web', `${side.name} on ${side.url}, DATABASE ${side.db}`],
      ['timeout', 'AI_TIMEOUT_MS=1500; fake answers "slow" after 3 s (scaled-down >60 s case)'],
      ['bad answers', '"missing": answer without NV · "range": P = 1000'],
      ['retry', '"fail1": HTTP 500 on attempt 1, 200 on attempt 2'],
    ]);
    const s1 = await tc.api('staff1', side.url);
    const names = [`${P3}_slow.jpg`, `${P3}_missing.jpg`, `${P3}_range.jpg`, `${P3}_fail1.jpg`];
    await tc.eq('batch accepted on temporary web', (await submit(s1, names.map((n) => photo(n)))).status(), 201);
    await page.request.post(`${side.url}/api/auth/login`, { data: { username: 'staff1', password: 'Hw-test-pass' } });
    await tc.goto(`${side.url}/results`);
    await tc.step('wait for the 4 items on the temporary web');
    const list = await waitAllFinal(s1, 4, 120_000);
    await page.waitForTimeout(1500);
    const get = (n: string) => list.find((i) => i.item === n)!;
    await tc.eq('timeout (3 s > 1.5 s) -> ERROR, attempts 3', [get(names[0]).status, get(names[0]).attempts], ['ERROR', 3]);
    await tc.eq('HTTP 200 answer missing NV -> ERROR, attempts 3', [get(names[1]).status, get(names[1]).attempts], ['ERROR', 3]);
    await tc.eq('HTTP 200 answer P=1000 -> ERROR, attempts 3', [get(names[2]).status, get(names[2]).attempts], ['ERROR', 3]);
    await tc.eq('500 then 200 -> OK, attempts 2', [get(names[3]).status, get(names[3]).attempts], ['OK', 2]);
    tc.note('errors', list.map((i) => [i.item, i.status, i.attempts, i.last_error]));
    await tc.step('kill the fake HTTP server (host resolves, port closed) and submit again');
    killFakeServer(fake);
    await submit(s1, [photo(`${P3}_refused.jpg`)]);
    const after = await waitAllFinal(s1, 5, 60_000);
    await page.waitForTimeout(1500);
    const refused = after.find((i) => i.item === `${P3}_refused.jpg`)!;
    tc.note('refused', refused);
    await tc.eq('connection refused -> ERROR, attempts 3', [refused.status, refused.attempts], ['ERROR', 3]);
    const att = sql(`SELECT count(*) FROM attempts a JOIN items i ON i.id = a.item_id WHERE i.filename = '${P3}_refused.jpg'`, side.db)[0][0];
    await tc.eq('refused attempt rows (no 4th)', Number(att), 3);
  } finally {
    stopContainer(fake);
    if (side) {
      stopContainer(side.name);
      dropDb(side.db);
    }
  }
});

/** Build exactly `n` pending normal items while paused: batches of 30, alternating staff1 / staff2. */
async function fillPending(tc: TC, n: number): Promise<void> {
  const s1 = await tc.api('staff1');
  const s2 = await tc.api('staff2');
  let made = 0;
  let b = 0;
  while (made < n) {
    const k = Math.min(30, n - made);
    const files = Array.from({ length: k }, (_, i) => photo(`${P3}_q${String(b).padStart(2, '0')}${String(i + 1).padStart(2, '0')}.jpg`));
    await tc.step(`paused: batch ${b + 1} (${k} normal) by ${b % 2 ? 'staff2' : 'staff1'} -> pending ${made + k}`);
    const r = await submit(b % 2 ? s2 : s1, files);
    if (r.status() !== 201) throw new Error(`fill batch ${b} HTTP ${r.status()}`);
    made += k;
    b += 1;
  }
}

async function pendingOnTelemetry(tc: TC): Promise<number> {
  await tc.loginAs('admin1', '/telemetry');
  const el = tc.page.getByTestId('telemetry-pending');
  await el.waitFor();
  await tc.page.waitForTimeout(1200);
  await highlight(el);
  return Number(((await el.textContent()) ?? '').trim());
}

test('TC-G6-01 pending 199 + 1 = 200 is accepted', async ({ tc }) => {
  await tc.reset();
  await tc.pause(true);
  await fillPending(tc, 199);
  await tc.eq('telemetry-pending = 199', await pendingOnTelemetry(tc), 199);
  await tc.loginAs('staff1', '/submit');
  await tc.eq('n=1 at P=199 accepted (P+n=200)', await uiSubmit(tc, [photo(`${P3}_g6one.jpg`)]), '');
  await tc.eq('telemetry-pending = 200', await pendingOnTelemetry(tc), 200);
  await tc.eq('API pending_normal', (await telemetry(await tc.api('admin1'))).pending_normal, 200);
});

test('TC-G6-02 P=200: n=1,8,9,17 -> 429 with Retry-After 60,60,120,180', async ({ tc }) => {
  await tc.reset();
  await tc.pause(true);
  await fillPending(tc, 200);
  await tc.loginAs('staff1', '/submit');
  const err = await uiSubmit(tc, [photo(`${P3}_g6x.jpg`)]);
  await tc.truthy('UI n=1 -> submit-error', err.length > 0, err);
  const s1 = await tc.api('staff1');
  const results: string[] = [];
  for (const [n, ra] of [[1, '60'], [8, '60'], [9, '120'], [17, '180']] as const) {
    const r = await submit(s1, series(P3, `g6n${n}_`, n));
    results.push(`n=${n}: HTTP ${r.status()} Retry-After ${r.headers()['retry-after']}`);
    await tc.eq(`n=${n} (P+n=${200 + n}) -> 429 / Retry-After ${ra}`, [r.status(), r.headers()['retry-after']], [429, ra]);
  }
  tc.note('responses', results);
  await tc.eq('rows still 200', Number(sql('SELECT count(*) FROM items')[0][0]), 200);
  await evidencePage(tc, 'TC-G6-02 · POST /api/batches at P = 200', results.map((r) => [r.split(':')[0], r.split(': ')[1]] as [string, string]));
});

test('TC-G6-03 P=200: urgent batch of 5 is still accepted', async ({ tc }) => {
  await tc.reset();
  await tc.pause(true);
  await fillPending(tc, 200);
  await tc.loginAs('staff1', '/submit');
  await tc.eq('urgent 5 at P=200 accepted', await uiSubmit(tc, series(P3, 'g6u', 5), true), '');
  await tc.eq('telemetry-pending stays 200', await pendingOnTelemetry(tc), 200);
  await tc.eq('urgent rows stored', Number(sql('SELECT count(*) FROM items WHERE urgent')[0][0]), 5);
});

test('TC-FR04-01 dispatcher: pause/resume, one request per attempt, seq on first pick, proxy headers stored', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.step('let requests still in flight from earlier cases finish before the log window opens');
  await sleep(2000);
  const from = logSize(ACCESS_LOG);
  await tc.pause(true);
  await tc.loginAs('staff1', '/submit');
  await uiSubmit(tc, series(P3, 'f4n', 3));
  await uiSubmit(tc, series(P3, 'f4u', 2), true);
  await tc.goto('/results');
  await page.waitForTimeout(2500);
  const s1 = await tc.api('staff1');
  const held = await items(s1);
  await tc.eq('paused: all QUEUED, no seq, 0 attempts', held.map((i) => [i.status, i.seq, i.attempts]), Array(5).fill(['QUEUED', null, 0]));
  await tc.pause(false);
  const done = await waitAllFinal(s1, 5);
  await page.waitForTimeout(1200);
  await tc.eq('seq = 1..5 unique', done.map((i) => Number(i.seq)).sort(), [1, 2, 3, 4, 5]);
  await tc.eq('urgent picked first (seq 1,2)', bySeq(done).slice(0, 2).every((i) => i.urgent), true);
  const att = sql('SELECT i.filename, a.attempt_no, a.request_id, a.x_upstream FROM attempts a JOIN items i ON i.id = a.item_id ORDER BY i.id');
  await tc.eq('one attempt row per item', att.length, 5);
  const log = accessLog();
  const fromLines = logTail(ACCESS_LOG, from).split('\n').filter(Boolean).length;
  const matches = done.map((i) => {
    const line = log.find((l) => l.request_id === i.request_id);
    return Boolean(line) && line!.upstream_addr === i.upstream;
  });
  tc.note('items', done.map((i) => [i.item, i.seq, i.upstream, i.request_id]));
  await tc.eq('row request_id + upstream found in nginx_access.log', matches, Array(5).fill(true));
  await tc.eq('new access-log lines = requests sent', fromLines, 5);
  await highlight(row(page, `${P3}_f4u01.jpg`));
  await page.waitForTimeout(600);
});
