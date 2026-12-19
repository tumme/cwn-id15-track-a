# Test Plan · P07 SiteGate (Track A)

- **Examinee:** 15 (เกียรติบรรจง ชาวน่าน · 33562)
- **Scope:** 40 test cases · R1–R4 พร้อมค่าขอบ 3 จุด และ Test Case ขั้นต่ำของโจทย์ข้อ 7 ครบ 18 ข้อ · G1–G12 · FR-01..FR-15 (ตาราง Traceability ด้านล่าง) · รันด้วย Playwright ผ่านหน้าเว็บ (`AI_MODE=mock`) · TC-40 รันกับเว็บที่ตั้ง `BUG_MODE=1`

| ID | Rule | Test Case | Expected |
|---|---|---|---|
| TC-01 | V1 | Login & submit 1 normal OK image (p3_nh0_nm0_nv0.jpg) | `OK` |
| TC-02 | R1 | NH=0 → OK | `OK` |
| TC-03 | R1 | NH=1 (boundary) → ALERT | `ALERT` |
| TC-04 | R1 | NH=2 → ALERT | `ALERT` |
| TC-05 | R2 | NM=0 → OK | `OK` |
| TC-06 | R2 | NM=1 (boundary) → WARN | `WARN` |
| TC-07 | R2 | NM=2 (boundary) → ALERT | `ALERT` |
| TC-08 | R2 | NM=3 → ALERT | `ALERT` |
| TC-09 | R3 | NV=1, P=4 (25%) → WARN | `WARN` |
| TC-10 | R3 | NV=2, P=4 (50% boundary) → WARN | `WARN` |
| TC-11 | R3 | NV=3, P=4 (75%) → ALERT | `ALERT` |
| TC-12 | R4 | P=0 (boundary) → INVALID | `INVALID` |
| TC-13 | R4 | P=1 (boundary) → OK | `OK` |
| TC-14 | R4 | P=15 (boundary) → OK | `OK` |
| TC-15 | R4 | P=16 (boundary) → INVALID | `INVALID` |
| TC-16 | R4 | P=17 → INVALID | `INVALID` |
| TC-17 | G7 | R4 + R1 conflict (P=16, NH=1) → INVALID wins | `INVALID` |
| TC-18 | G7 | R1 + R2 conflict (NH=1, NM=1) → ALERT wins | `ALERT` |
| TC-19 | G1 | Batch size 0 → 400 | `400` |
| TC-20 | G1 | Batch size 30 (boundary) → 201 | `201` |
| TC-21 | G1 | Batch size 31 (boundary) → 400 | `400` |
| TC-22 | G2 | File size > 5MB → 400 | `400` |
| TC-23 | G3 | Urgent batch 5 images (boundary) → 201 | `201` |
| TC-24 | G3 | Urgent batch 6 images (boundary) → 400 | `400` |
| TC-25 | G4 | Urgent 4:1 scheduling fairness over normal queue | `4:1` |
| TC-26 | G12 | Staff2 cannot view Staff1 items; Reviewer sees all | `Isolated` |
| TC-27 | G8 | Reviewer override with reason = 10 chars (boundary) updates status + audit | `200` |
| TC-28 | G8 | Reviewer override with reason = 9 chars (boundary) rejected | `400` |
| TC-29 | G10 | Daily report OK rate < 90.0% highlighted red + CSV export | `Red + CSV` |
| TC-30 | G12 | Admin /telemetry visible only to admin1; both NGINX upstreams (`least_conn`) receive work | `200/403` |
| TC-31 | R4 | P=2 (`p2_nh0_nm0_nv0`) → OK | `OK` |
| TC-32 | FR-12 | ชื่อไฟล์ไม่ตรงรูปแบบ (`gate.jpg`) → ค่าตั้งต้น `p3_nh0_nm0_nv0` | `OK` |
| TC-33 | G5 | `fail2_…` ล้มเหลว 2 ครั้ง ครั้งที่ 3 สำเร็จ | `OK/3` (status/`data-attempts`) |
| TC-34 | G5 | `poison_…` ล้มเหลวครบ 3 ครั้ง → ERROR ไม่มีครั้งที่ 4 | `ERROR/3` |
| TC-35 | G6 | Dispatcher หยุด · คิวปกติ 200 รายการ แล้วส่งชุดปกติ 1 ภาพ → 429 `Retry-After: 60` · ชุดด่วน 1 ภาพยังรับ | `429/60 + urgent 201` |
| TC-36 | G9 | หน่วยงานที่มีแต่ INVALID (ตัวหาร 0) → ok_rate `NA` ไม่แดง | `NA` |
| TC-37 | G10 | OK 9 + WARN 1 = 90.0 (เท่ากับเกณฑ์) → ไม่แดง | `90.0 not red` |
| TC-38 | FR-11 | `build-stamp` มี tag ทุกหน้า (/login /submit /results /report /telemetry) และ `/api/health` = 200 | `stamp on 5 pages + health 200` |
| TC-39 | FR-14 | หน้า `/compare` แสดงผลก่อน/หลังเทรนจริง (F1 NO-Hardhat 0.833 → 0.932 บน A10G) | `0.833 → 0.932` |
| TC-40 | FR-13 | เว็บตั้ง `BUG_MODE=1`: input ของ TC-15 (P=16) ต้องไม่ได้ INVALID → ชุดทดสอบจับบั๊กได้ | `detected` |

## Traceability · Requirement → Test Case

อ้างอิงรหัสใน [`docs/REQUIREMENTS.md`](../docs/REQUIREMENTS.md)

| Requirement | Test Case |
|---|---|
| R1 | TC-02, TC-03, TC-04, TC-18 |
| R2 | TC-05, TC-06, TC-07, TC-08, TC-18 |
| R3 | TC-09, TC-10, TC-11 |
| R4 | TC-12, TC-13, TC-14, TC-15, TC-16, TC-17, TC-31 |
| G1 | TC-19, TC-20, TC-21 |
| G2 | TC-22 |
| G3 | TC-23, TC-24 |
| G4 | TC-25 |
| G5 | TC-33, TC-34 |
| G6 | TC-35 |
| G7 | TC-17, TC-18 |
| G8 | TC-27, TC-28 |
| G9 | TC-29, TC-36 |
| G10 | TC-29, TC-37 |
| G11 | TC-29 |
| G12 | TC-26, TC-30 |
| FR-01 การยืนยันตัวตน | TC-01, TC-26, TC-38 |
| FR-02 ส่งภาพเป็นชุดและงานด่วน | TC-19..TC-24 |
| FR-03 Outbox Queue | TC-25, TC-35 |
| FR-04 Dispatcher 4 : 1 และลองซ้ำ | TC-25, TC-33, TC-34 |
| FR-05 Rule Engine | TC-02..TC-18, TC-31 |
| FR-06 หน้า /results | TC-01..TC-18 |
| FR-07 การแก้ผลและ audit | TC-27, TC-28 |
| FR-08 รายงานรายวันและ CSV | TC-29, TC-36, TC-37 |
| FR-09 หน้า /telemetry | TC-30 |
| FR-10 RBAC | TC-26, TC-30 |
| FR-11 build-stamp และ health | TC-38 |
| FR-12 โหมดจำลองและ Test API | TC-32 (และทุกข้อที่รันด้วย mock) |
| FR-13 BUG_MODE | TC-40 |
| FR-14 ไปป์ไลน์เทรน | TC-39 |
| FR-15 ให้บริการบน 2 GPU | TC-30 (เว็บ → NGINX → 2 upstream) · ผลบน GPU จริงอยู่ใน `results/serving/SERVING.md` และ `evidence/gif/gpu-*.gif` |

## Exit Criteria

ส่งมอบได้เมื่อครบทุกข้อ

1. Test Case ที่จัดเป็น "เว็บผิด" = 0 ข้อ
2. Test Case ของกฎ R1–R4 และ Test Case ขั้นต่ำ TC-MOCK-1 (TC-02..TC-18, TC-31, TC-32) ผ่าน 100 %
3. Test Case ทั้งหมดผ่าน ≥ 95 % (≥ 38 จาก 40 ข้อ)
4. ทุกข้อที่ไม่ผ่านถูกจัดเป็น เว็บผิด / แผนผิด / สคริปต์ผิด พร้อมแนวทางแก้
