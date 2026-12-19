import fs from 'node:fs';
import { test, type TC } from '../lib/tc';
import { bangkokToday, items, sleep, submit, telemetry, waitAllFinal } from '../lib/api';
import { photo, type Upload } from '../lib/data';
import { sql } from '../lib/docker';
import { highlight, row, waitRowFinal } from '../lib/ui';

interface Mix { ok?: number; warn?: number; alert?: number; invalid?: number; error?: number }
const NAMES: Record<keyof Mix, string> = {
  ok: 'p3_nh0_nm0_nv0', warn: 'p5_nh0_nm1_nv0', alert: 'p5_nh1_nm0_nv0', invalid: 'p0_nh0_nm0_nv0', error: 'p3_nh0_nm0_nv0_poison',
};

/** Submit a unit's day of results (batches of <= 30, respecting the G6 cap) and wait until all are final. */
async function build(tc: TC, user: 'staff1' | 'staff2', mix: Mix, tag: string): Promise<void> {
  const c = await tc.api(user);
  const adm = await tc.api('admin1');
  const files: Upload[] = [];
  for (const [k, n] of Object.entries(mix) as Array<[keyof Mix, number]>) {
    for (let i = 1; i <= n; i += 1) files.push(photo(`${NAMES[k]}_${tag}${k}${String(i).padStart(3, '0')}.jpg`));
  }
  const before = (await items(c)).length;
  for (let i = 0; i < files.length; i += 30) {
    while ((await telemetry(adm)).pending_normal > 170) await sleep(300);
    await tc.step(`${user}: submit ${Math.min(30, files.length - i)} photos (${JSON.stringify(mix)})`);
    const r = await submit(c, files.slice(i, i + 30));
    if (r.status() !== 201) throw new Error(`submit HTTP ${r.status()}`);
  }
  await tc.step(`wait until ${files.length} items of ${user} are final`);
  await waitAllFinal(c, before + files.length, 180_000);
}

async function reportRow(tc: TC, unit: string): Promise<Record<string, string | null>> {
  const { page } = tc;
  if (!page.url().endsWith('/report')) await tc.goto('/report');
  else {
    await page.reload();
    await tc.hud.sync();
  }
  const r = page.locator(`[data-testid="report-row"][data-unit="${unit}"]`);
  await r.waitFor({ timeout: 15_000 });
  await highlight(r);
  await page.waitForTimeout(700);
  const out: Record<string, string | null> = {};
  for (const a of ['data-total', 'data-ok-rate', 'data-alert', 'data-n-ok', 'data-n-warn', 'data-n-alert', 'data-n-invalid', 'data-n-error']) out[a] = await r.getAttribute(a);
  return out;
}

async function overrideOneWarn(tc: TC): Promise<void> {
  const rev = await tc.api('reviewer1');
  const warn = (await items(rev)).find((i) => i.status === 'WARN')!;
  await tc.goto('/results');
  await waitRowFinal(tc, warn.item);
  await tc.step(`override ${warn.item} WARN -> OK ("เงาบังหมวก")`);
  const r = row(tc.page, warn.item);
  await r.getByTestId('override-open').click();
  await tc.page.getByTestId('override-status').selectOption('OK');
  await tc.page.getByTestId('override-reason').fill('เงาบังหมวก');
  await tc.page.getByTestId('override-submit').click();
  await tc.page.getByTestId('override-reason').waitFor({ state: 'detached' });
  await tc.page.waitForTimeout(1200);
}

test('TC-G9-01 U1 7 OK 2 WARN 1 ALERT 2 INVALID 1 ERROR -> total 13, 70.0, red', async ({ tc }) => {
  await tc.reset();
  await build(tc, 'staff1', { ok: 7, warn: 2, alert: 1, invalid: 2, error: 1 }, 'g91');
  await tc.loginAs('reviewer1', '/report');
  await tc.eq('report-date defaults to Bangkok today', await tc.page.getByTestId('report-date').inputValue(), bangkokToday());
  const r = await reportRow(tc, 'U1');
  tc.note('row', r);
  await tc.eq('U1 total/ok-rate/alert', [r['data-total'], r['data-ok-rate'], r['data-alert']], ['13', '70.0', 'red']);
  await tc.eq('U1 counts ok/warn/alert/invalid/error', [r['data-n-ok'], r['data-n-warn'], r['data-n-alert'], r['data-n-invalid'], r['data-n-error']], ['7', '2', '1', '2', '1']);
});

test('TC-G9-02 override WARN -> OK changes 70.0 to 80.0, total stays 13', async ({ tc }) => {
  await tc.reset();
  await build(tc, 'staff1', { ok: 7, warn: 2, alert: 1, invalid: 2, error: 1 }, 'g92');
  await tc.loginAs('reviewer1', '/report');
  const before = await reportRow(tc, 'U1');
  await tc.eq('before: 70.0', before['data-ok-rate'], '70.0');
  await overrideOneWarn(tc);
  const after = await reportRow(tc, 'U1');
  tc.note('after', after);
  await tc.eq('after: total/ok-rate/alert', [after['data-total'], after['data-ok-rate'], after['data-alert']], ['13', '80.0', 'red']);
  await tc.eq('after: n-ok / n-warn (final status used)', [after['data-n-ok'], after['data-n-warn']], ['8', '1']);
});

test('TC-G9-03 U2 D=0 -> NA none; D=1 (1 OK) -> 100.0; D=2 (1 OK 1 WARN) -> 50.0', async ({ tc }) => {
  await tc.reset();
  await build(tc, 'staff2', { invalid: 1, error: 1 }, 'g93a');
  await tc.loginAs('reviewer1', '/report');
  const r0 = await reportRow(tc, 'U2');
  await tc.eq('INVALID + ERROR only: total/rate/alert', [r0['data-total'], r0['data-ok-rate'], r0['data-alert']], ['2', 'NA', 'none']);
  await build(tc, 'staff2', { ok: 1 }, 'g93b');
  const r1 = await reportRow(tc, 'U2');
  await tc.eq('D=1, 1 OK: rate/alert', [r1['data-ok-rate'], r1['data-alert']], ['100.0', 'none']);
  await build(tc, 'staff2', { warn: 1 }, 'g93c');
  const r2 = await reportRow(tc, 'U2');
  await tc.eq('D=2, 1 OK + 1 WARN: total/rate/alert', [r2['data-total'], r2['data-ok-rate'], r2['data-alert']], ['4', '50.0', 'red']);
});

test('TC-G9-04 half-up rounding: 1/16 -> 6.3, 62/69 -> 89.9', async ({ tc }) => {
  test.setTimeout(300_000);
  await tc.reset();
  await build(tc, 'staff1', { ok: 1, warn: 15 }, 'g94a');
  await tc.loginAs('reviewer1', '/report');
  const a = await reportRow(tc, 'U1');
  await tc.eq('1 OK / 16: rate/alert', [a['data-total'], a['data-ok-rate'], a['data-alert']], ['16', '6.3', 'red']);
  await tc.reset();
  await build(tc, 'staff1', { ok: 62, warn: 7 }, 'g94b');
  const b = await reportRow(tc, 'U1');
  await tc.eq('62 OK / 69: rate/alert', [b['data-total'], b['data-ok-rate'], b['data-alert']], ['69', '89.9', 'red']);
});

test('TC-G9-05 188/209 -> 90.0 none; report day = Bangkok date of receipt', async ({ tc }) => {
  test.setTimeout(300_000);
  const { page } = tc;
  await tc.reset();
  await build(tc, 'staff1', { ok: 188, warn: 21 }, 'g95');
  await tc.loginAs('reviewer1', '/report');
  const r = await reportRow(tc, 'U1');
  await tc.eq('188 OK / 209: total/rate/alert', [r['data-total'], r['data-ok-rate'], r['data-alert']], ['209', '90.0', 'none']);
  const stored = sql("SELECT DISTINCT submit_date::text, (received_at AT TIME ZONE 'Asia/Bangkok')::date::text FROM items");
  await tc.eq('stored submit_date = Bangkok date of received_at', stored, [[bangkokToday(), bangkokToday()]]);
  const edge = sql("SELECT (timestamptz '2026-12-19 16:59:59+00' AT TIME ZONE 'Asia/Bangkok')::date::text, (timestamptz '2026-12-19 17:00:00+00' AT TIME ZONE 'Asia/Bangkok')::date::text")[0];
  await tc.eq("23:59:59 / 00:00:00 Bangkok -> day (same expression as the insert)", edge, ['2026-12-19', '2026-12-20']);
  await tc.step('pick tomorrow in report-date: U1 row shows nothing for that day');
  const d = new Date(Date.now() + 7 * 3600_000 + 24 * 3600_000).toISOString().slice(0, 10);
  await page.getByTestId('report-date').fill(d);
  const u1 = page.locator('[data-testid="report-row"][data-unit="U1"]');
  await test.expect(u1).toHaveAttribute('data-total', '0', { timeout: 10_000 });
  await highlight(u1);
  await page.waitForTimeout(800);
  await tc.eq(`U1 on ${d}: total/rate/alert (one row per unit, empty day)`, [await u1.getAttribute('data-total'), await u1.getAttribute('data-ok-rate'), await u1.getAttribute('data-alert')], ['0', 'NA', 'none']);
});

test('TC-G10-01 red boundary on rounded rate: 89.9 red, 90.0 none, 90.1 none', async ({ tc }) => {
  test.setTimeout(300_000);
  await tc.loginAs('reviewer1');
  for (const [ok, warn, rate, color] of [[62, 7, '89.9', 'red'], [9, 1, '90.0', 'none'], [64, 7, '90.1', 'none']] as const) {
    await tc.reset();
    await build(tc, 'staff1', { ok, warn }, `g10_${ok}_`);
    const r = await reportRow(tc, 'U1');
    await tc.eq(`${ok}/${ok + warn}: rate/alert`, [r['data-ok-rate'], r['data-alert']], [rate, color]);
  }
});

test('TC-G11-01 CSV export: header, U1 row equals report-row, follows override', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await build(tc, 'staff1', { ok: 7, warn: 2, alert: 1, invalid: 2, error: 1 }, 'g11');
  await tc.loginAs('reviewer1', '/report');
  const today = bangkokToday();
  const download = async (): Promise<string[]> => {
    await tc.step('click report-export-csv');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()]);
    const text = fs.readFileSync((await dl.path())!, 'utf8');
    return text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  };
  const dom = await reportRow(tc, 'U1');
  const csv1 = await download();
  tc.note('csv_before', csv1);
  await tc.eq('CSV header', csv1[0], 'date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  const u1 = csv1.find((l) => l.split(',')[1] === 'U1');
  await tc.eq('CSV U1 row', u1, `${today},U1,13,7,2,1,2,1,70.0`);
  await tc.eq('CSV U1 = report-row attributes', u1?.split(',').slice(2), [dom['data-total'], dom['data-n-ok'], dom['data-n-warn'], dom['data-n-alert'], dom['data-n-invalid'], dom['data-n-error'], dom['data-ok-rate']]);
  await overrideOneWarn(tc);
  await reportRow(tc, 'U1');
  const csv2 = await download();
  tc.note('csv_after', csv2);
  await tc.eq('CSV U1 row after override', csv2.find((l) => l.split(',')[1] === 'U1'), `${today},U1,13,8,1,1,2,1,80.0`);
});
