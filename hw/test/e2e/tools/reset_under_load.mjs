#!/usr/bin/env node
// DEF-01 regression: 40 consecutive POST /api/test/reset while the dispatcher workers are busy.
// Each round: submit 8 photos (dispatcher running, MOCK_DELAY_MS keeps workers mid-request), wait until at
// least one item is PROCESSING, optionally fire an override on a finished item at the same moment, then reset.
// Pass = 40/40 resets answer 200 on the first try (no harness retry), and after the last reset no stale
// worker write leaks into the empty tables.
// Usage: WEB_PORT=3431 node tools/reset_under_load.mjs [rounds] [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = `http://127.0.0.1:${process.env.WEB_PORT ?? '3431'}`;
const KEY = process.env.TEST_KEY ?? 'hw-test-key';
const ROUNDS = Number(process.argv[2] ?? 40);
const OUT = process.argv[3];
const photo = fs.readFileSync(path.join(here, '..', 'fixtures', 'real', 'p3_nh0_nm0_nv0.jpg'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(user) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Hw-test-pass' }) });
  if (r.status !== 200) throw new Error(`login ${user}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const testApi = (p, body = {}) => fetch(`${BASE}${p}`, { method: 'POST', headers: { 'X-Test-Key': KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function items(cookie) {
  const r = await fetch(`${BASE}/api/items`, { headers: { cookie } });
  const j = await r.json();
  return Array.isArray(j) ? j : (j.items ?? []);
}

const staff = await login('staff1');
const reviewer = await login('reviewer1');
const rounds = [];
let r0 = await testApi('/api/test/reset');
if (r0.status !== 200) throw new Error(`initial reset ${r0.status}`);
for (let i = 1; i <= ROUNDS; i += 1) {
  const fd = new FormData();
  for (let k = 1; k <= 8; k += 1) fd.append('files', new Blob([photo], { type: 'image/jpeg' }), `p3_nh0_nm0_nv0_r${i}_${k}.jpg`);
  const s = await fetch(`${BASE}/api/batches`, { method: 'POST', headers: { cookie: staff }, body: fd });
  let list = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 3000) {
    list = await items(staff);
    if (list.some((x) => x.status === 'PROCESSING') && (i % 2 === 1 || list.some((x) => x.status === 'OK'))) break;
    await sleep(25);
  }
  const processing = list.filter((x) => x.status === 'PROCESSING').length;
  const done = list.find((x) => x.status === 'OK');
  // even rounds: an override races the reset (items FOR UPDATE -> INSERT overrides vs TRUNCATE)
  const override = i % 2 === 0 && done
    ? fetch(`${BASE}/api/items/${done.id}/override`, { method: 'POST', headers: { cookie: reviewer, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'WARN', reason: 'reset race check' }) }).then((r) => r.status)
    : Promise.resolve(null);
  const tr = Date.now();
  const [reset, ov] = await Promise.all([testApi('/api/test/reset').then((r) => r.status), override]);
  rounds.push({ round: i, submit: s.status, processing_at_reset: processing, override: ov, reset, reset_ms: Date.now() - tr });
  process.stdout.write(`round ${i}: submit ${s.status} processing ${processing} override ${ov ?? '-'} reset ${reset}\n`);
}
await sleep(3000); // let in-flight requests of truncated items finish and try to write
const after = await items(staff);
const bad = rounds.filter((r) => r.reset !== 200).length;
const summary = {
  base: BASE, rounds: ROUNDS, reset_200: ROUNDS - bad, reset_non200: bad,
  rounds_with_processing: rounds.filter((r) => r.processing_at_reset > 0).length,
  rounds_with_override_race: rounds.filter((r) => r.override !== null).length,
  items_after_last_reset_plus_3s: after.length,
  pass: bad === 0 && after.length === 0,
  detail: rounds,
};
console.log(JSON.stringify({ ...summary, detail: undefined }, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(summary, null, 1));
process.exit(summary.pass ? 0 : 1);
