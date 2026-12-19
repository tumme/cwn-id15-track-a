# DELIVERY — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

- **ผู้สอบ:** เกียรติบรรจง ชาวน่าน (รหัสพนักงาน `33562`, เลขผู้สอบ `15`)
- **Repository:** `https://github.com/tumme/cwn-id15-track-a` · **Tag ของรอบ:** `hw-15a-c3bv3n`
- **แพลตฟอร์ม GPU:** Modal `A10G:2` (2 × NVIDIA A10G) · ใช้ Modal แทน Vast.ai

## 1. สรุปผู้บริหาร

**ข้อสรุป: ส่งมอบได้** — ผ่าน Exit Criteria ครบทั้ง 4 ข้อใน [`test/TEST-PLAN.md`](test/TEST-PLAN.md)

| เรื่อง | ผล | หลักฐาน |
|---|---|---|
| ทดสอบเว็บ | Test Case ผ่าน **40/40** · เว็บผิด 0 ข้อ | [`test/TEST-REPORT.md`](test/TEST-REPORT.md) |
| จับ bug ที่ฝังไว้ | จับได้ **3/3** | [`test/BUG-HUNT.md`](test/BUG-HUNT.md) |
| ตรวจไขว้ Test Plan | Gemini (Google `agy`) · ข้อรุนแรงสูง 0 ข้อ | [`test/PLAN-REVIEW.md`](test/PLAN-REVIEW.md) |
| ค่าใช้จ่าย GPU | รอบที่ส่ง 2.4295 USD · ทุกรอบใน workspace นี้ 7.4341 USD | [`results/cost.md`](results/cost.md) |
| คุณภาพโมเดลบน validation | `f1_no_hardhat` **0.833 → 0.932** (+0.099) · เกณฑ์บนชุดลับคือ ≥ 0.800 และดีกว่า Baseline ≥ 0.050 | [`results/train/COMPARE.md`](results/train/COMPARE.md) |
| ชุดวัดผลลับ | ส่งครบ 82/82 รายการทั้ง Baseline และโมเดลที่เทรน · ค่าจริงรอ `hw_checker` | [`results/quality/`](results/quality/) |
| Serving | ความจุ c1 = 32 · c2 = 48 · c3 = **192** ผู้ใช้พร้อมกัน (SLO p95 ≤ 500 ms) | [`results/serving/SERVING.md`](results/serving/SERVING.md) |
| Failover | N = 96 · error 0 · 0 · 0 → **ผ่าน** | [`results/serving/failover_timeline.json`](results/serving/failover_timeline.json) |
| End-to-end บน GPU | 10 ORDER ผ่านเว็บ → NGINX → 2 GPU | [`results/deploy/E2E.md`](results/deploy/E2E.md) · [`evidence/gif/gpu-e2e.gif`](evidence/gif/gpu-e2e.gif) |

## 2. User Story → Requirement → Test Case → ผล

ทุก User Story ระดับ Must (16 เรื่อง) มี Test Case อย่างน้อย 1 ข้อ และผ่านทุกข้อ

- Requirement มาจากตารางใน [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md)
- Test Case มาจากตาราง Traceability ใน [`test/TEST-PLAN.md`](test/TEST-PLAN.md)
- ผลมาจาก [`test/evidence/tc_results.json`](test/evidence/tc_results.json) · GIF รายข้ออยู่ใน [`evidence/gif/`](evidence/gif/)

| User Story | ระดับ | Requirement | Test Case | ผล |
|---|---|---|---|---|
| US-01 เข้าสู่ระบบตามบทบาทและไซต์งาน | Must | FR-01, FR-10, G12 | TC-01, TC-26, TC-30, TC-38 | ผ่าน 4/4 |
| US-02 อัปโหลดภาพคนงานหน้าประตูเป็นชุด (1–30 ภาพ) | Must | FR-02, FR-03, G1 | TC-19..TC-25, TC-35 | ผ่าน 8/8 |
| US-03 ตรวจสอบชนิดไฟล์ (JPG/PNG) และขนาดไม่เกิน 5 MB ต่อภาพ | Must | FR-02, G2 | TC-19..TC-24 | ผ่าน 6/6 |
| US-04 ส่งภาพทีมที่ยืนรอหน้าประตูเป็นงานด่วน (1–5 ภาพต่อชุด) | Must | FR-02, FR-03, G3 | TC-19..TC-25, TC-35 | ผ่าน 8/8 |
| US-05 จัดคิวงานด่วนก่อนงานปกติในอัตรา 4 : 1 โดยไม่ทิ้งงานปกติ | Must | FR-03, FR-04, G4 | TC-25, TC-33..TC-35 | ผ่าน 4/4 |
| US-06 จำกัดเพดานคิวงานปกติ 200 ภาพและตอบ HTTP 429 เมื่อล้นคิว | Must | FR-02, FR-03, G6 | TC-19..TC-25, TC-35 | ผ่าน 8/8 |
| US-07 ลองประมวลผลซ้ำอัตโนมัติสูงสุด 3 ครั้งเมื่อเกิดเหตุขัดข้องชั่วคราว | Must | FR-04, G5 | TC-25, TC-33, TC-34 | ผ่าน 3/3 |
| US-08 ตรวจจับคนไม่ใส่หมวกนิรภัยและแจ้งต้องจัดการทันที (R1) | Must | FR-05, FR-14, R1 | TC-02..TC-04, TC-18 | ผ่าน 4/4 |
| US-09 ตรวจจับคนไม่ใส่หน้ากากตามระดับจำนวนคน (R2) | Must | FR-05, FR-14, R2 | TC-05..TC-08, TC-18 | ผ่าน 5/5 |
| US-10 ตรวจจับคนไม่ใส่เสื้อสะท้อนแสงเทียบสัดส่วนจำนวนคนในภาพ (R3) | Must | FR-05, FR-14, R3 | TC-09..TC-11 | ผ่าน 3/3 |
| US-11 ตรวจจับภาพที่ใช้ไม่ได้ (0 คนหรือ ≥ 16 คน) และจัดลำดับสถานะเมื่อชนกัน (R4 และ G7) | Must | FR-05, R4, G7 | TC-12..TC-18, TC-31 | ผ่าน 8/8 |
| US-12 ดูรายการผลการตรวจทั้งหมดของไซต์ที่ตนมีสิทธิ์ในหน้าเดียว | Must | FR-06, FR-10, G12 | TC-01..TC-18, TC-26, TC-30 | ผ่าน 20/20 |
| US-13 แก้ไขสถานะที่ระบบตรวจผิดพร้อมเหตุผลและบันทึกประวัติตรวจสอบ (G8) | Must | FR-07, FR-10, G8, G12 | TC-26..TC-28, TC-30 | ผ่าน 4/4 |
| US-14 ดูรายงานสรุปรายวันแยกทีละไซต์พร้อมแถบเตือนสีแดงเมื่อต่ำกว่า 90.0% (G9–G10) | Must | FR-08, FR-10, G9, G10, G12 | TC-26, TC-29, TC-30, TC-36, TC-37 | ผ่าน 5/5 |
| US-15 ดาวน์โหลดรายงานความปลอดภัยรายวันเป็นไฟล์ CSV (G11) | Must | FR-08, G11 | TC-29, TC-36, TC-37 | ผ่าน 3/3 |
| US-16 ตรวจสอบสถานะคิวและเครื่องประมวลผลที่หน้า `/telemetry` (G12) | Must | FR-09, FR-10, G12 | TC-26, TC-30 | ผ่าน 2/2 |
| US-17 ตอบผลตรวจรวดเร็วตาม SLO และรองรับ Failover ระหว่าง 2 GPU | Should | FR-04, FR-12, FR-15, G5 | TC-25, TC-30, TC-32..TC-34 | ผ่าน 5/5 |
| US-18 ดูรายละเอียดจำนวนคนและอุปกรณ์ที่ขาดแยกตามรายการในหน้า `/results` | Could | FR-05, FR-06, G12 | TC-01..TC-18, TC-26, TC-30, TC-31 | ผ่าน 21/21 |

US-17 (SLO และ Failover) ทดสอบบนเว็บโหมดจำลองเฉพาะส่วนที่ทำได้ ผลบน GPU จริงอยู่ในหัวข้อที่ 3

## 3. ผล Serving

| แบบ | ความจุ | p95 ที่ความจุ | throughput |
|---|---:|---:|---:|
| c1 · 1 process, ไม่ batch | 32 | 363.21 ms | 93.617 req/s |
| c2 · 1 process, micro-batching 32 | 48 | 496.03 ms | 141.15 req/s |
| c3 · 8 process บน 2 GPU, NGINX `least_conn` | **192** | 460.79 ms | 547.317 req/s |

- อัตราส่วน c2 ÷ c1 = 1.50 · c3 ÷ c2 = 4.00
- Failover: หยุด GPU 1 ระหว่างโหลด N = 96 · error ช่วง [0, 30) · [30, 40) · [40, 90) = 0 · 0 · 0
- รายละเอียดและการวิเคราะห์อยู่ใน [`results/serving/SERVING.md`](results/serving/SERVING.md)

## 4. สิ่งที่ยังไม่ผ่านหรือยังไม่ครบ

| เรื่อง | สถานะ | ผลกระทบ |
|---|---|---|
| `results/cost.md` (E1a) | ใช้รายงานบิลของ Modal แทน `vast_billing.csv` · ไม่รวมรอบ L4 ช่วงแรกที่รันใน workspace เดิม | E1a |
| ไฟล์ Vast.ai ใน `evidence-live` | ใช้ Modal แทน: มี `modal_instance_start/end.json` และ `instances_empty.txt` (จาก `modal app list`) · บิลอยู่ใน `results/modal_billing.csv` · วิดีโอย้อนตรวจ `evidence/live/modal_backcheck.mp4` (41 วินาที, 1280×720: หน้า Apps ไม่มี app ทำงาน + หน้า Usage & billing, เบลออีเมลและยอดเงิน) | E1b · E1c |
| `agent-team/` (`board.md` · `state.json` · `ledger.jsonl`) | ไม่มี · งานไม่ได้รันผ่าน `agent-team` · `plan/REPORT.md` ใช้เวลาจาก git และ heartbeat กับ token จาก transcript ของ Claude Code แทน | B3b |
| ชุดวัดผลลับ | `hidden_eval` ที่แจกมี 82 ภาพ ส่วนโจทย์เขียนว่า 150 ภาพ · ส่งครบตามที่แจก | แจ้งผู้สอน |
| Release `hw-final` | ยังไม่สร้าง · ต้องแนบ `best.pt` และ `baseline.pt` | — |

## 5. ข้อสรุปตาม Exit Criteria

| Exit Criteria | ผล | ผ่าน |
|---|---|---|
| 1. เว็บผิด = 0 ข้อ | 0 ข้อ | ✅ |
| 2. Test Case ของ R1–R4 และ TC-MOCK-1 (TC-02..TC-18, TC-31, TC-32) ผ่าน 100 % | 19/19 | ✅ |
| 3. Test Case ทั้งหมดผ่าน ≥ 95 % (≥ 38/40) | 40/40 | ✅ |
| 4. ข้อที่ไม่ผ่านถูกจัดสาเหตุครบ | ไม่มีข้อที่ไม่ผ่านในรอบสุดท้าย · รอบแรก TC-27 จัดเป็น "แผนผิด" แล้วแก้แผน | ✅ |

**ส่งมอบได้** ทั้งฝั่งเว็บและโมเดล รายการในหัวข้อที่ 4 เป็นเอกสารและหลักฐานปิดงานที่ต้องเติมก่อนส่ง ไม่กระทบผลทดสอบ
