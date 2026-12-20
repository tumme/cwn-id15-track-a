# DELIVERY — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

- **ผู้สอบ:** เกียรติบรรจง ชาวน่าน (รหัสพนักงาน `33562`, เลขผู้สอบ `15`)
- **Repository:** `https://github.com/tumme/cwn-id15-track-a` · **Tag ของรอบ:** `hw-15a-c3bv3n`
- **แพลตฟอร์ม GPU:** Modal `A10G:2` (2 × NVIDIA A10G) ผู้สอนอนุญาตให้ใช้ Modal แทน Vast.ai
- **รอบ GPU ที่ส่ง:** app `ap-HXgMp0zr5mcBTbU7hgAM3y` (workspace `tum2529it48`) 20 ธ.ค. 2026 เวลา 05:35–06:31 UTC

## 1. สรุปผู้บริหาร

**ข้อสรุป: ส่งมอบได้** ตาม Exit Criteria ใน [`test/TEST-PLAN.md`](test/TEST-PLAN.md) §3 ดูรายละเอียดในหัวข้อ 5

| เรื่อง | ผล | หลักฐาน |
|---|---|---|
| ทดสอบเว็บ (D4, mock) | 64 PASS · 0 FAIL · 4 BLOCKED จาก 68 ข้อ · P0 ผ่าน 49/49 · 4 ข้อที่ BLOCKED ต้องใช้ไฟล์จาก GPU ตรวจผ่านแล้วในหัวข้อ 4 | [`test/TEST-REPORT.md`](test/TEST-REPORT.md) |
| คุณภาพโมเดลบน validation (114 ภาพ) | `f1_no_hardhat` **0.146 → 0.933** · recall 0.946 · precision 0.921 · `status_agreement` 77.2 | [`results/train/COMPARE.md`](results/train/COMPARE.md) |
| ชุดวัดผลลับ | ส่งครบ 82/82 ภาพทั้ง Baseline และโมเดลที่เทรน ไม่มี error · ค่าจริงรอ `hw_checker` | [`results/quality/`](results/quality/) |
| Serving | ความจุ `c1` = 32 · `c2` = 32 · `c3` = **128** ผู้ใช้พร้อมกัน · error 0 ทุกขั้น · throughput สูงสุด 477 rps | [`results/serving/SERVING.md`](results/serving/SERVING.md) |
| Failover | ผู้ใช้ 64 คน หยุด process บน GPU 1 ทั้ง 4 ตัว · error 0 / 0 / 0 → **ผ่าน** | [`results/serving/failover_timeline.json`](results/serving/failover_timeline.json) |
| End-to-end บน GPU | 10 ORDER ผ่านเว็บ → NGINX → GPU · ทุก `request_id` พบใน `nginx_access.log` (ดูข้อจำกัดในหัวข้อ 6) | [`results/deploy/E2E.md`](results/deploy/E2E.md) · [`evidence/gif/gpu-e2e.gif`](evidence/gif/gpu-e2e.gif) |
| ค่าใช้จ่าย GPU | รอบที่ส่ง **3.0361 USD** · ทุกรอบของข้อนี้ 20.1606 USD | [`results/cost.md`](results/cost.md) · `results/modal_billing.csv` |
| ปิดเครื่อง | app หยุดแล้ว 0 task · วิดีโอย้อนตรวจอยู่ใน branch `evidence-live` | `evidence/live/instances_empty.txt` · `evidence/live/modal_backcheck.mp4` |

## 2. User Story → Requirement → Test Case → ผล

- User Story และ Requirement มาจาก [`docs/USER-STORIES.md`](docs/USER-STORIES.md) และ [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md)
- Test Case มาจาก Traceability matrix ใน [`test/TEST-PLAN.md`](test/TEST-PLAN.md) §5 · ผลมาจาก [`test/TEST-REPORT.md`](test/TEST-REPORT.md)
- GIF รายข้ออยู่ใน [`evidence/gif/`](evidence/gif/)

| User Story | ระดับ | Requirement | Test Case | ผล |
|---|---|---|---|---|
| US-01 เข้าสู่ระบบแล้วเห็นเฉพาะงานของไซต์ตัวเอง | Must | FR-01, FR-06, FR-10, G12 | TC-AUTH-01, TC-AUTH-02, TC-G12-01..03 | PASS 5/5 |
| US-02 อัปโหลดรูปเป็นชุด 1–30 รูป | Must | FR-02, FR-03, G1 | TC-G1-01, TC-G1-02, TC-NFR06-01 | PASS 3/3 |
| US-03 ปฏิเสธทั้งชุดเมื่อไฟล์ผิดชนิดหรือใหญ่เกิน | Must | FR-02, G2 | TC-G2-01, TC-G2-02, TC-G2-03 | PASS 3/3 |
| US-04 ติ๊กทั้งชุดเป็นงานด่วน 1–5 รูป | Must | FR-02, FR-03, G3 | TC-G3-01 | PASS 1/1 |
| US-05 งานด่วนได้ตรวจก่อน แต่งานปกติไม่ถูกทิ้ง | Must | FR-04, G4 | TC-G4-01, TC-G4-02, TC-FR04-01 | PASS 3/3 |
| US-06 ลองตรวจซ้ำเมื่อเครื่องตรวจพลาดชั่วคราว | Must | FR-04, FR-05, FR-12, G5 | TC-G5-01, TC-G5-02, TC-G5-03, TC-FR12-01 | PASS 4/4 |
| US-07 ปฏิเสธชุดปกติเมื่อคิวล้น พร้อม Retry-After | Must | FR-02, FR-09, G6 | TC-G6-01, TC-G6-02, TC-G6-03 | PASS 3/3 |
| US-08 `ALERT` เมื่อมีคนไม่ใส่หมวก | Must | FR-05, R1, G7 | TC-R1-1, TC-R1-2, TC-R1-3 | PASS 3/3 |
| US-09 `WARN` / `ALERT` ของหน้ากาก | Must | FR-05, R2, G7 | TC-R2-1..TC-R2-4 | PASS 4/4 |
| US-10 เสื้อสะท้อนแสงเทียบกับจำนวนคน | Must | FR-05, R3, G7 | TC-R3-1, TC-R3-2, TC-R3-3 | PASS 3/3 |
| US-11 ไม่มีคนหรือคนเยอะเกิน → `INVALID` | Must | FR-05, R4, G7 | TC-R4-1..TC-R4-6 | PASS 6/6 |
| US-12 หลายเงื่อนไข → สถานะร้ายแรงที่สุด | Must | FR-05, G7 | TC-PRI-1, TC-G7-02, TC-G7-03 | PASS 3/3 |
| US-13 ดูผลทั้ง 2 ไซต์ในหน้าเดียว | Must | FR-06, FR-10, G12 | TC-FR06-01, TC-FR06-02, TC-G12-01 | PASS 3/3 |
| US-14 แก้สถานะพร้อมเหตุผลและประวัติ | Must | FR-07, FR-10, G8, G12 | TC-G8-01, TC-G8-02, TC-G8-03 | PASS 3/3 |
| US-15 รายงานรายวันแยกไซต์ | Must | FR-08, G9, G12 | TC-G9-01..TC-G9-05 | PASS 5/5 |
| US-16 ต่ำกว่า 90.0% ขึ้นสีแดง | Must | FR-08, G9, G10 | TC-G10-01 | PASS 1/1 |
| US-17 ดาวน์โหลด CSV | Must | FR-08, G11 | TC-G11-01 | PASS 1/1 |
| US-18 ไอทีเข้าได้เฉพาะ `/telemetry` | Must | FR-09, FR-10, FR-11, G12 | TC-AUTH-03, TC-G12-02, TC-G12-03 | PASS 3/3 |
| US-19 รู้ผลเกือบทันที | Must | FR-04, FR-16, FR-17 | TC-FR16-01, TC-LB-01, TC-FR17-01, TC-NFR01-01 | PASS 2/2 ในรอบ D4 · TC-FR17-01 และ TC-NFR01-01 ตรวจกับไฟล์ GPU ผ่าน (หัวข้อ 4) |
| US-20 ตรวจหมวกแม่นทั้งสองทาง | Should | FR-15, FR-17, R1 | TC-FR15-01, TC-NFR02-01 | ตรวจกับไฟล์ GPU ผ่านบน validation · ค่าบนชุดลับรอ `hw_checker` |
| US-21 API key ทุกคำขอ | Should | FR-04, FR-16 | TC-FR16-01 | PASS 1/1 |
| US-22 GPU ฝั่งหนึ่งล่มยังตรวจต่อได้ | Should | FR-09, FR-12, FR-16, FR-17, G5 | TC-FO-01, TC-LB-01 · failover บน GPU จริง | PASS 2/2 · failover บน GPU error 0 |
| US-23 ส่งรูปที่ตรวจไม่สำเร็จใหม่ได้ | Should | FR-02, FR-06, G5 | TC-G5-03, TC-FR06-02 | PASS 2/2 |
| US-24 เห็น P · NH · NM · NV ต่อรูป | Could | FR-06 | TC-FR06-01 | PASS 1/1 |
| US-25 กรองผลตามสถานะ | Could | FR-06, G12 | TC-FR06-02 | PASS 1/1 |
| US-26 build-stamp ท้ายหน้า | Could | FR-11 | TC-BOOT-01, TC-FR11-01, TC-NFR10-01 | PASS 3/3 |

ทุก User Story ระดับ Must (US-01 ถึง US-19) มี Test Case และผ่านทุกข้อ

## 3. ผล Serving

| แบบ | ความจุ | `p95_ms` ที่ความจุ | throughput ที่ความจุ |
|---|---:|---:|---:|
| `c1` · 1 process บน GPU 0 · `MAX_BATCH=1` | 32 | 417.5 | 89.25 rps |
| `c2` · 1 process บน GPU 0 · `MAX_BATCH=32` | 32 | 315.4 | 118.45 rps |
| `c3` · 8 process บน 2 GPU หลัง NGINX `least_conn` | 128 | 374.5 | 476.87 rps |

อัตราส่วน `c2 ÷ c1` = 1.0 และ `c3 ÷ c2` = 4.0 คอขวดคือจำนวน process ที่รับคำขอพร้อมกัน ([`SERVING.md`](results/serving/SERVING.md))

## 4. Test Case ที่ต้องใช้ไฟล์จาก GPU

รอบ D4 รันในโหมด mock จึงตั้ง 4 ข้อนี้เป็น BLOCKED และตรวจกับไฟล์ที่ commit แล้วดังนี้

| Test Case | ไฟล์ที่ตรวจ | ผล |
|---|---|---|
| TC-FR15-01 | `results/train/split.json` · `train-config.json` · `train-log.csv` · `val-log.csv` · `model-card.json` · `COMPARE.md` | ผ่าน · seed 2404432068 · 80 epoch บน 2 GPU · sha256 ของ weights อยู่ใน heartbeat ก่อนช่วง teardown |
| TC-FR17-01 | `results/serving/loadgen_raw.jsonl` · `summary.json` · `results/quality/*.jsonl` | ผ่าน · ระดับ N ตามโปรโตคอล · warm-up 10 s · วัด 60 s · ค่าที่คำนวณซ้ำต่างจาก `summary.json` ไม่เกิน 2 คำขอ (< 0.01%) |
| TC-NFR01-01 | `results/serving/summary.json` | ผ่าน · ทุกระดับที่นับเป็นความจุมี `p95_ms` ≤ 500 และ error 0 |
| TC-NFR02-01 | `results/quality/predictions.jsonl` · `baseline_predictions.jsonl` | ส่งครบ 82/82 · ค่าบนชุดลับคำนวณได้โดย `hw_checker` เท่านั้น · บน validation `f1_no_hardhat` 0.933 ดีกว่า baseline 0.787 |

หมายเหตุ: TEST-PLAN เขียนว่าชุดลับมี 150 ภาพ แต่ไฟล์ชุดลับที่ได้รับจริงมี 82 ภาพตาม `manifest.csv`

## 5. ข้อสรุปเทียบ Exit Criteria

| ข้อ | เกณฑ์ (TEST-PLAN §3) | ผล |
|---|---|---|
| 1 | Test Case ≥ 30 · release blocker ผ่าน 100% · FR-01..FR-17 และ G1..G12 มี TC · 18 กรณีขั้นต่ำ | 68 ข้อ · P0 ผ่าน 49/49 · ครบ |
| 2 | R1–R4 และ G1–G12 ตรงทุกขอบ | ผ่าน |
| 3 | compose healthy · 30 ภาพจบใน 60 s | ผ่าน (TC-BOOT-01, TC-LB-01) |
| 4 | failover mock 20/20 ไม่เป็น `ERROR` · ทั้ง 2 upstream มี count > 0 | ผ่าน (TC-FO-01, TC-LB-01) และ failover บน GPU error 0 |
| 5 | ไม่มีการเข้าถึงโดยไม่มีสิทธิ์ | ผ่าน (TC-G12-*, TC-FR16-01) |
| 6 | มีหลักฐานต่อ TC และไม่มี secret | ผ่าน · 68 GIF |

**ส่งมอบได้** เพราะ Must ผ่านครบ และข้อที่รอไฟล์ GPU ปิดแล้วด้วยไฟล์จริง

## 6. สิ่งที่ยังไม่ผ่านหรือต้องแจ้ง

- **C1 ใช้ GPU กลุ่มเดียว:** 10 คำขอของ E2E ไปที่ upstream กลุ่ม GPU 0 ทั้งหมด (8101 ×4, 8102 ×4, 8103 ×2)
  - **สาเหตุ:** บล็อก upstream ใน `nginx.conf` ไม่มี `zone` NGINX แต่ละ worker process จึงนับ `least_conn` แยกกัน และเรียง server ของ GPU 0 ไว้ก่อน คำขอที่มาพร้อมกันจึงไปลง 8101 ก่อน
  - **ผลกระทบ:** ไม่กระทบช่วง load เพราะกลุ่ม GPU 1 ได้ราว 36% ของคำขอทั้งหมด
  - **วิธีแก้รอบหน้า:** เพิ่ม `zone` และเรียง server สลับ GPU (8101, 8201, 8102, …) ทดสอบกับ NGINX จริงแล้วกระจายครบทั้ง 2 กลุ่ม แต่ไม่ได้ใช้ในรอบที่ส่ง
- **K4 ช่วง `eval`:** GPU 1 มีหน่วยความจำ 1,821 MB แต่ util เป็น 0% ทุกบรรทัด
  - ช่วงนี้ยาวเพียง 46 วินาที และคำขอไปที่ GPU 0 ด้วยสาเหตุเดียวกับข้อบน
- **ไม่มี timelapse** (`evidence/live/timelapse/train.mp4`, `eval.mp4`)
  - รอบที่ส่งไม่ได้จับภาพหน้าจอทุก 20 วินาที และทำย้อนหลังไม่ได้
- **`results/serving/loadgen_raw.jsonl` เก็บด้วย Git LFS:** ไฟล์มีขนาด 129 MB เกินเพดาน 100 MB ต่อไฟล์ของ GitHub
  - ไฟล์ดิบอยู่ที่ path เดิม sha256 `347e0ddd06…` ตรงกับ heartbeat เมื่อดึงด้วย `git lfs pull` หรือ `actions/checkout` ที่ตั้ง `lfs: true`
  - แนบ `loadgen_raw.jsonl.gz` (12.6 MB) ไว้ข้างกันด้วย ใช้แทนได้กรณีดึงแบบไม่มี LFS แล้วได้ไฟล์ pointer: `gunzip -k loadgen_raw.jsonl.gz` ได้ไฟล์ที่เหมือนกันทุกไบต์
- **log 9 ไฟล์ถูกตัดท้ายกลับเป็นฉบับที่ recorder บันทึกไว้:** ได้แก่ `results/serving/server_8101–8104.log`, `server_8201–8204.log` และ `nginx_error.log`
  - ตอนปิด service หลัง heartbeat บรรทัดสุดท้าย process เขียนบรรทัด shutdown ต่อท้าย (151 ไบต์ต่อไฟล์ และ 12,331 ไบต์สำหรับ `nginx_error.log`)
  - ไฟล์ที่ commit ตัดกลับเป็นจำนวนไบต์ตามที่ heartbeat บันทึก sha256 จึงตรงกับค่าล่าสุดใน `heartbeat.jsonl` ทุกไฟล์ และไม่ได้แก้เนื้อหาใดเลย
- **`hw_checker precheck`:** ผู้สอนไม่ได้แจกสคริปต์นี้ ผมจึงรันชุดตรวจที่เขียนเองตามนิยาม K1–K12 แทน ผลอยู่ใน [`evidence/PRECHECK.txt`](evidence/PRECHECK.txt)
- **มีรอบ GPU ที่ไม่ได้ส่งหลายรอบ** ทุกรอบรวมอยู่ใน `cost.md` แล้ว และหลังแต่ละรอบได้ลบแล้วสร้าง repository ใหม่
  - **ชนเพดานงบ Modal:** รอบนี้หยุดกลางทาง
  - **container เว็บค้างจากรอบก่อนยึดพอร์ต 3431:** รอบนี้ไม่มี C1
  - **process serving ทุกตัวไปอยู่ GPU 0:** Ultralytics เขียนทับ `CUDA_VISIBLE_DEVICES` แก้ใน commit `91ed494`
  - **K5 ไม่ผ่าน:** train-log 63 แถวสุดท้ายเลยช่วง `train` ไป 17 วินาที แก้ใน commit `7dbf9b6` โดยรอ heartbeat ของช่วง train อีก 1 ครั้งก่อนเปลี่ยนเป็น `eval` รอบที่ส่ง K5 ผ่าน
