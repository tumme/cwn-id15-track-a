# Test Plan · SiteGate (Track A · Problem 07 · Examinee 15)

## 1. เป้าหมายและขอบเขต

ตรวจเว็บ SiteGate, NGINX และ mock AI บน Docker Compose ตาม `docs/REQUIREMENTS.md`, `docs/TEST-DATA.md`, `docs/DESIGN.md` และ `PROBLEM.md` ข้อ 7. รวม acceptance ของ FR-01…FR-17, BR G1–G12, R1–R4, การใช้งานจริงด้วย Playwright, API/security, NGINX failover และเกณฑ์ตัวเลข NFR. รายการนี้เป็นแผน: นอกจากการสำรวจที่บันทึกใน `CHARTERS.md`/`EXPLORATION.md` แล้ว TC ด้านล่างยังไม่ถือว่าผ่านจนกว่าจะรันและแนบผล.

## 2. สภาพทดสอบและข้อมูล

- โหมดจำลอง: `AI_MODE=mock`, `MOCK_DELAY_MS=200`, `ENABLE_TEST_API=1`, `BUG_MODE=0`; web ผ่านพอร์ตใน container 3430. ใน checkout นี้ใช้ host 3431 และ compat 3432 เพราะ 3430 ถูกใช้อยู่.
- เริ่ม: จาก `app/` รัน `WEB_PORT_COMPAT=3432 WEB_PORT=3431 docker compose up -d --build`; ตรวจ `docker compose ps` ให้ครบ 5 services healthy และ `GET /api/health` = 200 ภายใน 600 วินาที.
- ผู้ใช้จำลอง: `staff1` (U1), `staff2` (U2), `reviewer1`, `admin1`; รหัส `Hw-test-pass`. API test reset/dispatcher ต้องแนบ `X-Test-Key: hw-test-key`.
- ภาพ: ใช้ fixture จาก `docs/tools/verify_test_data.py --make-fixtures <test fixture dir>`; ชื่อไฟล์ตาม `docs/TEST-DATA.md`. ขนาดเพดานคือ 5,242,880 bytes. ห้ามนำชุด Test 82 ภาพหรือชุดลับไปใช้กับ training/เลือก checkpoint.
- ก่อนแต่ละกรณีที่ต้องการข้อมูลสะอาด เรียก `POST /api/test/reset`; รอรายการสุดท้ายจนสถานะ final. ปิด dispatcher เฉพาะกรณีลำดับคิว/เพดาน และเปิดคืนเมื่อจบ. ตรวจผลทั้ง DOM `data-*`, API, DB และ log ตามที่ระบุ.
- ใช้ `BUG_MODE=0` ใน acceptance หลัก. ชุดตรวจ mutation สำหรับ `BUG_MODE=1` แยกจาก acceptance และคาดให้กรณีขอบที่เลือกผิด (R3 เส้นเท่ากับ, R4 P=16, G3 urgent 5) แสดงความผิดพลาด เพื่อยืนยันตัวทดสอบไวต่อบั๊ก.

## 3. Numeric exit criteria

ถือว่าพร้อมส่งเมื่อครบทุกข้อด้านล่าง:

1. **Coverage:** มีอย่างน้อย 30 TCs; รัน acceptance ที่อยู่ในขอบเขตเว็บครบ 100%; ผ่าน 100% ของ TCs ที่เป็น release blocker; ทุก FR-01…FR-17 และ BR G1…G12 มี TC อย่างน้อยหนึ่งข้อใน traceability; minimum case ทั้ง 18 ข้อ R1–R4/PRI/MOCK จาก PROBLEM ถูกระบุครบ.
2. **Business rules:** R1–R4 และ G1–G12 ตรง expected ทุก boundary; batch ที่ถูกปฏิเสธเพิ่มรายการ 0; ไม่มี duplicate `seq`; G5 attempts อยู่ใน [1,3] และไม่มีคำขอครั้งที่ 4; G6 normal pending ไม่เกิน 200.
3. **Compose / performance:** 5/5 services healthy; `/api/health` HTTP 200 ภายใน 600 s; 30 ภาพที่ delay 200 ms จบทั้งหมดภายใน 60 s; `/results` แสดง 300/300 รายการโดยไม่แบ่งหน้า.
4. **Reliability:** failover mock ทำให้ 20/20 ภาพได้สถานะ final ที่ไม่ใช่ ERROR ภายใน 30 s หลังภาพสุดท้าย; ในการยิง 30 ภาพ mock ปกติทั้งสอง upstream มี count > 0; ทุกคำขอที่ไป upstream มี Bearer key และ metadata request id ที่ตรงกับ access log.
5. **Security / roles:** 0 unauthorized page/API actions สำเร็จ; 0 unauthorized NGINX requests ถูกส่งถึง upstream; ทุก role matrix ใน G12 ผ่าน; Test API เมื่อ key หาย/ผิดถูกปฏิเสธ.
6. **Evidence:** แนบ Playwright traces/screenshots หรือผล assert ต่อ TC, health/compose output, log snippets ที่ไม่มี secret, และ CSV/API capture ที่เทียบกับ DOM ได้. ห้ามใส่รหัสผ่าน, API key หรือ token จริงในหลักฐาน.

## 4. Test cases

ระดับ: P0 = release blocker, P1 = สำคัญ, P2 = robustness. `API` หมายถึงทดสอบ HTTP/DB; `UI` หมายถึง Playwright.

| ID | ระดับ / วิธี | ขั้นตอน / ข้อมูล | ผลที่คาด |
|---|---|---|---|
| TC-BOOT-01 | P0 API | เริ่ม compose ตามข้อ 2 แล้ววัดเวลาถึง health | 5 services healthy; `/api/health` 200 `{"status":"ok"}` ภายใน 600 s |
| TC-AUTH-01 | P0 UI | ไม่ login เปิด `/`; login `staff1` ด้วยรหัสถูก | redirect ไป `/login`, จากนั้น `/submit`; HttpOnly session; footer มี tag/mode/commit/UTC |
| TC-AUTH-02 | P1 UI | Login `staff1` ด้วยรหัสผิด | `login-error` ปรากฏ, ไม่มี session, protected page ยังเข้าไม่ได้ |
| TC-AUTH-03 | P0 UI/API | role matrix: staff1 `/submit`,`/results`; reviewer1 `/results`,`/report`; admin1 `/telemetry`; thử staff2 เข้าถึงผล U1 | แต่ละ role เข้าเฉพาะหน้าที่กำหนด; staff2 ไม่เห็น U1; unauthorized page redirect/403, API 401/403 และไม่มี side effect |
| TC-G1-01 | P0 UI/API | ส่ง batch ปกติ 0, 1, 2 ภาพ | 0 ถูกปฏิเสธและเพิ่ม 0 แถว; 1 และ 2 รับครบ |
| TC-G1-02 | P0 UI/API | ส่ง batch ปกติ 29, 30, 31 ภาพ | 29/30 รับครบ; 31 ปฏิเสธทั้งชุด เพิ่ม 0 แถว |
| TC-G2-01 | P0 API | JPG 5,242,879; 5,242,880; 5,242,881 bytes | สองขนาดแรกยอมรับ; ขนาดเกินปฏิเสธ |
| TC-G2-02 | P0 API | PNG magic bytes จริง และ JPG magic bytes จริง | ยอมรับทั้งคู่ |
| TC-G2-03 | P0 API | ชุดผสม valid JPG + text ตั้งนามสกุล `.jpg`; valid JPG bytes ตั้งนามสกุล `.gif`; valid + GIF | ปฏิเสธแต่ละชุดทั้งชุด; ไม่เหลือ row/blob (กรณีแรกแยกตรวจ magic bytes, กรณีสองแยกตรวจนามสกุล) |
| TC-G3-01 | P0 UI/API | ส่ง urgent 4, 5, 6 ภาพ | 4/5 รับและทุก row urgent=true; 6 ปฏิเสธทั้งชุด |
| TC-G4-01 | P0 API | pause dispatcher; ปกติ 10, urgent 5 แล้ว urgent 5; resume และอ่าน seq | เมื่อมี normal รอ urgent ไม่เกิน 4 ติดกัน; ลำดับตัวอย่าง u01–u04,n01,u05–u08,n02,u09–u10,n03…; seq ต่อเนื่องไม่ซ้ำ |
| TC-G4-02 | P1 API | pause แล้วส่งเฉพาะ urgent 10 ภาพ จากนั้น resume | เมื่อไม่มี normal รอ urgent ต่อเนื่องได้; FIFO ภายในกลุ่มเดียวกัน |
| TC-G5-01 | P0 API/UI | ส่งปกติ `ok.jpg`, `p5_nh1_nm0_nv0_fail2.jpg`, `poison.jpg` | ok final ปกติ attempts=1; fail2 สำเร็จครั้ง 3 attempts=3; poison ERROR attempts=3; log มี 3 request ของ poison ไม่มีครั้งที่ 4 |
| TC-G5-02 | P0 API | ส่ง poison ที่จบ ERROR ซ้ำเป็น batch ใหม่ | สร้าง item id ใหม่; เดิมยัง ERROR; attempt count ใหม่ไม่ปน |
| TC-G5-03 | P1 service/contract | จำลอง upstream timeout >60 s, connection refused และ HTTP 200 ที่ answer ขาด/นอกช่วง 0–999 | แต่ละกรณีนับเป็น failure; retry สูงสุดรวม 3 และจบ ERROR หากล้มเหลวครบ |
| TC-G6-01 | P0 API | pause; สร้าง P=199 normal pending แล้วส่ง n=1, n=1 | P+n=200 รับ; คิวรวม 200 |
| TC-G6-02 | P0 API | ที่ P=200 ส่ง n=1; จาก reset/case state ส่ง n=8,9,17 | ทุกชุด HTTP 429, เพิ่ม 0 rows; Retry-After ตามลำดับ 60, 60, 120, 180 s สำหรับ P+n = 201,208,209,217 |
| TC-G6-03 | P0 API | ที่ P=200 ส่ง urgent 5 ภาพ | รับ; normal pending ยังคง 200 |
| TC-R1-1 | P0 UI | upload `p5_nh0_nm0_nv0_r1a.jpg` | `OK` |
| TC-R1-2 | P0 UI | upload `p5_nh1_nm0_nv0_r1b.jpg` | `ALERT` |
| TC-R1-3 | P0 UI | upload `p5_nh2_nm0_nv0_r1c.jpg` | `ALERT` |
| TC-R2-1 | P0 UI | upload `p5_nh0_nm0_nv0_r2a.jpg` | `OK` |
| TC-R2-2 | P0 UI | upload `p5_nh0_nm1_nv0_r2b.jpg` | `WARN` |
| TC-R2-3 | P0 UI | upload `p5_nh0_nm2_nv0_r2c.jpg` | `ALERT` |
| TC-R2-4 | P0 UI | upload `p5_nh0_nm3_nv0_r2d.jpg` | `ALERT` |
| TC-R3-1 | P0 UI | upload `p4_nh0_nm0_nv1_r3a.jpg` (25%) | `WARN` |
| TC-R3-2 | P0 UI | upload `p4_nh0_nm0_nv2_r3b.jpg` (50%) | `WARN` (ขอบเท่ากับเส้น) |
| TC-R3-3 | P0 UI | upload `p4_nh0_nm0_nv3_r3c.jpg` (75%) | `ALERT` |
| TC-R4-1 | P0 UI | upload `p0_nh0_nm0_nv0_r4a.jpg` | `INVALID` |
| TC-R4-2 | P0 UI | upload `p1_nh0_nm0_nv0_r4b.jpg` | `OK` |
| TC-R4-3 | P0 UI | upload `p2_nh0_nm0_nv0_r4c.jpg` | `OK` |
| TC-R4-4 | P0 UI | upload `p15_nh0_nm0_nv0_r4d.jpg` | `OK` |
| TC-R4-5 | P0 UI | upload `p16_nh0_nm0_nv0_r4e.jpg` | `INVALID` (ขอบบน) |
| TC-R4-6 | P0 UI | upload `p17_nh0_nm0_nv0_r4f.jpg` | `INVALID` |
| TC-PRI-1 | P0 UI | `p16_nh1_nm0_nv0_pri1.jpg` | `INVALID` ชนะ R1 ALERT ตาม G7 |
| TC-MOCK-1 | P0 UI | ส่งชื่อ `gate.jpg` | fallback answer `p3_nh0_nm0_nv0`, status `OK` |
| TC-G7-02 | P1 UI | `p5_nh0_nm1_nv3_pri2.jpg` และ `p4_nh0_nm1_nv1_pri3.jpg` | ตามลำดับ `ALERT` และ `WARN` |
| TC-G7-03 | P1 UI | `p17_nh3_nm2_nv9_pri4.jpg`, `p5_nh1_nm1_nv0_pri5.jpg` | ตามลำดับ `INVALID` และ `ALERT` |
| TC-FR06-01 | P0 UI | reviewer ดูผลหลายไซต์; ตรวจ row attributes และ 300 rows | มีหนึ่ง `result-row` ต่อ item; attributes item/unit/urgent/status/original/seq/attempts/upstream/request-id ครบ; 300 rows แสดงในหน้าเดียว; newest first |
| TC-FR06-02 | P1 UI | filter สถานะและเปิดภาพ/overlay | จำนวน filter ตรงข้อมูล; raw boxes ที่ conf ≥ threshold วาดบนภาพ; P/NH/NM/NV แสดงตรง answer |
| TC-G8-01 | P0 UI | reviewer override ด้วยเหตุผล `เงาบังหัว` (9) และ `ผ่าน` (4) | ปฏิเสธทั้งคู่; status ไม่เปลี่ยนและ error แสดง |
| TC-G8-02 | P0 UI | reviewer override เหตุผล `เงาบังหมวก` (10), `คนยืนไกลมาก` (11), `  เงาบังหมวก  ` | ยอมรับ; trim ก่อนนับ code point; original status ไม่เปลี่ยน; audit มี before/after/user/time/reason |
| TC-G8-03 | P0 API | staff1/admin1 เรียก override API | 403; ไม่มีการแก้แถว/audit; staff ไม่มีปุ่ม `override-open` |
| TC-G9-01 | P0 API/UI | U1: 7 OK, 2 WARN, 1 ALERT, 2 INVALID, 1 ERROR | total=13; ok_rate=70.0; INVALID/ERROR ไม่นับ denominator |
| TC-G9-02 | P1 API/UI | จากกรณีก่อน override WARN 1 เป็น OK | rate 80.0; total คง 13; ใช้ final status |
| TC-G9-03 | P1 API/UI | U2 มี INVALID 1 + ERROR 1; ทดสอบ D=1, D=2 | D=0 ได้ NA/no red; 1 OK ได้ 100.0; 1 OK + 1 WARN ได้ 50.0 |
| TC-G9-04 | P1 API/UI | 1 OK/16 final และ 62 OK/69 final | ปัด half-up เป็น 6.3 และ 89.9 ตามลำดับ |
| TC-G9-05 | P1 API/UI | 188 OK/209 final และส่งเวลา 23:59:59/00:00:00 Asia/Bangkok | 89.952… แสดง 90.0; วันรายงานตรง Bangkok date ของเวลารับ |
| TC-G10-01 | P0 API/UI | 62 OK/69 (89.9), 9 OK/10 (90.0), 64 OK/71 (90.1) | สี red, none, none ตามลำดับ; เทียบ rate ที่ปัดแล้ว |
| TC-G11-01 | P0 UI/API | ดาวน์โหลด CSV จาก report หลัง TC-G9-01/02 | header `date,unit,total,ok,warn,alert,invalid,error,ok_rate`; แถวตรงกับ DOM และผล override |
| TC-G12-01 | P0 UI | staff1 ส่ง U1, staff2 เปิด `/results`; reviewer เปิดผล | staff2 ไม่เห็น U1; reviewer เห็นทั้ง U1/U2 |
| TC-G12-02 | P0 UI/API | admin1 เปิด `/submit`,`/results`,`/report` และเรียก batch submit; staff1 เปิด `/telemetry`,`/report` | redirect หรือ 403; API 403; ไม่มี side effect |
| TC-G12-03 | P0 UI | reviewer1 เปิด `/results`,`/report`,`/telemetry` | results/report อนุญาต; telemetry redirect/403 |
| TC-FR11-01 | P1 UI/API | ตรวจ `/api/health` และ footer ทุก role page | health schema ถูกต้อง; build stamp มี STUDENT_TAG, AI_MODE, short commit, UTC (GPU mode เพิ่ม instance id) |
| TC-FR13-01 | P0 API | เรียก reset/dispatcher ไม่มี key, key ผิด, key ถูก; เมื่อ `ENABLE_TEST_API=0` เรียกซ้ำ | ไม่มี/ผิด key ถูกปฏิเสธ; key ถูกอนุญาตเมื่อเปิด; ปิด flag แล้ว endpoint ปิด |
| TC-FR14-01 | P1 config/UI | รันชุด R3 เส้น 50%, R4 P=16, urgent 5 ด้วย BUG_MODE=0 และ 1 | mode 0 ถูก; mode 1 mutation ทำให้ทั้งสาม boundary ผิดตาม bug spec; ไม่มีคำใบ้ BUG บนหน้าเว็บ |
| TC-FR12-01 | P0 API | mock `fail2`, `poison`, fallback filename, suffix filename, delay | contract `/v1/detect` ตรง mock; poison 500 ทุกครั้ง; fail2 500 สองครั้งแล้ว 200; delay ต่อ request; suffix parse ได้ |
| TC-FR16-01 | P0 service | ส่ง request ไป NGINX ด้วย Bearer key ถูก/ไม่มี/ผิด | key ถูก proxy และตอบ schema raw/answer; ไม่มี/ผิดได้ 401 และไม่ถึง upstream; `X-Request-Id`, `X-Upstream` มีค่า |
| TC-LB-01 | P1 API/UI | ส่ง 30 ภาพเมื่อ mock ทั้งคู่ healthy; ตรวจ telemetry และ access log | ทั้ง 2 upstream count >0; log format 9 fields ตาม `hw` และ request id ตรง row |
| TC-FO-01 | P0 service/UI | หยุด `mock-ai-1`, รอ 10 s, ส่ง 20 ภาพ, รอผล | สถานะ final ไม่ใช่ ERROR ครบ 20 ภายใน 30 s; telemetry แสดง failed upstream down เมื่อเงื่อนไขครบ; nginx error log ระบุ failover |
| TC-FR04-01 | P0 API/DB | ส่งชุดปกติและ urgent; ตรวจ attempts, seq, X-Upstream/Request-Id และ pause/resume API | หนึ่ง request ต่อ item/attempt; seq เพิ่มทีละหนึ่งเฉพาะ pick แรก; headers บันทึกค่าจาก proxy; dispatcher pause/resume มีผล |
| TC-FR15-01 | P1 artifact audit | ตรวจ train artifacts โดยไม่รัน GPU: config, split, logs, weights/sha, predictions/COMPARE | 2,605 train/114 val, 10 classes, seed 2404432068, ≥10 epochs, baseline หลัง epoch 3, train ≤60 min, ไม่มี Test 82/ชุดลับ; metric files สอดคล้องกัน |
| TC-FR17-01 | P1 artifact audit | ตรวจ benchmark/loadgen output บน serving container | eval ใช้ชุดลับ 150 ตาม ORDER พร้อมกัน 4; loadgen N=1,2,4,8,16,32,48,64,96,128,192,256; warmup 10 s/measure 60 s; หยุด 2 ขั้นไม่ผ่าน; failover 90 s |
| TC-NFR01-01 | P1 benchmark | โหลด serving แต่ละระดับ N ตาม FR-17 | p95 ของ successful `latency_ms` ≤500 ms และ error rate <1% ต่อระดับที่ผ่าน |
| TC-NFR02-01 | P1 eval | ประเมิน 150 ภาพลับตาม ORDER เทียบ baseline | trained `f1_no_hardhat` ≥0.800 และดีขึ้นจาก baseline ≥0.050; report metric precision/recall/F1 3 decimals, status agreement 1 decimal |
| TC-NFR06-01 | P0 API/DB | ส่งหลายชุดพร้อมกันใกล้ P=200; รีสตาร์ท dispatcher; ทำ override ซ้ำ | atomic batches, G6 ไม่เกิน 200, seq unique/contiguous, ไม่มี PROCESSING ค้างหลัง recovery, audit append-only |
| TC-NFR08-01 | P1 UI/unit | ไล่ testid/data contract ของทุกหน้าและทดสอบ rules module แยก DB | ทุก required testid/data attr มี; rules unit-test ได้โดยไม่ต่อ DB; 300 result rows ไม่แบ่งหน้า |
| TC-NFR10-01 | P1 config | สลับ AI_MODE/base URL/key/host port ผ่าน env; ทดสอบเวลาเครื่อง UTC กับ report Bangkok | เปลี่ยนค่าด้วย env ไม่แก้ code; report ยึด Asia/Bangkok; host web port ปรับได้ |

หมายเหตุ NFR-03/04/05/06/07/08/09/10 บางส่วนถูกแยกไป service/artifact audit เพราะไม่ใช่ Playwright UI อย่างเดียว. หลักฐานของกรณีเหล่านี้ต้องอยู่ใน repository results/evidence ตามแผนการบ้าน.

## 5. Traceability matrix

| Requirement | Test case IDs | Coverage |
|---|---|---|
| FR-01 Authentication | TC-AUTH-01, TC-AUTH-02 | login success/failure, session |
| FR-02 Batch submission | TC-G1-01/02, TC-G2-01/02/03, TC-G3-01, TC-G6-01/02/03 | atomic form/API acceptance/rejection |
| FR-03 Outbox | TC-G1-01/02, TC-FR04-01, TC-NFR06-01 | row fields, queue, batch atomicity |
| FR-04 Dispatcher | TC-G4-01/02, TC-G5-01/03, TC-FR04-01 | priority, retries, pause/resume, seq |
| FR-05 Answer/status | TC-G5-03, TC-R1-1…3, TC-R2-1…4, TC-R3-1…3, TC-R4-1…6, TC-G7-02/03 | schema validation and shared rules |
| FR-06 Results | TC-FR06-01/02, TC-G12-01 | all rows/attributes/filter/image/role |
| FR-07 Override | TC-G8-01/02/03 | validation, audit, role |
| FR-08 Report | TC-G9-01…05, TC-G10-01, TC-G11-01 | daily totals/rates/red/CSV |
| FR-09 Telemetry | TC-AUTH-03, TC-G6-01/03, TC-LB-01, TC-FO-01 | pending/upstream state/count |
| FR-10 Access control | TC-AUTH-03, TC-G8-03, TC-G12-01…03 | role matrix/page/API |
| FR-11 Health/build stamp | TC-BOOT-01, TC-FR11-01 | health endpoint and page stamp |
| FR-12 Mock mode | TC-FR12-01, TC-MOCK-1, TC-LB-01 | name parsing, error modes, two mocks |
| FR-13 Test API | TC-FR13-01 | key and feature flag |
| FR-14 Bug mode | TC-FR14-01 | three chosen edge mutations |
| FR-15 Training | TC-FR15-01, TC-NFR02-01 | data, training config and eval artifact audit |
| FR-16 Serving | TC-FR16-01, TC-LB-01, TC-FO-01 | NGINX auth, response, balancing/failover |
| FR-17 Eval/loadgen | TC-FR17-01, TC-NFR01-01, TC-NFR02-01 | required request order/concurrency/SLO |
| BR G1 | TC-G1-01/02 | 0/1/2 and 29/30/31 |
| BR G2 | TC-G2-01/02/03 | byte boundaries, magic, atomic reject |
| BR G3 | TC-G3-01, TC-FR14-01 | 4/5/6 and mutation edge |
| BR G4 | TC-G4-01/02 | 3/4/5 streak semantics, no normal waiting |
| BR G5 | TC-G5-01/02/03 | retry count, ERROR, retry new item, failure types |
| BR G6 | TC-G6-01/02/03, TC-NFR06-01 | 199/200/201, Retry-After steps, urgent bypass, concurrent atomic count |
| BR G7 | TC-PRI-1, TC-G7-02/03 | all key precedence combinations |
| BR G8 | TC-G8-01/02/03 | 9/10/11, trim, role and audit |
| BR G9 | TC-G9-01…05 | denominator, overrides, half-up, timezone |
| BR G10 | TC-G10-01 | 89.9/90.0/90.1 red boundary |
| BR G11 | TC-G11-01 | CSV schema and reconciliation |
| BR G12 | TC-AUTH-03, TC-G8-03, TC-G12-01…03 | staff/reviewer/admin access |
| R1 | TC-R1-1…3 | NH 0/1/2 |
| R2 | TC-R2-1…4 | NM 0/1/2/3 |
| R3 | TC-R3-1…3 | 25%/50%/75% |
| R4 | TC-R4-1…6 | P 0/1/2/15/16/17 |
| PROBLEM minimum 18 | TC-R1-1…3, TC-R2-1…4, TC-R3-1…3, TC-R4-1…6, TC-PRI-1, TC-MOCK-1 | 18/18 cases explicitly present |

## 6. Execution record

Exploration evidence: see `test/CHARTERS.md` and `test/EXPLORATION.md`. Stack startup and smoke navigation were completed on 2026-12-19. Full acceptance run and collected GIF evidence remain pending; update this section with per-TC pass/fail, run timestamp, commit, browser version, and evidence path after execution.
