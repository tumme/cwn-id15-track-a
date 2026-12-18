#!/usr/bin/env node
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
import assert from "assert";
import zlib from "zlib";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3430";
const TEST_KEY = process.env.TEST_KEY || "hw-test-key";
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const GIF_OUT = process.env.GIF_OUT || path.resolve(SCRIPT_DIR, "../../evidence/gif/TC-01-sitegate-e2e.gif");

function makePng(w = 640, h = 640) {
  const crc = (b) => { let c = 0xffffffff; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const l = Buffer.alloc(4); l.writeUInt32BE(d.length, 0); const c = Buffer.alloc(4); c.writeUInt32BE(crc(b), 0); return Buffer.concat([l, b, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 140)]);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}
const PNG640 = makePng(640, 640);

async function resetDb() {
  const r = await fetch(`${BASE}/api/test/reset`, { method: "POST", headers: { "x-test-key": TEST_KEY } });
  assert.equal(r.status, 200, "reset failed");
}

async function login(page, u, p = "Hw-test-pass") {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.getByTestId("login-username").fill(u);
  await page.getByTestId("login-password").fill(p);
  await page.getByTestId("login-submit").click();
  await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 10000 });
}

async function waitDone(page, expectedCount) {
  for (let i = 0; i < 40; i++) {
    const rows = await page.getByTestId("result-row").all();
    if (rows.length >= expectedCount) {
      const states = await Promise.all(rows.map((r) => r.getAttribute("data-status")));
      if (states.every((s) => ["OK", "WARN", "ALERT", "INVALID", "FAILED"].includes(s))) return rows;
    }
    await page.waitForTimeout(350);
  }
  throw new Error("Timed out waiting for items to finish");
}

(async () => {
  await resetDb();
  const tmpDir = fs.mkdtempSync("/tmp/sg-e2e-");
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: tmpDir, size: { width: 1280, height: 800 } } });
  const page = await ctx.newPage();

  // V1: Redirect / -> /login, login staff1, submit boundary batch
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  assert.ok(page.url().includes("/login"), "V1: / must redirect to /login");
  await login(page, "staff1");

  const files = [
    { name: "p3_nh0_nm0_nv0.png", mimeType: "image/png", buffer: PNG640 },   // OK
    { name: "p3_nh1_nm0_nv0.png", mimeType: "image/png", buffer: PNG640 },   // R1: ALERT
    { name: "p3_nh0_nm1_nv0.png", mimeType: "image/png", buffer: PNG640 },   // R2: WARN
    { name: "p4_nh0_nm0_nv2.png", mimeType: "image/png", buffer: PNG640 },   // R3 boundary 50%: WARN
    { name: "p4_nh0_nm0_nv3.png", mimeType: "image/png", buffer: PNG640 },   // R3 >50%: ALERT
    { name: "p16_nh0_nm0_nv0.png", mimeType: "image/png", buffer: PNG640 },  // R4 boundary P=16: INVALID
  ];
  await page.getByTestId("submit-files").setInputFiles(files);
  await page.getByTestId("submit-send").click();
  await page.waitForURL(/\/results/, { timeout: 10000 });
  const rows = await waitDone(page, 6);
  const byName = {};
  for (const r of rows) {
    const t = await r.innerText();
    const st = await r.getAttribute("data-status");
    for (const f of files) if (t.includes(f.name)) byName[f.name] = st;
  }
  assert.equal(byName["p3_nh0_nm0_nv0.png"], "OK", "V1 OK");
  assert.equal(byName["p3_nh1_nm0_nv0.png"], "ALERT", "V2 R1 NH=1");
  assert.equal(byName["p3_nh0_nm1_nv0.png"], "WARN", "V3 R2 NM=1");
  assert.equal(byName["p4_nh0_nm0_nv2.png"], "WARN", "V4 R3 50% boundary");
  assert.equal(byName["p4_nh0_nm0_nv3.png"], "ALERT", "V4 R3 75%");
  assert.equal(byName["p16_nh0_nm0_nv0.png"], "INVALID", "V5 R4 P=16 boundary");
  console.log("PASS V1-V5: SiteGate boundaries & statuses:", byName);
  await page.waitForTimeout(800);

  // V8: G3 urgent batch 6 images rejected
  await page.goto(`${BASE}/submit`, { waitUntil: "networkidle" });
  const urgent6 = Array.from({ length: 6 }, (_, i) => ({ name: `p3_nh0_nm0_nv0_u${i}.png`, mimeType: "image/png", buffer: PNG640 }));
  await page.getByTestId("submit-files").setInputFiles(urgent6);
  await page.getByTestId("submit-urgent").check();
  await page.getByTestId("submit-send").click();
  await page.getByTestId("submit-error").waitFor({ state: "visible", timeout: 5000 });
  console.log("PASS V8: G3 urgent 6-item batch rejected");

  // V10: Staff2 isolation
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await login(page, "staff2");
  await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
  assert.equal(await page.getByTestId("result-row").count(), 0, "V10 staff2 must see 0 staff1 items");
  console.log("PASS V10: staff2 isolation verified");

  // V12 & V13: Reviewer sees all 6, overrides 1, checks /report
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await login(page, "reviewer1");
  await page.goto(`${BASE}/results`, { waitUntil: "networkidle" });
  assert.equal(await page.getByTestId("result-row").count(), 6, "V12 reviewer sees all 6");
  const targetRow = page.locator('[data-testid="result-row"][data-status="ALERT"]').first();
  await targetRow.getByTestId("override-open").click();
  await page.getByTestId("override-status").selectOption("OK");
  await page.getByTestId("override-reason").fill("ยืนยันภาพจริงสวมหมวกครบถ้วนตามมาตรฐาน");
  await page.getByTestId("override-submit").click();
  await page.waitForTimeout(700);
  await page.goto(`${BASE}/report`, { waitUntil: "networkidle" });
  assert.ok((await page.getByTestId("report-row").count()) >= 1, "V13 daily report row");
  console.log("PASS V12-V13: Reviewer override & daily report verified");
  await page.waitForTimeout(600);

  // V14: Admin telemetry
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await login(page, "admin1");
  await page.goto(`${BASE}/telemetry`, { waitUntil: "networkidle" });
  assert.ok((await page.getByTestId("upstream-row").count()) >= 1, "V14 telemetry upstream");
  console.log("PASS V14: Admin telemetry verified");
  await page.waitForTimeout(600);

  const vidPath = await page.video().path();
  await ctx.close();
  await browser.close();

  fs.mkdirSync(path.dirname(GIF_OUT), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-i", vidPath, "-vf", "fps=8,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse", GIF_OUT], { stdio: "ignore" });
  console.log(`GIF SAVED: ${GIF_OUT} (${(fs.statSync(GIF_OUT).size / 1024 / 1024).toFixed(2)} MB)`);
})().catch((e) => { console.error(e); process.exit(1); });
