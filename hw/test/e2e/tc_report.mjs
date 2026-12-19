#!/usr/bin/env node
// Runs TC-01..TC-39 (TC-40 only with BUG_WEB=1 against a web started with BUG_MODE=1) of test/TEST-PLAN.md through the web UI (AI_MODE=mock) and records one GIF per case.
// Each case: reset DB -> new browser context with video -> UI flow + asserts -> GIF (10 fps, 960 px, <= 20 s).
// Env: PLAYWRIGHT_PATH BASE_URL [TEST_KEY] [GIF_DIR] [OUT_JSON] [ONLY=TC-03,TC-25] [BUG_WEB=1]
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
import assert from "assert";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || "http://127.0.0.1:3431";
const TEST_KEY = process.env.TEST_KEY || "hw-test-key";
const GIF_DIR = process.env.GIF_DIR || path.resolve(SCRIPT_DIR, "../../evidence/gif");
const OUT_JSON = process.env.OUT_JSON || path.resolve(SCRIPT_DIR, "../evidence/tc_results.json");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const PASS = "Hw-test-pass";
const MiB = 1024 * 1024;

// Real site photos from the problem's dataset (see e2e/fixtures/README.md). Mock AI takes the counts from the
// file name and draws the photo's labelled boxes, so each name gets a photo with exactly P labelled people (P = 0–4, 15–17).
const FIX_DIR = path.join(SCRIPT_DIR, "fixtures");
const FIX = JSON.parse(fs.readFileSync(path.join(FIX_DIR, "index.json"), "utf8"));
const load = (n, ext) => fs.readFileSync(path.join(FIX_DIR, `${n}.${ext}`));
const PREFER = { "p3_nh0_nm2_nv0.png": "site4" }; // TC-07: clearer workers than the label-exact photo
const pick = (name) => {
  if (PREFER[name]) return PREFER[name];
  const m = name.match(/p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)/i) || [0, 3, 0, 0, 0];
  const [P, NH, NM, NV] = m.slice(1).map(Number);
  // exact person count first, so every person in the photo gets a box
  const same = FIX.filter((f) => f.person === P);
  const fits = same.length ? same : FIX.filter((f) => f.person >= P);
  const exact = fits.filter((f) => f.no_hardhat >= NH && f.no_mask >= NM && f.no_vest >= NV);
  const list = exact.length ? exact : fits.length ? fits : FIX;
  return list[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % list.length].name;
};
const PNG = load(pick("p3_nh0_nm0_nv0.png"), "png");
// PNG padded after IEND to an exact byte size (G2 boundary); the mock still recognises the photo
const pngOfSize = (n) => Buffer.concat([PNG, Buffer.alloc(n - PNG.length)]);
const file = (name, buffer) => ({ name, mimeType: name.endsWith(".jpg") ? "image/jpeg" : "image/png",
  buffer: buffer || load(pick(name), name.endsWith(".jpg") ? "jpg" : "png") });
const many = (n, tag) => Array.from({ length: n }, (_, i) => file(`p3_nh0_nm0_nv0_${tag}${i}.png`));

async function api(p, { method = "GET", cookie, json, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (json) h["Content-Type"] = "application/json";
  return fetch(`${BASE}${p}`, { method, headers: h, body: json ? JSON.stringify(json) : undefined });
}
async function resetDb() { assert.strictEqual((await api("/api/test/reset", { method: "POST", headers: { "X-Test-Key": TEST_KEY } })).status, 200); }
async function setDispatcher(paused) {
  assert.strictEqual((await api("/api/test/dispatcher", { method: "POST", json: { paused }, headers: { "X-Test-Key": TEST_KEY } })).status, 200);
}
async function cookieOf(user) {
  const r = await api("/api/auth/login", { method: "POST", json: { username: user, password: PASS } });
  return r.headers.get("set-cookie")?.split(";")[0] || "";
}

async function login(page, user) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.getByTestId("login-username").fill(user);
  await page.getByTestId("login-password").fill(PASS);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 10000 });
  await page.waitForLoadState("networkidle");
}
async function logout(page) {
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await page.waitForURL(/\/login/, { timeout: 10000 });
}
// Submit through the UI; returns the HTTP status of POST /api/batches, or "client-blocked" if the page never sent it.
async function submit(page, files, urgent = false) {
  await page.goto(`${BASE}/submit`, { waitUntil: "networkidle" });
  await page.getByTestId("submit-files").setInputFiles(files);
  if (urgent) await page.getByTestId("submit-urgent").check();
  await page.waitForTimeout(400);
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/batches") && r.request().method() === "POST", { timeout: 15000 }).catch(() => null);
  await page.getByTestId("submit-send").click();
  const r = await resp;
  if (!r) return "client-blocked";
  if (r.status() === 201) await page.waitForURL(/\/results/, { timeout: 10000 });
  else await page.getByTestId("submit-error").waitFor({ state: "visible", timeout: 5000 });
  await page.waitForTimeout(600);
  return r.status();
}
const DONE = ["OK", "WARN", "ALERT", "INVALID", "ERROR", "FAILED"];
async function rowsDone(page, n) {
  for (let i = 0; i < 80; i++) {
    const rows = page.locator('[data-testid="result-row"]:visible');
    const st = await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    if (st.length >= n && st.every((s) => DONE.includes(s))) return rows;
    await page.waitForTimeout(400);
  }
  throw new Error(`timed out waiting for ${n} finished rows`);
}
async function statusOf(page, name) {
  const rows = await rowsDone(page, 1);
  const row = rows.filter({ hasText: name }).first();
  await row.scrollIntoViewIfNeeded();
  return row.getAttribute("data-status");
}

function toGif(vid, out) {
  const len = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", vid]).toString().trim());
  const speed = Math.max(1, len / 19.5);
  const vf = (colors) => `setpts=PTS/${speed},fps=10,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${colors}:stats_mode=diff[p];[s1][p]paletteuse=dither=none:diff_mode=rectangle`;
  for (const colors of [128, 64, 32]) {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", vid, "-vf", vf(colors), "-t", "20", out]);
    if (fs.statSync(out).size <= 3 * MiB) break;
  }
  return { gif_s: Math.min(20, len / speed), speed, mb: +(fs.statSync(out).size / MiB).toFixed(2) };
}

// ---- cases: [id, slug, rule, expected, fn(page) -> actual] ----
const status1 = (name, buf) => async (page) => {
  await login(page, "staff1");
  assert.strictEqual(await submit(page, [file(name, buf)]), 201);
  return page.waitForTimeout(300).then(() => statusOf(page, name));
};
const CASES = [
  ["TC-01", "v1-login-submit-ok", "V1", "OK", status1("p3_nh0_nm0_nv0.jpg")],
  ["TC-02", "r1-nh0", "R1", "OK", status1("p3_nh0_nm0_nv0.png")],
  ["TC-03", "r1-nh1", "R1", "ALERT", status1("p3_nh1_nm0_nv0.png")],
  ["TC-04", "r1-nh2", "R1", "ALERT", status1("p3_nh2_nm0_nv0.png")],
  ["TC-05", "r2-nm0", "R2", "OK", status1("p3_nh0_nm0_nv0.png")],
  ["TC-06", "r2-nm1", "R2", "WARN", status1("p3_nh0_nm1_nv0.png")],
  ["TC-07", "r2-nm2", "R2", "ALERT", status1("p3_nh0_nm2_nv0.png")],
  ["TC-08", "r2-nm3", "R2", "ALERT", status1("p3_nh0_nm3_nv0.png")],
  ["TC-09", "r3-nv1-p4", "R3", "WARN", status1("p4_nh0_nm0_nv1.png")],
  ["TC-10", "r3-nv2-p4", "R3", "WARN", status1("p4_nh0_nm0_nv2.png")],
  ["TC-11", "r3-nv3-p4", "R3", "ALERT", status1("p4_nh0_nm0_nv3.png")],
  ["TC-12", "r4-p0", "R4", "INVALID", status1("p0_nh0_nm0_nv0.png")],
  ["TC-13", "r4-p1", "R4", "OK", status1("p1_nh0_nm0_nv0.png")],
  ["TC-14", "r4-p15", "R4", "OK", status1("p15_nh0_nm0_nv0.png")],
  ["TC-15", "r4-p16", "R4", "INVALID", status1("p16_nh0_nm0_nv0.png")],
  ["TC-16", "r4-p17", "R4", "INVALID", status1("p17_nh0_nm0_nv0.png")],
  ["TC-17", "g7-invalid-over-alert", "G7", "INVALID", status1("p16_nh1_nm0_nv0.png")],
  ["TC-18", "g7-alert-over-warn", "G7", "ALERT", status1("p3_nh1_nm1_nv0.png")],
  ["TC-19", "g1-batch-0", "G1", "400", async (page) => {
    await login(page, "staff1");
    await page.goto(`${BASE}/submit`, { waitUntil: "networkidle" });
    assert.ok(await page.getByTestId("submit-send").isDisabled(), "send button must be disabled with 0 files");
    await page.getByTestId("submit-send").hover({ force: true });
    await page.waitForTimeout(1200);
    const fd = new FormData(); fd.append("urgent", "false");
    const r = await fetch(`${BASE}/api/batches`, { method: "POST", headers: { Cookie: await cookieOf("staff1") }, body: fd });
    return String(r.status);
  }],
  ["TC-20", "g1-batch-30", "G1", "201", async (page) => {
    await login(page, "staff1");
    const s = await submit(page, many(30, "b"));
    if (s === 201) await rowsDone(page, 30);
    return String(s);
  }],
  ["TC-21", "g1-batch-31", "G1", "400", async (page) => { await login(page, "staff1"); return String(await submit(page, many(31, "b"))); }],
  ["TC-22", "g2-file-over-5mb", "G2", "400", async (page) => {
    await login(page, "staff1");
    const over = String(await submit(page, [file("p3_nh0_nm0_nv0_big.png", pngOfSize(5 * MiB + 1))]));
    const exact = await submit(page, [file("p3_nh0_nm0_nv0_5mib.png", pngOfSize(5 * MiB))]);
    assert.strictEqual(exact, 201, "exactly 5 MiB must be accepted");
    return over;
  }],
  ["TC-23", "g3-urgent-5", "G3", "201", async (page) => { await login(page, "staff1"); return String(await submit(page, many(5, "u"), true)); }],
  ["TC-24", "g3-urgent-6", "G3", "400", async (page) => { await login(page, "staff1"); return String(await submit(page, many(6, "u"), true)); }],
  ["TC-25", "g4-urgent-4to1", "G4", "4:1", async (page) => {
    await login(page, "staff1");
    await setDispatcher(true);
    try {
      assert.strictEqual(await submit(page, many(10, "n")), 201);
      assert.strictEqual(await submit(page, many(5, "ua"), true), 201);
      assert.strictEqual(await submit(page, many(5, "ub"), true), 201);
    } finally { await setDispatcher(false); }
    await rowsDone(page, 20);
    const items = (await (await api("/api/results", { cookie: await cookieOf("staff1") })).json()).items;
    const order = items.sort((a, b) => a.seq - b.seq).map((x) => (x.urgent ? "U" : "N")).join("");
    // 10 urgent + 10 normal queued: 4 urgent then 1 normal while both queues have items, then the rest
    assert.strictEqual(order, "UUUUNUUUUNUU" + "N".repeat(8), `order ${order}`);
    await page.locator('[data-testid="result-row"]:visible').last().scrollIntoViewIfNeeded();
    return `4:1 (${order})`;
  }],
  ["TC-26", "g12-unit-isolation", "G12", "Isolated", async (page) => {
    await login(page, "staff1");
    assert.strictEqual(await submit(page, [file("p3_nh0_nm0_nv0.png"), file("p3_nh1_nm0_nv0.png")]), 201);
    await rowsDone(page, 2);
    await logout(page); await login(page, "staff2");
    await page.goto(`${BASE}/results`, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    const s2 = await page.locator('[data-testid="result-row"]:visible').count();
    const s2api = (await (await api("/api/results", { cookie: await cookieOf("staff2") })).json()).items.length;
    await logout(page); await login(page, "reviewer1");
    await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
    const rv = await (await rowsDone(page, 2)).count();
    return s2 === 0 && s2api === 0 && rv === 2 ? "Isolated" : `staff2=${s2}/${s2api} reviewer=${rv}`;
  }],
  ...[["TC-27", "g8-override-reason-10", "200", "ABCDEFGHIJ"], ["TC-28", "g8-override-reason-9", "400", "ABCDEFGHI"]].map(([id, slug, exp, reason]) =>
    [id, slug, "G8", exp, async (page) => {
      await login(page, "staff1");
      assert.strictEqual(await submit(page, [file("p3_nh1_nm0_nv0.png")]), 201);
      await rowsDone(page, 1);
      await logout(page); await login(page, "reviewer1");
      await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
      const row = (await rowsDone(page, 1)).first();
      await row.getByTestId("override-open").click();
      await page.getByTestId("override-status").selectOption("OK");
      await page.getByTestId("override-reason").fill(reason);
      const resp = page.waitForResponse((r) => r.url().includes("/override") && r.request().method() === "POST", { timeout: 8000 }).catch(() => null);
      await page.getByTestId("override-submit").click();
      const r = await resp;
      await page.waitForTimeout(1500);
      if (r && r.status() === 200) {
        const it = (await (await api("/api/results", { cookie: await cookieOf("reviewer1") })).json()).items[0];
        assert.strictEqual(it.status, "OK", "status must change to OK after override");
      }
      return r ? String(r.status()) : "client-blocked";
    }]),
  ["TC-29", "g10-report-red-csv", "G10/G11", "Red + CSV", async (page) => {
    await login(page, "staff1");
    assert.strictEqual(await submit(page, [file("p3_nh0_nm0_nv0.png"), file("p3_nh1_nm0_nv0.png")]), 201);
    await rowsDone(page, 2);
    await logout(page); await login(page, "reviewer1");
    await page.goto(`${BASE}/report`, { waitUntil: "networkidle" });
    const row = page.locator('[data-testid="report-row"][data-unit="U1"]').first();
    await row.waitFor({ timeout: 8000 });
    const rate = await row.getAttribute("data-ok-rate");
    const red = (await row.getAttribute("class") || "").includes("row-red");
    const dl = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await page.getByTestId("report-export-csv").click();
    const d = await dl;
    const csv = d ? fs.readFileSync(await d.path(), "utf8") : await (await api("/api/report/csv", { cookie: await cookieOf("reviewer1") })).text();
    const header = csv.split(/\r?\n/)[0].replace(/^\uFEFF/, "");
    await page.waitForTimeout(1200);
    const ok = red && Number(rate) === 50 && header === "date,unit,total,ok,warn,alert,invalid,error,ok_rate";
    return ok ? "Red + CSV" : `rate=${rate} red=${red} header=${header}`;
  }],
  ["TC-30", "g12-telemetry-admin-only", "G12", "200/403", async (page) => {
    await setDispatcher(false);
    const c1 = await cookieOf("staff1");
    const fd = new FormData(); fd.append("urgent", "false");
    for (const f of many(10, "t")) fd.append("files", new Blob([f.buffer], { type: f.mimeType }), f.name);
    assert.strictEqual((await fetch(`${BASE}/api/batches`, { method: "POST", headers: { Cookie: c1 }, body: fd })).status, 201);
    await login(page, "staff1");
    await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
    await rowsDone(page, 10);
    await page.goto(`${BASE}/telemetry`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
    const staffUrl = new URL(page.url()).pathname;
    const codes = [];
    for (const u of ["staff1", "reviewer1", "admin1"]) codes.push((await api("/api/telemetry", { cookie: await cookieOf(u) })).status);
    await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
    await logout(page); await login(page, "admin1");
    await page.goto(`${BASE}/telemetry`, { waitUntil: "networkidle" });
    const ups = page.getByTestId("upstream-row");
    await ups.first().waitFor({ timeout: 8000 });
    const tel = await (await api("/api/telemetry", { cookie: await cookieOf("admin1") })).json();
    const counts = tel.upstreams.map((u) => Number(u.count));
    await page.waitForTimeout(1500);
    const ok = codes.join() === "403,403,200" && staffUrl !== "/telemetry" && counts.length >= 2 && counts.every((c) => c > 0);
    return ok ? "200/403" : `codes=${codes} staffUrl=${staffUrl} counts=${counts}`;
  }],
  ["TC-31", "r4-p2", "R4", "OK", status1("p2_nh0_nm0_nv0.png")],
  ["TC-32", "mock-default-name", "FR-12", "OK", status1("gate.jpg")],
  ...[["TC-33", "g5-fail2-retry", "fail2_p3_nh0_nm0_nv0.png", "OK/3"], ["TC-34", "g5-poison-error", "poison_p3_nh0_nm0_nv0.png", "ERROR/3"]].map(([id, slug, name, exp]) =>
    [id, slug, "G5", exp, async (page) => {
      await login(page, "staff1");
      assert.strictEqual(await submit(page, [file(name)]), 201);
      const row = (await rowsDone(page, 1)).first();
      // FAILED between retries also counts as "done" for rowsDone: wait for the 3rd attempt to settle
      for (let i = 0; i < 60 && !((await row.getAttribute("data-attempts")) === "3" && ["OK", "ERROR"].includes(await row.getAttribute("data-status"))); i++) await page.waitForTimeout(500);
      await page.waitForTimeout(1200);
      return `${await row.getAttribute("data-status")}/${await row.getAttribute("data-attempts")}`;
    }]),
  ["TC-35", "g6-queue-cap-429", "G6", "429/60 + urgent 201", async (page) => {
    await setDispatcher(true);
    try {
      const c = await cookieOf("staff1");
      for (let b = 0; b < 10; b++) {
        const fd = new FormData(); fd.append("urgent", "false");
        for (const f of many(20, `q${b}_`)) fd.append("files", new Blob([f.buffer], { type: f.mimeType }), f.name);
        assert.strictEqual((await fetch(`${BASE}/api/batches`, { method: "POST", headers: { Cookie: c }, body: fd })).status, 201);
      }
      await login(page, "staff1");
      await page.goto(`${BASE}/submit`, { waitUntil: "networkidle" });
      await page.getByTestId("submit-files").setInputFiles([file("p3_nh0_nm0_nv0_201.png")]);
      const resp = page.waitForResponse((r) => r.url().endsWith("/api/batches") && r.request().method() === "POST", { timeout: 15000 });
      await page.getByTestId("submit-send").click();
      const r = await resp;
      await page.getByTestId("submit-error").waitFor({ state: "visible", timeout: 5000 });
      await page.waitForTimeout(1500);
      const urgent = await submit(page, [file("p3_nh0_nm0_nv0_urg.png")], true);
      return `${r.status()}/${r.headers()["retry-after"]} + urgent ${urgent}`;
    } finally { await setDispatcher(false); }
  }],
  ["TC-36", "g9-ok-rate-na", "G9", "NA", async (page) => {
    await login(page, "staff1");
    assert.strictEqual(await submit(page, [file("p0_nh0_nm0_nv0.png")]), 201);
    await rowsDone(page, 1);
    await logout(page); await login(page, "reviewer1");
    await page.goto(`${BASE}/report`, { waitUntil: "networkidle" });
    const row = page.locator('[data-testid="report-row"][data-unit="U1"]').first();
    await row.waitFor({ timeout: 8000 });
    await page.waitForTimeout(1500);
    const red = (await row.getAttribute("class") || "").includes("row-red");
    return `${await row.getAttribute("data-ok-rate")}${red ? " (red)" : ""}`;
  }],
  ["TC-37", "g10-exact-90-not-red", "G10", "90.0 not red", async (page) => {
    await login(page, "staff1");
    assert.strictEqual(await submit(page, [...many(9, "ok"), file("p3_nh0_nm1_nv0.png")]), 201);
    await rowsDone(page, 10);
    await logout(page); await login(page, "reviewer1");
    await page.goto(`${BASE}/report`, { waitUntil: "networkidle" });
    const row = page.locator('[data-testid="report-row"][data-unit="U1"]').first();
    await row.waitFor({ timeout: 8000 });
    await page.waitForTimeout(1500);
    const red = (await row.getAttribute("class") || "").includes("row-red");
    return `${await row.getAttribute("data-ok-rate")} ${red ? "red" : "not red"}`;
  }],
  ["TC-38", "fr11-build-stamp-health", "FR-11", "stamp on 5 pages + health 200", async (page) => {
    const tag = "hw-15a-c3bv3n";
    const seen = [];
    const check = async (p) => {
      await page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });
      const t = await page.getByTestId("build-stamp").innerText();
      assert.ok(t.includes(tag), `${p} build-stamp missing ${tag}: ${t}`);
      seen.push(p); await page.waitForTimeout(500);
    };
    await check("/login");
    await login(page, "staff1"); await check("/submit"); await check("/results");
    await logout(page); await login(page, "reviewer1"); await check("/report");
    await logout(page); await login(page, "admin1"); await check("/telemetry");
    const h = (await api("/api/health")).status;
    return `stamp on ${seen.length} pages + health ${h}`;
  }],
  ["TC-39", "fr14-compare-real-training", "FR-14", "0.833 → 0.932", async (page) => {
    await login(page, "staff1");
    await page.goto(`${BASE}/compare`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const body = await page.locator("body").innerText();
    await page.mouse.wheel(0, 700); await page.waitForTimeout(1500);
    assert.ok(body.includes("A10G"), "compare page must name the GPU used");
    return body.includes("0.833") && body.includes("0.932") ? "0.833 → 0.932" : "metrics missing";
  }],
  ["TC-40", "fr13-bug-mode-detected", "FR-13", "detected", async (page) => {
    // run only against a web started with BUG_MODE=1: BUG-02 lets P=16 through, so TC-15's input must not be INVALID
    const st = await status1("p16_nh0_nm0_nv0.png")(page);
    return st !== "INVALID" ? "detected" : `not detected (${st})`;
  }],
];

(async () => {
  fs.mkdirSync(GIF_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const out = [];
  for (const [id, slug, rule, expected, fn] of CASES) {
    if (ONLY && !ONLY.includes(id)) continue;
    if ((id === "TC-40") !== (process.env.BUG_WEB === "1")) continue;
    await resetDb(); await setDispatcher(false);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tc-"));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: tmp, size: { width: 1280, height: 800 } }, acceptDownloads: true });
    const page = await ctx.newPage();
    const t0 = Date.now();
    let actual, error = null;
    try { actual = String(await fn(page)); } catch (e) { actual = "ERROR"; error = String(e.message || e).split("\n")[0]; }
    await page.waitForTimeout(500);
    const vid = await page.video().path();
    await ctx.close();
    const gif = path.join(GIF_DIR, `${id}-${slug}.gif`);
    const g = toGif(vid, gif);
    const pass = error === null && (actual === expected || (expected === "4:1" && actual.startsWith("4:1")));
    const rec = { id, rule, expected, actual, pass, error, secs: +((Date.now() - t0) / 1000).toFixed(1), gif: `evidence/gif/${path.basename(gif)}`, ...g };
    out.push(rec);
    console.log(`${pass ? "PASS" : "FAIL"} ${id} ${rule} expected=${expected} actual=${actual}${error ? " err=" + error : ""} gif=${g.mb}MB`);
  }
  await browser.close();
  await resetDb();
  fs.writeFileSync(OUT_JSON, JSON.stringify({ base: BASE, ran_utc: new Date().toISOString(), results: out }, null, 2));
  console.log(`${out.filter((r) => r.pass).length}/${out.length} passed -> ${OUT_JSON}`);
})();
