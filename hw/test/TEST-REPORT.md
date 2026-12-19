# Test Report · SiteGate (Track A · ข้อ 07 · ผู้สอบ 15) · D4

## 1. สรุป

> ฉบับนี้อัปเดตโดย B14 (รวมระบบ รอบ 2) หลังแก้ DEF-01, DEF-02 และแก้พอร์ตของชุดทดสอบให้มาจากแหล่งเดียว ผลของ B13 รอบก่อน (62 ผ่าน / 6 ไม่ผ่าน) ยังอยู่ใน `evidence/acceptance-run1/` และในประวัติท้ายข้อ 6

| เรื่อง | ผล |
|---|---|
| รอบที่ใช้ (acceptance สุดท้าย) | 2026-12-19T14:02:34Z → 14:11:41Z (9.1 นาที) · `AI_MODE=mock` · `BUG_MODE=0` ([web_bug_mode.txt](evidence/acceptance/web_bug_mode.txt)) · พอร์ตชุดเดียว `WEB_PORT=3431` `WEB_PORT_COMPAT=3432` `NGINX_PORT=8080` ทั้ง harness และ compose |
| Test Case | **68/68 ข้อใน TEST-PLAN รันครบ** · PASS **64** · FAIL **0** · BLOCKED **4** · ไม่ได้รัน 0 · Playwright exit 0 (64 passed, 4 skipped) |
| แยกตามระดับ | P0 ผ่าน **49/49** · P1 ผ่าน 15/19 (BLOCKED 4) |
| BLOCKED | TC-FR15-01, TC-FR17-01, TC-NFR01-01, TC-NFR02-01 ต้องใช้ไฟล์ `results/train`, `results/quality`, `results/serving` จากรอบ Modal A10G:2 จริง ซึ่งยังไม่ได้รัน (ห้ามเริ่ม GPU ในบล็อกนี้) · ส่วน static check ของโค้ดใน TC เหล่านี้ผ่านทุกข้อ (3/3, 4/4) |
| กติกาธุรกิจ | R1–R4, PRI, MOCK (18/18 ข้อขั้นต่ำของ PROBLEM §9) และ G1–G12 ผ่านทุกข้อ |
| DEF-01 (reset deadlock) | **แก้แล้ว** · TC-FR13-01 reset 40/40 = 200 ตอน dispatcher ว่าง และ **40/40 = 200 ตอน worker กำลังทำงาน** (ทุกรอบมีรายการ PROCESSING ตอน reset) · harness ไม่ต้อง retry reset เลยทั้งรอบ (`reset_503_retries` ว่างทุก TC) · ตรวจเพิ่มด้วย `e2e/tools/reset_under_load.mjs` 40/40 (รวม override แข่งกับ reset 20 รอบ) |
| DEF-02 (build-stamp `nogit`) | **แก้แล้ว** · compose ส่ง `GIT_COMMIT` / `GITHUB_SHA` เข้า web (ดูข้อ 7) |
| GIF | 68 ไฟล์ใน `hw/evidence/gif/` (1 ไฟล์ต่อ TC รวม BLOCKED) · ทุกไฟล์ 960 × 600, 10 fps, ≤ 19.5 s, ใหญ่สุด 1.7 MB, รวม 31.9 MB ([gif-check.md](evidence/acceptance/gif-check.md)) |
| Bug hunt (D5) | ผลของ B13: `BUG_MODE=1` จับได้ 3/3 ข้อ → [BUG-HUNT.md](BUG-HUNT.md) (รอบนี้ไม่ได้รัน bug hunt ใหม่ทั้งชุด · TC-FR14-01 ซึ่งสลับ `BUG_MODE` 0/1 ผ่าน 8/8) |
| ตามเกณฑ์ TEST-PLAN §3 | P0 ผ่าน 100 % · ข้อที่เหลือเป็น BLOCKED จากรอบ GPU เท่านั้น → รันซ้ำ `npx playwright test specs/10-artifacts.spec.ts` หลังรอบ GPU ดูข้อ 8 |

## 2. สภาพแวดล้อม

| รายการ | ค่า |
|---|---|
| Stack | `hw/app` Docker Compose (project `app`): `db` Postgres 16, `mock-ai-0` :8101, `mock-ai-1` :8201, `nginx` :8080 (`least_conn` + failover), `web` Next.js (พอร์ตใน container 3430) |
| พอร์ตบนเครื่อง | แหล่งเดียว `e2e/lib/env.ts`: `WEB_PORT=3431` (`BASE_URL` = `http://127.0.0.1:$WEB_PORT`), `WEB_PORT_COMPAT=3432`, `NGINX_PORT=8080`, `SIDE_PORT_A/B=3491/3492` · ทุกคำสั่ง compose ของชุดทดสอบ (TC-BOOT-01, failover, `ENABLE_TEST_API=0`, `BUG_MODE`) ใช้ env ชุดเดียวกัน · 3430 และ 3433 เป็นของ stack Track B `id15-track-b-*` บนเครื่องเดียวกัน |
| build-stamp | `hw-15a-c3bv3n · mock · c93f57a · <UTC>` · **หมายเหตุ**: checkout นี้ไม่ใช่ git repo จึงส่ง `GITHUB_SHA=c93f57af…` ซึ่งเป็น sha1 ของ tarball โฟลเดอร์ `hw/app` (**ไม่ใช่ commit จริง**) เพื่อทดสอบเส้นทาง env → compose → build-stamp แบบเดียวกับ GitHub Actions |
| commit ของชุดทดสอบ | ไม่มี: โฟลเดอร์ `hw/` ใน checkout นี้ไม่ใช่ git repo |
| เครื่องมือ | Node v22.24.0 · `@playwright/test` 1.66.0-alpha-2026-11-18 · Chromium 159.0.8154.6 (revision 1255, headless) · Docker 29.10.2 · Compose 5.8.1 · Python 3 + Pillow 13.0.0 (venv ของ e2e) |
| เบราว์เซอร์ | viewport 960 × 600, `th-TH`, `Asia/Bangkok`, worker 1, retry 0 |
| Test API | `POST /api/test/reset`, `/api/test/dispatcher` + header `X-Test-Key` (เปิดด้วย `ENABLE_TEST_API`, key จาก `TEST_KEY` ของ compose) |

## 3. วิธีรันซ้ำ

```bash
cd hw/test/e2e
npm ci                                   # ครั้งแรก (Chromium อยู่ที่ PLAYWRIGHT_BROWSERS_PATH)
python3 -m venv .venv && .venv/bin/pip install pillow
npm run fixtures                         # สร้าง fixtures/real/ จากชุดข้อมูล (ตรวจจำนวน label ทุกไฟล์)
export WEB_PORT=3431 WEB_PORT_COMPAT=3432 NGINX_PORT=8080   # ชุดเดียวสำหรับ harness และ compose (ถ้าพอร์ตไม่ว่าง เปลี่ยนที่นี่ที่เดียว)
npm test                                 # 68 TC · TC-BOOT-01 สั่ง compose down / up --build เอง · ตั้ง BASE_URL ไม่ตรง WEB_PORT = หยุดทันที
node tools/reset_under_load.mjs 40 out.json   # DEF-01: reset 40 ครั้งขณะ worker ทำงาน
npm run summary && npm run gifs          # evidence/acceptance/summary.md + ตรวจเพดาน GIF
# bug hunt: ตั้ง BUG_MODE=1 ให้ web แล้ว  npm run test:bughunt && npm run summary:bughunt
```

ผลแต่ละรอบเขียนที่ `test/evidence/<acceptance|bughunt>/` (`run.log`, `results.json` ของ Playwright, `tc/TC-*.json` บันทึก check ทุกตัวพร้อมค่าจริงและค่าคาด) รายละเอียดอยู่ใน [e2e/README.md](e2e/README.md)

## 4. ข้อมูลทดสอบ (ภาพจริง)

- ภาพทุกไฟล์ที่ TC อัปโหลดมาจากชุด **Construction Site Safety** (Roboflow Universe, CC BY 4.0) จาก mirror `keremberke/construction-safety-object-detection` เฉพาะ split train และ valid ไม่ใช้ Test Set และไม่เปิดชุดลับ
- `tools/build_fixtures.py` ตัดภาพให้กล่อง `person` / `no-hardhat` / `no-mask` / `no-safety vest` อยู่ในกรอบทั้งกล่องหรือนอกกรอบทั้งกล่อง แล้วนับ label ใหม่ ถ้าภาพเดียวให้จำนวนที่ต้องการไม่ได้ จะต่อเป็น mosaic 2 × 2, 3 × 3 หรือ 4 × 4 (แบบ mosaic augmentation ที่ Training Set ของชุดนี้ใช้)
- ได้ 28 ชุดจำนวน (5 ภาพเดี่ยว + 23 mosaic) จากภาพต้นฉบับ 28 ภาพ และมี `p3_nh0_nm0_nv0.png` / `.gif` สำหรับกรณีนามสกุล ถ้าจำนวน label ไม่ตรงชื่อไฟล์ สคริปต์จะหยุดทันที และ `lib/data.ts` ตรวจซ้ำก่อนอัปโหลดทุกครั้ง (check แรกของ TC กติกาคือ `photo labels = name`)
- ใช้ v1 (raw export) เพราะ v28 แบบ 10 คลาสที่ใช้เทรนเข้าถึงไม่ได้จากเครื่องนี้ ชื่อคลาสทั้ง 4 ที่ใช้นับตรงกัน
- ภาพที่ใช้ซ้ำหลายครั้ง เช่น 30 ภาพ (TC-G1-02), 300 ภาพ (TC-FR06-01) และขนาด 5 MB ± 1 (TC-G2-01) ใช้ภาพจริงชุดเดียวกัน ต่างกันแค่ชื่อต่อท้าย (`_b00_01`) หรือ COM segment ใน JPEG ที่เติมให้ได้ขนาดพอดีไบต์
- ภาพรวม: [evidence/fixtures/contact-sheet.jpg](evidence/fixtures/contact-sheet.jpg) · ที่มาและกรอบตัดของแต่ละภาพ: `e2e/fixtures/real/manifest.json` · เครดิต: [e2e/fixtures/real/ATTRIBUTION.md](e2e/fixtures/real/ATTRIBUTION.md)
- หมายเหตุ: mock AI ตอบตามชื่อไฟล์ และกล่องใน raw เป็นสี่เหลี่ยมหลอก 20 × 20 กรอบที่วาดบนหน้าผลจึงไม่ตรงกับคนในภาพ ส่วนจำนวน P/NH/NM/NV ตรงกับ label จริงของภาพ

## 5. ผลราย Test Case

Result: PASS / **FAIL** / BLOCKED (BLOCKED = TC ต้องใช้ผลรอบ GPU จริง ไม่ใช่ผ่าน · Playwright นับเป็น skipped พร้อม annotation `BLOCKED` และ `tc/<TC>.json` มี `status: "blocked"`, `blocked_reason`) · GIF ระบุ KB, จำนวนเฟรม, ความยาว GIF, เวลาจริง และอัตราเร่ง (เกิน 19.5 s จะเร่งให้พอดี) · ค่าจริงของทุก check อยู่ใน `evidence/acceptance/tc/<TC>.json` · ตารางนี้สร้างด้วย `python3 e2e/tools/summarize.py acceptance` (`evidence/acceptance/report-table.md`)

| TC | Pri | Title | Result | Checks | Run s | GIF (KB · frames · GIF s · real s · speed-up) | Class | First failed check / blocked reason |
|---|---|---|---|---:|---:|---|---|---|
| TC-BOOT-01 | P0 | compose down/up --build: 5 services up, /api/health 200 within 600 s | PASS | 8/8 | 18.2 | [TC-BOOT-01.gif](../evidence/gif/TC-BOOT-01.gif) · 620 · 163 · 16.3 · 16.3 · x1 |  |  |
| TC-AUTH-01 | P0 | login staff1: redirect, HttpOnly session, build-stamp | PASS | 7/7 | 2.1 | [TC-AUTH-01.gif](../evidence/gif/TC-AUTH-01.gif) · 166 · 18 · 1.8 · 1.8 · x1 |  |  |
| TC-AUTH-02 | P1 | wrong password: login-error, no session | PASS | 4/4 | 2 | [TC-AUTH-02.gif](../evidence/gif/TC-AUTH-02.gif) · 108 · 18 · 1.8 · 1.7 · x1 |  |  |
| TC-AUTH-03 | P0 | role matrix pages and APIs; staff2 cannot see U1 | PASS | 17/17 | 4 | [TC-AUTH-03.gif](../evidence/gif/TC-AUTH-03.gif) · 520 · 33 · 3.3 · 3.2 · x1 |  |  |
| TC-G1-01 | P0 | normal batch of 0, 1, 2 photos | PASS | 7/7 | 5 | [TC-G1-01.gif](../evidence/gif/TC-G1-01.gif) · 631 · 42 · 4.2 · 4.1 · x1 |  |  |
| TC-G1-02 | P0 | normal batch of 29, 30, 31 photos (30 final within 60 s) | PASS | 8/8 | 10.3 | [TC-G1-02.gif](../evidence/gif/TC-G1-02.gif) · 922 · 88 · 8.8 · 8.8 · x1 |  |  |
| TC-G2-01 | P0 | size boundary 5,242,879 / 5,242,880 / 5,242,881 bytes | PASS | 7/7 | 6.1 | [TC-G2-01.gif](../evidence/gif/TC-G2-01.gif) · 611 · 52 · 5.2 · 5.1 · x1 |  |  |
| TC-G2-02 | P0 | real PNG and real JPEG are accepted | PASS | 6/6 | 3.2 | [TC-G2-02.gif](../evidence/gif/TC-G2-02.gif) · 504 · 26 · 2.6 · 2.6 · x1 |  |  |
| TC-G2-03 | P0 | bad member rejects the whole batch (text .jpg, JPEG bytes .gif, real GIF) | PASS | 9/9 | 5.7 | [TC-G2-03.gif](../evidence/gif/TC-G2-03.gif) · 371 · 49 · 4.9 · 4.8 · x1 |  |  |
| TC-G3-01 | P0 | urgent batch of 4, 5, 6 photos | PASS | 7/7 | 5.4 | [TC-G3-01.gif](../evidence/gif/TC-G3-01.gif) · 721 · 45 · 4.5 · 4.4 · x1 |  |  |
| TC-G4-01 | P0 | urgent streak <= 4 while normal waits (10 normal, 5 + 5 urgent) | PASS | 8/8 | 8 | [TC-G4-01.gif](../evidence/gif/TC-G4-01.gif) · 765 · 69 · 6.9 · 6.8 · x1 |  |  |
| TC-G4-02 | P1 | only urgent waiting: urgent runs back to back, FIFO | PASS | 3/3 | 5.1 | [TC-G4-02.gif](../evidence/gif/TC-G4-02.gif) · 306 · 45 · 4.5 · 4.5 · x1 |  |  |
| TC-G5-01 | P0 | ok / fail2 / poison: attempts 1 / 3 / 3, no 4th request | PASS | 8/8 | 8.4 | [TC-G5-01.gif](../evidence/gif/TC-G5-01.gif) · 811 · 72 · 7.2 · 7.2 · x1 |  |  |
| TC-G5-02 | P0 | resubmitted poison is a new item with its own attempts | PASS | 6/6 | 9.6 | [TC-G5-02.gif](../evidence/gif/TC-G5-02.gif) · 602 · 84 · 8.4 · 8.4 · x1 |  |  |
| TC-G5-03 | P1 | upstream timeout, bad answer, refused connection count as failures | PASS | 7/7 | 14.3 | [TC-G5-03.gif](../evidence/gif/TC-G5-03.gif) · 515 · 128 · 12.8 · 12.8 · x1 |  |  |
| TC-G6-01 | P0 | pending 199 + 1 = 200 is accepted | PASS | 4/4 | 6.2 | [TC-G6-01.gif](../evidence/gif/TC-G6-01.gif) · 329 · 54 · 5.4 · 5.4 · x1 |  |  |
| TC-G6-02 | P0 | P=200: n=1,8,9,17 -> 429 with Retry-After 60,60,120,180 | PASS | 6/6 | 4.2 | [TC-G6-02.gif](../evidence/gif/TC-G6-02.gif) · 272 · 37 · 3.7 · 3.6 · x1 |  |  |
| TC-G6-03 | P0 | P=200: urgent batch of 5 is still accepted | PASS | 3/3 | 4.8 | [TC-G6-03.gif](../evidence/gif/TC-G6-03.gif) · 300 · 42 · 4.2 · 4.1 · x1 |  |  |
| TC-R1-1 | P0 | R1 NH=0 (below line) -> OK | PASS | 4/4 | 3 | [TC-R1-1.gif](../evidence/gif/TC-R1-1.gif) · 368 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R1-2 | P0 | R1 NH=1 (on line) -> ALERT | PASS | 4/4 | 3 | [TC-R1-2.gif](../evidence/gif/TC-R1-2.gif) · 374 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R1-3 | P0 | R1 NH=2 (above line) -> ALERT | PASS | 4/4 | 3 | [TC-R1-3.gif](../evidence/gif/TC-R1-3.gif) · 375 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R2-1 | P0 | R2 NM=0 -> OK | PASS | 4/4 | 3 | [TC-R2-1.gif](../evidence/gif/TC-R2-1.gif) · 367 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R2-2 | P0 | R2 NM=1 -> WARN | PASS | 4/4 | 4.5 | [TC-R2-2.gif](../evidence/gif/TC-R2-2.gif) · 404 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-R2-3 | P0 | R2 NM=2 -> ALERT | PASS | 4/4 | 3 | [TC-R2-3.gif](../evidence/gif/TC-R2-3.gif) · 339 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R2-4 | P0 | R2 NM=3 -> ALERT | PASS | 4/4 | 4.3 | [TC-R2-4.gif](../evidence/gif/TC-R2-4.gif) · 364 · 38 · 3.8 · 3.7 · x1 |  |  |
| TC-R3-1 | P0 | R3 P=4 NV=1 (25%) -> WARN | PASS | 4/4 | 3 | [TC-R3-1.gif](../evidence/gif/TC-R3-1.gif) · 318 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R3-2 | P0 | R3 P=4 NV=2 (50%, on line) -> WARN | PASS | 4/4 | 3 | [TC-R3-2.gif](../evidence/gif/TC-R3-2.gif) · 290 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R3-3 | P0 | R3 P=4 NV=3 (75%) -> ALERT | PASS | 4/4 | 3.2 | [TC-R3-3.gif](../evidence/gif/TC-R3-3.gif) · 401 · 26 · 2.6 · 2.5 · x1 |  |  |
| TC-R4-1 | P0 | R4 P=0 -> INVALID | PASS | 4/4 | 4.5 | [TC-R4-1.gif](../evidence/gif/TC-R4-1.gif) · 434 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-R4-2 | P0 | R4 P=1 -> OK | PASS | 4/4 | 2.9 | [TC-R4-2.gif](../evidence/gif/TC-R4-2.gif) · 286 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-R4-3 | P0 | R4 P=2 -> OK | PASS | 4/4 | 4.3 | [TC-R4-3.gif](../evidence/gif/TC-R4-3.gif) · 375 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-R4-4 | P0 | R4 P=15 -> OK | PASS | 4/4 | 4.4 | [TC-R4-4.gif](../evidence/gif/TC-R4-4.gif) · 422 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-R4-5 | P0 | R4 P=16 (upper line) -> INVALID | PASS | 4/4 | 4.3 | [TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) · 414 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-R4-6 | P0 | R4 P=17 -> INVALID | PASS | 4/4 | 2.9 | [TC-R4-6.gif](../evidence/gif/TC-R4-6.gif) · 315 · 25 · 2.5 · 2.5 · x1 |  |  |
| TC-PRI-1 | P0 | G7 R4 INVALID beats R1 ALERT | PASS | 4/4 | 4.3 | [TC-PRI-1.gif](../evidence/gif/TC-PRI-1.gif) · 407 · 38 · 3.8 · 3.7 · x1 |  |  |
| TC-MOCK-1 | P0 | name outside pattern -> default p3 -> OK | PASS | 4/4 | 4.3 | [TC-MOCK-1.gif](../evidence/gif/TC-MOCK-1.gif) · 376 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-G7-02 | P1 | G7 R2 WARN + R3 ALERT -> ALERT; R2 WARN + R3 WARN -> WARN | PASS | 5/5 | 4.8 | [TC-G7-02.gif](../evidence/gif/TC-G7-02.gif) · 506 · 40 · 4 · 4 · x1 |  |  |
| TC-G7-03 | P1 | G7 R4 + R1 + R2 + R3 -> INVALID; R1 + R2 -> ALERT | PASS | 5/5 | 4.7 | [TC-G7-03.gif](../evidence/gif/TC-G7-03.gif) · 527 · 40 · 4 · 3.9 · x1 |  |  |
| TC-FR06-01 | P0 | reviewer sees 300 rows on one page, newest first, all row attributes | PASS | 6/6 | 23.2 | [TC-FR06-01.gif](../evidence/gif/TC-FR06-01.gif) · 1473 · 195 · 19.5 · 20.5 · x1.05 |  |  |
| TC-FR06-02 | P1 | status filter, photo and box overlay, P/NH/NM/NV tiles | PASS | 12/12 | 10.5 | [TC-FR06-02.gif](../evidence/gif/TC-FR06-02.gif) · 1229 · 87 · 8.7 · 8.6 · x1 |  |  |
| TC-G8-01 | P0 | override reasons of 9 and 4 code points are rejected | PASS | 5/5 | 7.9 | [TC-G8-01.gif](../evidence/gif/TC-G8-01.gif) · 899 · 67 · 6.7 · 6.6 · x1 |  |  |
| TC-G8-02 | P0 | reasons of 10 / 11 / padded 10 accepted, padded 9 rejected; original kept; audit | PASS | 8/8 | 12.1 | [TC-G8-02.gif](../evidence/gif/TC-G8-02.gif) · 1696 · 100 · 10 · 9.9 · x1 |  |  |
| TC-G8-03 | P0 | staff1 / admin1 cannot override (403, no button, no audit) | PASS | 6/6 | 3.8 | [TC-G8-03.gif](../evidence/gif/TC-G8-03.gif) · 388 · 32 · 3.2 · 3.1 · x1 |  |  |
| TC-G9-01 | P0 | U1 7 OK 2 WARN 1 ALERT 2 INVALID 1 ERROR -> total 13, 70.0, red | PASS | 3/3 | 5.2 | [TC-G9-01.gif](../evidence/gif/TC-G9-01.gif) · 187 · 47 · 4.7 · 4.7 · x1 |  |  |
| TC-G9-02 | P1 | override WARN -> OK changes 70.0 to 80.0, total stays 13 | PASS | 3/3 | 7.8 | [TC-G9-02.gif](../evidence/gif/TC-G9-02.gif) · 622 · 70 · 7 · 6.9 · x1 |  |  |
| TC-G9-03 | P1 | U2 D=0 -> NA none; D=1 (1 OK) -> 100.0; D=2 (1 OK 1 WARN) -> 50.0 | PASS | 3/3 | 7.5 | [TC-G9-03.gif](../evidence/gif/TC-G9-03.gif) · 250 · 67 · 6.7 · 6.6 · x1 |  |  |
| TC-G9-04 | P1 | half-up rounding: 1/16 -> 6.3, 62/69 -> 89.9 | PASS | 2/2 | 9.7 | [TC-G9-04.gif](../evidence/gif/TC-G9-04.gif) · 266 · 88 · 8.8 · 8.8 · x1 |  |  |
| TC-G9-05 | P1 | 188/209 -> 90.0 none; report day = Bangkok date of receipt | PASS | 4/4 | 16.2 | [TC-G9-05.gif](../evidence/gif/TC-G9-05.gif) · 377 · 149 · 14.9 · 14.9 · x1 |  |  |
| TC-G10-01 | P0 | red boundary on rounded rate: 89.9 red, 90.0 none, 90.1 none | PASS | 3/3 | 14.7 | [TC-G10-01.gif](../evidence/gif/TC-G10-01.gif) · 376 · 134 · 13.4 · 13.3 · x1 |  |  |
| TC-G11-01 | P0 | CSV export: header, U1 row equals report-row, follows override | PASS | 4/4 | 8 | [TC-G11-01.gif](../evidence/gif/TC-G11-01.gif) · 704 · 70 · 7 · 7 · x1 |  |  |
| TC-G12-01 | P0 | staff2 sees only U2; reviewer sees U1 and U2 | PASS | 3/3 | 4.5 | [TC-G12-01.gif](../evidence/gif/TC-G12-01.gif) · 305 · 38 · 3.8 · 3.8 · x1 |  |  |
| TC-G12-02 | P0 | admin1 cannot submit / see results / report; staff1 cannot open telemetry / report | PASS | 10/10 | 5 | [TC-G12-02.gif](../evidence/gif/TC-G12-02.gif) · 230 · 45 · 4.5 · 4.4 · x1 |  |  |
| TC-G12-03 | P0 | reviewer1: results and report allowed, telemetry denied | PASS | 5/5 | 3.8 | [TC-G12-03.gif](../evidence/gif/TC-G12-03.gif) · 237 · 33 · 3.3 · 3.3 · x1 |  |  |
| TC-FR11-01 | P1 | health schema and build-stamp on every role page | PASS | 7/7 | 6 | [TC-FR11-01.gif](../evidence/gif/TC-FR11-01.gif) · 431 · 52 · 5.2 · 5.2 · x1 |  |  |
| TC-FR13-01 | P0 | Test API: key required, feature flag, reset reliable | PASS | 12/12 | 17.7 | [TC-FR13-01.gif](../evidence/gif/TC-FR13-01.gif) · 398 · 161 · 16.1 · 16 · x1 |  |  |
| TC-FR14-01 | P1 | BUG_MODE 0 vs 1 on R3 50 %, R4 P=16, urgent 5; no hint on the page | PASS | 8/8 | 11.4 | [TC-FR14-01.gif](../evidence/gif/TC-FR14-01.gif) · 1517 · 95 · 9.5 · 9.4 · x1 |  |  |
| TC-FR12-01 | P0 | mock contract: name parsing, suffix, fallback, poison, fail2, delay | PASS | 7/7 | 5.3 | [TC-FR12-01.gif](../evidence/gif/TC-FR12-01.gif) · 207 · 47 · 4.7 · 4.7 · x1 |  |  |
| TC-FR16-01 | P0 | NGINX: Bearer key checked, 401s never reach an upstream, ids returned | PASS | 7/7 | 3.3 | [TC-FR16-01.gif](../evidence/gif/TC-FR16-01.gif) · 129 · 29 · 2.9 · 2.9 · x1 |  |  |
| TC-LB-01 | P1 | 30 photos use both mock upstreams (telemetry + access log) | PASS | 7/7 | 7.5 | [TC-LB-01.gif](../evidence/gif/TC-LB-01.gif) · 524 · 66 · 6.6 · 6.6 · x1 |  |  |
| TC-FO-01 | P0 | stop mock-ai-1, wait 10 s, 20 photos all final non-ERROR, telemetry down | PASS | 6/6 | 21.2 | [TC-FO-01.gif](../evidence/gif/TC-FO-01.gif) · 446 · 193 · 19.3 · 19.2 · x1 |  |  |
| TC-FR04-01 | P0 | dispatcher: pause/resume, one request per attempt, seq on first pick, proxy headers stored | PASS | 6/6 | 11.9 | [TC-FR04-01.gif](../evidence/gif/TC-FR04-01.gif) · 812 · 104 · 10.4 · 10.4 · x1 |  |  |
| TC-FR15-01 | P1 | training audit: seed, split, epochs, baseline after epoch 3, no Test set | BLOCKED | 3/3 | 2.6 | [TC-FR15-01.gif](../evidence/gif/TC-FR15-01.gif) · 203 · 22 · 2.2 · 2.1 · x1 | gpu-run | needs results of the real Modal GPU run; missing: results/train/split.json, results/train/train-config.json, results/train/train-log.csv, results/train/val-log.csv, results/train/model-card.json, results/train/data.yaml |
| TC-FR17-01 | P1 | eval / loadgen audit: ORDER, concurrency 4, N levels, warm-up 10 s, measure 60 s, failover 90 s | BLOCKED | 4/4 | 2.6 | [TC-FR17-01.gif](../evidence/gif/TC-FR17-01.gif) · 192 · 22 · 2.2 · 2.1 · x1 | gpu-run | needs results of the real Modal GPU run; missing: results/quality/predictions.jsonl, results/quality/baseline_predictions.jsonl, results/serving/loadgen_raw.jsonl, results/serving/summary.json, results/serving/failover_timeline.json |
| TC-NFR01-01 | P1 | serving SLO: p95 latency <= 500 ms and error rate < 1 % per passed level | BLOCKED | 0/0 | 2.4 | [TC-NFR01-01.gif](../evidence/gif/TC-NFR01-01.gif) · 91 · 22 · 2.2 · 2.1 · x1 | gpu-run | needs results of the real Modal GPU run; missing: results/serving/summary.json |
| TC-NFR02-01 | P1 | quality: trained f1_no_hardhat >= 0.800 and >= baseline + 0.050 | BLOCKED | 0/0 | 2.5 | [TC-NFR02-01.gif](../evidence/gif/TC-NFR02-01.gif) · 111 · 22 · 2.2 · 2.1 · x1 | gpu-run | needs results of the real Modal GPU run; missing: results/quality/predictions.jsonl, results/quality/baseline_predictions.jsonl |
| TC-NFR06-01 | P0 | concurrent batches at the cap, web restart mid-run, repeated override | PASS | 12/12 | 100.8 | [TC-NFR06-01.gif](../evidence/gif/TC-NFR06-01.gif) · 724 · 195 · 19.5 · 97.3 · x4.99 |  |  |
| TC-NFR08-01 | P1 | data-testid / data-* contract on every page; rules unit tests without DB | PASS | 14/14 | 4.8 | [TC-NFR08-01.gif](../evidence/gif/TC-NFR08-01.gif) · 573 · 41 · 4.1 · 4 · x1 |  |  |
| TC-NFR10-01 | P1 | env switches tag, AI_MODE, base URL, key, port without code edits; Bangkok report date | PASS | 6/6 | 5.2 | [TC-NFR10-01.gif](../evidence/gif/TC-NFR10-01.gif) · 291 · 46 · 4.6 · 4.6 · x1 |  |  |

## 6. การจัดกลุ่มข้อที่ไม่ผ่าน / BLOCKED

รอบสุดท้าย: **FAIL 0** · BLOCKED 4

| TC | ระดับ | ผล | เหตุผล | ปลดได้เมื่อ |
|---|---|---|---|---|
| TC-FR15-01 | P1 | BLOCKED | ไม่มี `results/train/*` (split.json, train-config.json, train-log.csv, val-log.csv, model-card.json, data.yaml) เพราะยังไม่ได้รันเทรนบน Modal · static check ผ่าน 3/3 (SEED 2404432068, ตัด Test split, baseline หลัง epoch 3) | หลังรอบ GPU |
| TC-FR17-01 | P1 | BLOCKED | ไม่มี `results/quality/*`, `results/serving/*` · static check ผ่าน 4/4 (workers 4, ระดับ 1…256, warm-up 10 s / วัด 60 s, failover 90 s) | หลังรอบ GPU |
| TC-NFR01-01 | P1 | BLOCKED | ไม่มี `results/serving/summary.json` จึงวัด p95 / error rate ไม่ได้ | หลังรอบ GPU |
| TC-NFR02-01 | P1 | BLOCKED | ไม่มี predictions ของ quality จึงคำนวณ F1 ไม่ได้ | หลังรอบ GPU |

หลังรอบ GPU ให้รันซ้ำ `cd test/e2e && npx playwright test specs/10-artifacts.spec.ts`

**ประวัติ**

- B13 รอบ 1 และรอบสุดท้าย (12:49Z, 13:23Z): ผ่าน 62 · ไม่ผ่าน 6 (DEF-01, DEF-02 และ 4 TC ของรอบ GPU ที่ตอนนั้นนับเป็น "แผนผิด") → `evidence/acceptance-run1/`
- B14 รอบ 1 (13:37Z): ผ่าน 47 · ไม่ผ่าน 21 · **ผลใช้ไม่ได้** เพราะพอร์ตไม่ตรงกัน: harness ยิง `BASE_URL=:4341` (project `sitegate-b14`) แต่ `sql()`, TC-BOOT-01 และการสลับ env ใช้ project `app` บน 3431 จึงอ่าน DB / restart คนละ stack
- B14 รอบ 2 (13:51Z, `evidence/acceptance-b14-run1/`): พอร์ตชุดเดียวแล้ว ผ่าน 64 · ไม่ผ่าน 4 (4 TC ของรอบ GPU ซึ่งตอนนั้นยัง fail) จากนั้นเพิ่มผล BLOCKED, ขั้น reset ขณะ worker ทำงานใน TC-FR13-01 และ healthcheck ของ web
- B14 รอบสุดท้าย (14:02Z): PASS 64 · FAIL 0 · BLOCKED 4
- สคริปต์ผิดที่เจอระหว่างพัฒนาชุดทดสอบ 7 ข้อ (B13) อยู่ที่ [evidence/dev-run-failures.md](evidence/dev-run-failures.md) · ข้อที่ 8 (B14): พอร์ตของ harness กับ compose มาจากคนละที่ แก้แล้วโดยให้ `lib/env.ts` เป็นแหล่งเดียว

## 7. Defect

### DEF-01 · reset ของ Test API ตอบ 503 เป็นระยะ (P0 · TC-FR13-01) · **แก้แล้ว (B14)**

- **อาการเดิม**: `POST /api/test/reset` ตอบ 503 อยู่ 3 จาก 40 ครั้ง และ log ของ web มี `deadlock detected`
- **สาเหตุ**: `resetDatabase()` ทำ `TRUNCATE … items …` ก่อน `UPDATE dispatcher_state` ส่วน worker ล็อก `dispatcher_state FOR UPDATE` ก่อนแล้วจึงล็อก `items` ลำดับล็อกจึงสวนทางกัน
- **การแก้** (`app/web/lib/db.ts`): reset ล็อกแถว `dispatcher_state` ด้วย `FOR UPDATE` ก่อน แล้วจึง UPDATE epoch และ TRUNCATE (ลำดับเดียวกับ worker) และตั้ง `SET LOCAL lock_timeout = '10s'` พร้อมลองใหม่ทั้งธุรกรรมสูงสุด 5 ครั้งเมื่อเจอ SQLSTATE `40P01` / `55P03` ส่วนนี้กันกรณีที่ยังสวนกันได้ คือ override ที่ล็อก `items FOR UPDATE` แล้ว INSERT `overrides` ขณะที่ TRUNCATE ล็อก `overrides` ก่อน `items`
- **ตรวจซ้ำ**: TC-FR13-01 (ไม่มี retry ของ harness) reset 40/40 = 200 ตอน dispatcher ว่าง และ 40/40 = 200 ตอน worker ทำงาน โดยมี PROCESSING 1–4 รายการทุกรอบ หลัง reset ครั้งสุดท้าย 3 s ไม่มีรายการค้าง (stale write = 0) · `tools/reset_under_load.mjs`: 40/40 = 200, 40/40 รอบมี PROCESSING, 20 รอบมี override แข่ง, ค้าง 0 ([reset-under-load.json](evidence/acceptance-b14-run1/reset-under-load.json)) · log ของ web ไม่มี `deadlock` · ทั้งรอบสุดท้าย harness ไม่ต้อง retry reset เลย

### DEF-02 · build-stamp ไม่มีเลข commit (P1 · TC-FR11-01) · **แก้แล้ว (B14)**

- **สาเหตุ**: compose ไม่ส่ง `GIT_COMMIT` / `GITHUB_SHA` เข้า service `web` และ `.git` ไม่อยู่ใน image
- **การแก้**: `app/docker-compose.yml` ส่ง `GIT_COMMIT: ${GIT_COMMIT:-}` และ `GITHUB_SHA: ${GITHUB_SHA:-}` (GitHub Actions ตั้ง `GITHUB_SHA` ให้อัตโนมัติ · บน laptop ใช้ `GIT_COMMIT=$(git rev-parse HEAD) docker compose up -d --build`) · `readGitCommit()` อ่าน `.git/packed-refs` ได้ด้วย · `.env.example` อธิบายไว้
- **ตรวจซ้ำ**: TC-FR11-01 ผ่าน 7/7 (`c93f57a` บนทุกหน้า) โดยใช้ค่า `GITHUB_SHA` สังเคราะห์ (ดูข้อ 2) เพราะ checkout นี้ไม่ใช่ git repo **ถ้ารันจาก checkout ที่ไม่มีทั้ง env และ `.git` ใน container ยังได้ `nogit` ตาม DESIGN**

## 8. ตรวจตามเกณฑ์ TEST-PLAN §3

| ข้อ | เกณฑ์ | ผลวัด | ผ่าน |
|---|---|---|---|
| 1 Coverage | ≥ 30 TC · รันครบ 100 % · release blocker (P0) ผ่าน 100 % · FR/BR ทุกข้อมี TC · ขั้นต่ำ 18 ข้อ | 68 TC · รัน 68/68 · **P0 ผ่าน 49/49** · P1 ผ่าน 15 + BLOCKED 4 (รอบ GPU) · 18/18 ผ่าน | ผ่าน (P1 BLOCKED 4 รอรอบ GPU) |
| 2 Business rules | R1–R4, G1–G12 ตรงทุกขอบ · batch ที่ถูกปฏิเสธเพิ่ม 0 แถว · ไม่มี `seq` ซ้ำ · attempts ∈ [1,3] · pending ปกติ ≤ 200 | ทุก TC ของ R/G ผ่าน · TC-G2-01, TC-G2-03, TC-G3-01 ตรวจว่าชุดที่ถูกปฏิเสธเพิ่ม 0 แถว (TC-G2-03 ตรวจ blob และ batch 0 ด้วย) · TC-FR06-01 `data-seq` 1…300 ไม่ซ้ำไม่ขาด · TC-G5-01 poison 3 ครั้ง ไม่มีครั้งที่ 4 · TC-G6-01/02 + TC-NFR06-01 (ยิงพร้อมกันที่ P = 190 ได้ 201, 201, 429, 429, 429) | ผ่าน |
| 3 Compose / performance | 5/5 healthy · health 200 ใน 600 s · 30 ภาพจบใน 60 s · `/results` 300/300 | db, mock ×2, nginx healthy + web (B14 เพิ่ม healthcheck `wget /api/health` ให้ web แล้ว → `docker compose ps` แสดง healthy) · **health 200 ใน 11.6 s** หลัง `up --build` · 30 ภาพจบในไม่กี่วินาที · 300/300 แถวในหน้าเดียว · clean copy + `cp .env.example .env` + `up -d --build` → health 200 ใน 29 s (B14, ดู plan/INTEGRATION.md) | ผ่าน |
| 4 Reliability | failover 20/20 final ไม่ใช่ ERROR ภายใน 30 s · 30 ภาพ ทั้งสอง upstream count > 0 · Bearer + request id ตรง access log | TC-FO-01 ปิด mock-ai-1: **20/20 OK จบ 2.5 s** หลังภาพสุดท้าย, nginx_error.log มีบรรทัดของ `:8201` · TC-LB-01 count 14 / 16 · TC-FR04-01 request id ตรงกับ access log ทุกรายการ | ผ่าน |
| 5 Security / roles | 0 การกระทำที่ไม่มีสิทธิ์สำเร็จ · 0 คำขอไม่มีสิทธิ์ถึง upstream · G12 ครบ · Test API ปฏิเสธ key หาย/ผิด | TC-AUTH-03, TC-G12-01/02/03, TC-G8-03 ผ่าน · TC-FR16-01 คำขอ 401 มี `X-Upstream` ว่างและไม่ลง access log · TC-FR13-01 ส่วน key ผ่าน | ผ่าน |
| 6 Evidence | หลักฐานต่อ TC · health/compose output · log ไม่มี secret | GIF 68 ไฟล์ + JSON ต่อ TC + `run.log` · หน้า evidence ของ compose output / API / log อยู่ใน GIF ของ TC-BOOT-01, TC-FR16-01, TC-FR13-01, TC-G5-03 และอื่น ๆ · สแกน `test/evidence` และ `evidence/` ไม่พบค่า AI key หรือรหัสผ่าน (key ส่งผ่าน env ไม่อยู่ใน argv และ log) | ผ่าน |

**สถานะ**: P0 ครบ · DEF-01 และ DEF-02 ปิดแล้ว · เหลือ 4 TC (P1) ที่ BLOCKED จนกว่าจะมีผลรอบ Modal GPU

## 9. ค่าที่วัดได้ (ค่าของ B13 ยกเว้นที่ระบุ B14)

| TC | ค่า |
|---|---|
| TC-BOOT-01 | `compose down` → `up -d --build` exit 0 · `/api/health` 200 หลัง 11.6 s |
| TC-G1-02 | 30 ภาพ (delay 200 ms, 4 worker) จบทั้งหมดใน 2.511 s |
| TC-G4-01 | ลำดับ `seq`: u01–u04, n01, u05–u08, n02, u09, u10, n03…n10 (ด่วนติดกันไม่เกิน 4) |
| TC-G5-03 | `fail1` → OK ที่ attempt 2 · `range` / `missing` → ERROR "invalid answer or JSON" · `slow` (3 s > timeout) → ERROR timeout · upstream ปิด → ERROR |
| TC-G6-02 | P = 200: n = 1, 8, 9, 17 → 429 Retry-After 60, 60, 120, 180 |
| TC-FO-01 | mock-ai-1 down / mock-ai-0 up · 20/20 OK ผ่าน `172.20.0.3:8101` |
| TC-LB-01 | 30 ภาพ: `:8101` 14 · `:8201` 16 |
| TC-NFR06-01 | ยิง 5 ชุดพร้อมกันที่ P = 190 → 201, 201, 429, 429, 429 · restart web ระหว่างมี 4 รายการ PROCESSING → กลับมา final ใน 89.9 s (lease 90 s) · override ซ้ำ 2 ครั้ง (OK → WARN → ALERT) ได้ audit 2 แถวตามลำดับ และ `original_status` ยังเป็น OK |
| TC-NFR08-01 | `data-testid` / `data-*` ครบทุกหน้า · unit test กติกาใน `app/web` (vitest, ไม่มี DB) 6/6 ผ่าน |
| TC-NFR10-01 | web ชั่วคราว `AI_MODE=gpu` แสดง `hw-15a-envtest · gpu · nogit · <UTC> · modal-ta-e2e` (container ชั่วคราวไม่ได้รับ `GITHUB_SHA`) |
| TC-FR13-01 (B14) | reset 40/40 = 200 ตอนว่าง · 40/40 = 200 ตอน worker ทำงาน (PROCESSING ตอน reset: 1–4 รายการทุกรอบ) · ค้างหลัง reset 0 |
| TC-BOOT-01 (B14) | `up -d --build` exit 0 · `/api/health` 200 หลัง 11.6 s |

## 10. ข้อสังเกต (ไม่ได้นับเป็นข้อที่ไม่ผ่าน)

- **TEST-DATA ขัดกับ DESIGN เรื่อง log ของคำขอ 401**: `docs/TEST-DATA.md` TC-SEC-1 คาดว่า "บรรทัดในล็อกมี `$upstream_addr` เป็น `-`" แต่ DESIGN (`access_log … if=$hw_proxied`) ไม่เขียน 401 ลง access log เลย TC-FR16-01 ตรวจตาม DESIGN (ไม่มีบรรทัดของ 401 และ `X-Upstream` ว่าง) เจ้าของ TEST-DATA ควรแก้ให้ตรงกัน
- ~~web ไม่มี healthcheck ใน compose~~ → B14 เพิ่มแล้ว (`wget -qO- http://127.0.0.1:3430/api/health`)
- **กู้งานหลัง web ล่มใช้ 90 s**: รายการ PROCESSING จะกลับมาทำต่อเมื่อ lease หมด (89.9 s) ตรงตาม DESIGN แต่หน้าผลค้างนาน ถ้าต้องการเร็วกว่านี้ให้ลด lease ตอนเริ่ม
- **TEST-PLAN §6** ยังเขียนว่าผลรันค้างอยู่ รายงานนี้คือผลรันนั้น (เจ้าของ TEST-PLAN ควรชี้มาที่ไฟล์นี้)

## 11. GIF หลักฐาน

- 1 ไฟล์ต่อ TC: `hw/evidence/gif/<TC>.gif` (68 ไฟล์ รวม 31.9 MB · รอบสุดท้ายของ B14)
- บันทึกจากหน้าจอ Chromium จริงด้วย CDP screencast เข้ารหัสด้วย gifenc ตัวตรวจ (`tools/check_gifs.py`) ถอดทุกเฟรมด้วย Pillow ยืนยันได้ว่า **กว้าง 960 px, 10 fps, ≤ 3 MB, ≤ 20 s** ครบทุกไฟล์ ใหญ่สุด 1.7 MB, ยาวสุด 19.5 s
- TC ที่ใช้เวลาจริงเกิน 19.5 s ถูกเร่งให้พอดี: TC-NFR06-01 ×4.99, TC-FR06-01 ×1.05 ทุกเฟรมแสดงเวลาจริงบนแถบ HUD
- แถบ HUD ด้านบนแสดงรหัส TC, ขั้นตอนปัจจุบัน, check ล่าสุด 4 รายการ (✓/✗ พร้อมค่าจริงและค่าคาด), โหมด และ build-stamp ขั้นที่ไม่มีหน้าเว็บ (API, DB, log, docker) แสดงเป็นหน้า evidence ในเบราว์เซอร์เดียวกัน
- ข้อมูลของแต่ละไฟล์ (ขนาด, เฟรม, วินาที) อยู่ในตารางข้อ 5 และ [evidence/acceptance/gif-check.md](evidence/acceptance/gif-check.md)

## 12. ไฟล์หลักฐาน

| Path (จาก `hw/test/`) | เนื้อหา |
|---|---|
| `evidence/acceptance/` | รอบสุดท้าย: `run.log`, `results.json`, `tc/*.json`, `summary.md`, `report-table.md`, `gif-check.md`, `web-vitest.json` |
| `evidence/acceptance-run1/` | acceptance รอบที่ 1 ของ B13 |
| `evidence/acceptance-b14-run1/` | B14 รอบ 2 (64/4 ก่อนมีผล BLOCKED) + `reset-under-load.json` |
| `evidence/bughunt/`, `evidence/bughunt-run1/` | รอบ `BUG_MODE=1` (ดู BUG-HUNT.md) |
| `evidence/classification.json` | Class ของข้อที่ไม่ผ่าน |
| `evidence/dev-run-failures.md` | ข้อผิดระหว่างพัฒนาชุดทดสอบและการแก้ |
| `evidence/fixtures/contact-sheet.jpg` | ภาพทดสอบทั้งหมด |
| `../evidence/gif/` | GIF 68 ไฟล์ |
| `e2e/` | ชุดทดสอบ Playwright (`specs/`, `lib/`, `tools/`, `fixtures/real/`) |
