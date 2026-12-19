# Test Report · P07 SiteGate (Track A)

- **ผู้สอบ:** 15
- **รัน:** TC-01..TC-39 2026-12-19T05:57:53.998Z (UTC) · TC-07 รันซ้ำ 2026-12-19T06:01:56.687Z · TC-40 2026-12-19T06:02:16.916Z (UTC, เว็บ `BUG_MODE=1`) · สคริปต์ [`e2e/tc_report.mjs`](e2e/tc_report.mjs) · ผลดิบ [`evidence/tc_results.json`](evidence/tc_results.json)
- **สภาพแวดล้อม:** เว็บ http://127.0.0.1:3431 · `AI_MODE=mock` (mock AI อ่านคำตอบจากชื่อไฟล์ `p{P}_nh{NH}_nm{NM}_nv{NV}` ผ่าน NGINX 2 upstream) · Playwright Chromium headless 1280×800
- **วิธีรัน:** ทุก Test Case เริ่มจากล้างฐานข้อมูล (`POST /api/test/reset`) แล้วเปิด browser context ใหม่ที่อัดวิดีโอ ทำขั้นตอนผ่านหน้าเว็บจริง (login → ส่งภาพ → ดูผล / แก้ผล / รายงาน / telemetry / compare) ตรวจผลด้วย assert แล้วแปลงวิดีโอเป็น GIF

```bash
PLAYWRIGHT_PATH=/abs/node_modules/playwright BASE_URL=http://127.0.0.1:3431 node hw/test/e2e/tc_report.mjs            # TC-01..TC-39
PLAYWRIGHT_PATH=/abs/node_modules/playwright BASE_URL=http://127.0.0.1:3431 BUG_WEB=1 node hw/test/e2e/tc_report.mjs  # TC-40 (เว็บตั้ง BUG_MODE=1)
```

## สรุป

| รายการ | ค่า |
|---|---|
| Test Case ทั้งหมด | 40 |
| ผ่าน | 40 |
| ไม่ผ่าน | 0 |
| GIF | 40 ไฟล์ · ใหญ่สุด 2.98 MB · ยาวสุด 9.9 s · รวม 41.4 MB (10 fps · กว้าง 960 px) |

## ผลรายข้อ

| ID | Rule | Test Case | คาดหวัง | ผลจริง | ผล | GIF | หมายเหตุ |
|---|---|---|---|---|---|---|---|
| TC-01 | V1 | Login & submit 1 normal OK image (p3_nh0_nm0_nv0.jpg) | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-01-v1-login-submit-ok.gif) 0.84 MB · 4.5 s |  |
| TC-02 | R1 | NH=0 → OK | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-02-r1-nh0.gif) 0.96 MB · 4.2 s |  |
| TC-03 | R1 | NH=1 (boundary) → ALERT | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-03-r1-nh1.gif) 0.93 MB · 4.3 s |  |
| TC-04 | R1 | NH=2 → ALERT | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-04-r1-nh2.gif) 0.82 MB · 4.3 s |  |
| TC-05 | R2 | NM=0 → OK | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-05-r2-nm0.gif) 0.91 MB · 4.2 s |  |
| TC-06 | R2 | NM=1 (boundary) → WARN | `WARN` | `WARN` | ผ่าน | [GIF](../evidence/gif/TC-06-r2-nm1.gif) 0.83 MB · 4.3 s |  |
| TC-07 | R2 | NM=2 (boundary) → ALERT | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-07-r2-nm2.gif) 0.82 MB · 4.3 s |  |
| TC-08 | R2 | NM=3 → ALERT | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-08-r2-nm3.gif) 0.89 MB · 4.3 s |  |
| TC-09 | R3 | NV=1, P=4 (25%) → WARN | `WARN` | `WARN` | ผ่าน | [GIF](../evidence/gif/TC-09-r3-nv1-p4.gif) 0.92 MB · 4.3 s |  |
| TC-10 | R3 | NV=2, P=4 (50% boundary) → WARN | `WARN` | `WARN` | ผ่าน | [GIF](../evidence/gif/TC-10-r3-nv2-p4.gif) 0.94 MB · 4.3 s |  |
| TC-11 | R3 | NV=3, P=4 (75%) → ALERT | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-11-r3-nv3-p4.gif) 0.90 MB · 4.3 s |  |
| TC-12 | R4 | P=0 (boundary) → INVALID | `INVALID` | `INVALID` | ผ่าน | [GIF](../evidence/gif/TC-12-r4-p0.gif) 0.80 MB · 4.0 s |  |
| TC-13 | R4 | P=1 (boundary) → OK | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-13-r4-p1.gif) 0.79 MB · 4.1 s |  |
| TC-14 | R4 | P=15 (boundary) → OK | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-14-r4-p15.gif) 0.82 MB · 4.7 s |  |
| TC-15 | R4 | P=16 (boundary) → INVALID | `INVALID` | `INVALID` | ผ่าน | [GIF](../evidence/gif/TC-15-r4-p16.gif) 1.00 MB · 4.3 s |  |
| TC-16 | R4 | P=17 → INVALID | `INVALID` | `INVALID` | ผ่าน | [GIF](../evidence/gif/TC-16-r4-p17.gif) 0.98 MB · 4.7 s |  |
| TC-17 | G7 | R4 + R1 conflict (P=16, NH=1) → INVALID wins | `INVALID` | `INVALID` | ผ่าน | [GIF](../evidence/gif/TC-17-g7-invalid-over-alert.gif) 0.96 MB · 4.3 s |  |
| TC-18 | G7 | R1 + R2 conflict (NH=1, NM=1) → ALERT wins | `ALERT` | `ALERT` | ผ่าน | [GIF](../evidence/gif/TC-18-g7-alert-over-warn.gif) 0.84 MB · 4.3 s |  |
| TC-19 | G1 | Batch size 0 → 400 | `400` | `400` | ผ่าน | [GIF](../evidence/gif/TC-19-g1-batch-0.gif) 0.50 MB · 4.8 s | ปุ่มส่งถูกปิดเมื่อไม่มีไฟล์ · ยิง API ด้วย batch ว่างได้ 400 |
| TC-20 | G1 | Batch size 30 (boundary) → 201 | `201` | `201` | ผ่าน | [GIF](../evidence/gif/TC-20-g1-batch-30.gif) 1.83 MB · 6.7 s |  |
| TC-21 | G1 | Batch size 31 (boundary) → 400 | `400` | `400` | ผ่าน | [GIF](../evidence/gif/TC-21-g1-batch-31.gif) 0.87 MB · 3.4 s |  |
| TC-22 | G2 | File size > 5MB → 400 | `400` | `400` | ผ่าน | [GIF](../evidence/gif/TC-22-g2-file-over-5mb.gif) 1.02 MB · 5.9 s | 5 MiB + 1 byte → 400 · ทดสอบเพิ่ม 5 MiB พอดี → 201 |
| TC-23 | G3 | Urgent batch 5 images (boundary) → 201 | `201` | `201` | ผ่าน | [GIF](../evidence/gif/TC-23-g3-urgent-5.gif) 1.12 MB · 4.1 s |  |
| TC-24 | G3 | Urgent batch 6 images (boundary) → 400 | `400` | `400` | ผ่าน | [GIF](../evidence/gif/TC-24-g3-urgent-6.gif) 0.65 MB · 4.6 s |  |
| TC-25 | G4 | Urgent 4:1 scheduling fairness over normal queue | `4:1` | `4:1 (UUUUNUUUUNUUNNNNNNNN)` | ผ่าน | [GIF](../evidence/gif/TC-25-g4-urgent-4to1.gif) 2.98 MB · 9.9 s | ลำดับตาม `data-seq` = UUUUN UUUUN UU NNNNNNNN (ด่วน 10 · ปกติ 10) |
| TC-26 | G12 | Staff2 cannot view Staff1 items; Reviewer sees all | `Isolated` | `Isolated` | ผ่าน | [GIF](../evidence/gif/TC-26-g12-unit-isolation.gif) 1.38 MB · 7.2 s | staff2 เห็น 0 รายการ (UI และ API) · reviewer1 เห็น 2 |
| TC-27 | G8 | Reviewer override with reason = 10 chars (boundary) updates status + audit | `200` | `200` | ผ่าน | [GIF](../evidence/gif/TC-27-g8-override-reason-10.gif) 1.35 MB · 7.5 s | เหตุผล "ABCDEFGHIJ" (10 ตัว) → 200 · สถานะเปลี่ยนเป็น OK |
| TC-28 | G8 | Reviewer override with reason = 9 chars (boundary) rejected | `400` | `400` | ผ่าน | [GIF](../evidence/gif/TC-28-g8-override-reason-9.gif) 1.32 MB · 7.5 s | เหตุผล "ABCDEFGHI" (9 ตัว) → 400 |
| TC-29 | G10/G11 | Daily report OK rate < 90.0% highlighted red + CSV export | `Red + CSV` | `Red + CSV` | ผ่าน | [GIF](../evidence/gif/TC-29-g10-report-red-csv.gif) 1.15 MB · 7.6 s | U1 ok_rate 50.0 แถวแดง · CSV header ตรง G11 |
| TC-30 | G12 | Admin /telemetry visible only to admin1; both NGINX upstreams (`least_conn`) receive work | `200/403` | `200/403` | ผ่าน | [GIF](../evidence/gif/TC-30-g12-telemetry-admin-only.gif) 1.03 MB · 8.5 s | /api/telemetry: staff1 403 · reviewer1 403 · admin1 200 · upstream ทั้ง 2 ตัวมี count > 0 |
| TC-31 | R4 | P=2 (`p2_nh0_nm0_nv0`) → OK | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-31-r4-p2.gif) 0.87 MB · 4.2 s |  |
| TC-32 | FR-12 | ชื่อไฟล์ไม่ตรงรูปแบบ (`gate.jpg`) → ค่าตั้งต้น `p3_nh0_nm0_nv0` | `OK` | `OK` | ผ่าน | [GIF](../evidence/gif/TC-32-mock-default-name.gif) 0.84 MB · 4.2 s |  |
| TC-33 | G5 | `fail2_…` ล้มเหลว 2 ครั้ง ครั้งที่ 3 สำเร็จ | `OK/3` | `OK/3` | ผ่าน | [GIF](../evidence/gif/TC-33-g5-fail2-retry.gif) 1.05 MB · 5.4 s |  |
| TC-34 | G5 | `poison_…` ล้มเหลวครบ 3 ครั้ง → ERROR ไม่มีครั้งที่ 4 | `ERROR/3` | `ERROR/3` | ผ่าน | [GIF](../evidence/gif/TC-34-g5-poison-error.gif) 1.01 MB · 5.7 s |  |
| TC-35 | G6 | Dispatcher หยุด · คิวปกติ 200 รายการ แล้วส่งชุดปกติ 1 ภาพ → 429 `Retry-After: 60` · ชุดด่วน 1 ภาพยังรับ | `429/60 + urgent 201` | `429/60 + urgent 201` | ผ่าน | [GIF](../evidence/gif/TC-35-g6-queue-cap-429.gif) 1.14 MB · 7.8 s | คิวปกติ 200 (10 ชุด × 20 ผ่าน API) แล้วส่งผ่านหน้าเว็บ |
| TC-36 | G9 | หน่วยงานที่มีแต่ INVALID (ตัวหาร 0) → ok_rate `NA` ไม่แดง | `NA` | `NA` | ผ่าน | [GIF](../evidence/gif/TC-36-g9-ok-rate-na.gif) 0.95 MB · 7.5 s |  |
| TC-37 | G10 | OK 9 + WARN 1 = 90.0 (เท่ากับเกณฑ์) → ไม่แดง | `90.0 not red` | `90.0 not red` | ผ่าน | [GIF](../evidence/gif/TC-37-g10-exact-90-not-red.gif) 1.32 MB · 7.7 s |  |
| TC-38 | FR-11 | `build-stamp` มี tag ทุกหน้า (/login /submit /results /report /telemetry) และ `/api/health` = 200 | `stamp on 5 pages + health 200` | `stamp on 5 pages + health 200` | ผ่าน | [GIF](../evidence/gif/TC-38-fr11-build-stamp-health.gif) 0.97 MB · 9.0 s |  |
| TC-39 | FR-14 | หน้า `/compare` แสดงผลก่อน/หลังเทรนจริง (F1 NO-Hardhat 0.833 → 0.932 บน A10G) | `0.833 → 0.932` | `0.833 → 0.932` | ผ่าน | [GIF](../evidence/gif/TC-39-fr14-compare-real-training.gif) 1.13 MB · 5.7 s |  |
| TC-40 | FR-13 | เว็บตั้ง `BUG_MODE=1`: input ของ TC-15 (P=16) ต้องไม่ได้ INVALID → ชุดทดสอบจับบั๊กได้ | `detected` | `detected` | ผ่าน | [GIF](../evidence/gif/TC-40-fr13-bug-mode-detected.gif) 0.93 MB · 4.2 s | รันกับเว็บ `BUG_MODE=1` · P=16 ได้ผลที่ไม่ใช่ INVALID |

## ข้อที่ไม่ผ่าน

ไม่มี · ผ่านทุกข้อ (40/40) ในรอบสุดท้าย

## ประวัติการรันและการแก้แผน

1. **รอบแรก (30 ข้อ) · ผ่าน 29/30** · TC-27 ไม่ผ่าน จัดเป็น **แผนผิด**: แผนเดิมให้เหตุผลยาว ≥ 5 ตัวอักษรได้ 200 แต่ README ข้อ G8 กำหนด ≥ 10 ตัวอักษร เว็บตอบ 400 พร้อมข้อความ "เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร (G8)" ซึ่งถูกต้อง → แก้แผนแล้วรัน TC-27/28 ใหม่ผ่าน
2. **ตรวจแผนกับ Test Case ขั้นต่ำของโจทย์ข้อ 7 (หัวข้อ 9) และ Traceability** · ขาด TC-R4-3 (P=2) และ TC-MOCK-1 (`gate.jpg`) · G5 G6 G9 (NA) G10 (ค่าขอบ 90.0) ไม่มี Test Case · FR-11 FR-13 FR-14 ไม่มี Test Case → เพิ่ม TC-31..TC-40 และตาราง Traceability ใน `TEST-PLAN.md`
3. **รอบ 19 ธ.ค. ช่วงเช้า** · build เว็บใหม่แล้วรันครบ 40 ข้อ ผ่านทั้งหมด
4. **รอบภาพจริง (19 ธ.ค.)** · เปลี่ยนภาพทดสอบจาก PNG สีเทาเป็นภาพถ่ายหน้างานจริงจาก Dataset และให้ mock วาดกรอบตามตำแหน่งคนจริงจาก label (ป้าย `person: 0.73`) · รอบแรก TC-30 ไม่ผ่าน (upstream 0 / 10) เพราะ rebuild mock แล้ว NGINX ยังชี้ IP เดิม → restart NGINX (**สภาพแวดล้อม**) · รอบถัดมา TC-34 ไม่ผ่าน (`PROCESSING/1`) จัดเป็น **สคริปต์ผิด**: `rowsDone` นับสถานะ `FAILED` ระหว่าง retry ว่าเสร็จแล้ว → ให้ TC-33/34 รอจนครบ 3 ครั้ง
5. **รอบจำนวนคนตรงภาพ** · ตรวจ GIF แล้วพบว่า TC-07 ใช้ภาพที่มีคน 4 คนแต่ชื่อไฟล์กำหนด P=3 จึงมีคน 1 คนไม่มีกรอบ → เปลี่ยนภาพทดสอบเป็นภาพที่มีคนใน label **เท่ากับ P พอดี** (P = 0–4, 15–17) และ TC-07 ใช้ภาพคนงาน 3 คนที่ชัดกว่า (`site4`)
6. **รอบสุดท้าย** · รันครบ 40 ข้อ ผ่านทั้งหมด (ผลในตารางด้านบน)

| ID | แผนเดิม | แก้เป็น |
|---|---|---|
| TC-25 | Rule G3 | G4 (ลำดับด่วน : ปกติ = 4 : 1) |
| TC-26 | Rule G8 | G12 (staff เห็นเฉพาะหน่วยตัวเอง) |
| TC-27 | G9 · เหตุผล ≥ 5 ตัว → 200 | G8 · เหตุผล 10 ตัว (ค่าขอบ) → 200 และสถานะเปลี่ยน |
| TC-28 | G9 · เหตุผล < 5 ตัว → 400 | G8 · เหตุผล 9 ตัว (ค่าขอบ) → 400 |
| TC-30 | "NGINX upstream round-robin" | upstream ทั้ง 2 ตัว (`least_conn`) ได้รับงาน |
| เพิ่ม TC-31..TC-40 | — | Test Case ขั้นต่ำที่ขาด · G5 G6 G9 G10 · FR-11 FR-13 FR-14 |
| ทั้งแผน | ไม่มี Exit Criteria · ไม่มี Traceability | เพิ่ม Exit Criteria 4 ข้อ และตาราง Requirement → Test Case |

## Exit Criteria และข้อสรุป

ตาม Exit Criteria ใน [`TEST-PLAN.md`](TEST-PLAN.md#exit-criteria)

| เกณฑ์ | ค่าที่ได้ | ผ่าน |
|---|---|---|
| Test Case ที่จัดเป็น "เว็บผิด" = 0 ข้อ | 0 | ✅ |
| Test Case ของกฎ R1–R4 และ TC-MOCK-1 ผ่าน 100 % | 19/19 | ✅ |
| Test Case ทั้งหมดผ่าน ≥ 95 % | 40/40 = 100.0 % | ✅ |
| ทุกข้อที่ไม่ผ่านจัดสาเหตุแล้ว | ไม่มีข้อที่ไม่ผ่าน (รอบแรก TC-27 = แผนผิด แก้แล้ว) | ✅ |

**ข้อสรุป: ส่งมอบได้** ผ่านครบทุกเกณฑ์ ไม่พบข้อบกพร่องของเว็บ

## ข้อจำกัด

- รันกับ mock AI (`AI_MODE=mock`) เพื่อกำหนดค่า P/NH/NM/NV ได้แน่นอนทุกข้อ ผลกับโมเดลจริงบน GPU อยู่ใน `results/deploy/E2E.md` และ `evidence/gif/gpu-*.gif`
- ทุก TC ส่งภาพถ่ายหน้างานจริง 640×640 จาก Dataset ของโจทย์ (8 ภาพใน [`e2e/fixtures/`](e2e/fixtures/README.md) · ชื่อ `.jpg` ส่ง JPEG ชื่อ `.png` ส่ง PNG) · mock AI ให้จำนวนตามชื่อไฟล์ และวาดกรอบที่ตำแหน่งคนจริงจาก label ของภาพ (ป้าย `person: 0.68` แบบ detector)
- TC-40 ตรวจเฉพาะ BUG-02 (P=16) ว่าชุดทดสอบจับได้ · BUG-01 (R3) และ BUG-03 (G3) ถูกจับโดย TC-10 และ TC-24 ในโหมดเดียวกันตามตรรกะ แต่รอบนี้ไม่ได้รันซ้ำทั้งชุดในโหมดบั๊ก
