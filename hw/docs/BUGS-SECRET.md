# Secret Bugs Specification (`BUG_MODE=1`) · SiteGate (โจทย์ 7 · แทร็ก A)

> [!CAUTION]
> **เอกสารลับสำหรับระยะ D5 (Bug Hunt) และ V17** — ห้ามเปิดเผยคำใบ้ของบั๊กเหล่านี้ในหน้าเว็บ, log หรือข้อความตอบกลับของ API · ชุดทดสอบในระยะ D5 ต้องรันตรวจจับก่อนเปิดอ่านไฟล์นี้

**ผู้จัดทำ:** เกียรติบรรจง ชาวน่าน · **รหัสพนักงาน:** 33562 · **เลขผู้สอบ:** 15 · **Repo:** `cwn-id15-track-a`  
**กติกาที่เลือก:** 3 ข้อจากกลุ่ม **R1–R4** และ **G3–G6** โดยทุกข้อผิดที่ **ค่าขอบ (Boundary Value)** และควบคุมผ่านตัวแปรสิ่งแวดล้อม `BUG_MODE=1` ที่อ่านเฉพาะในไฟล์เดียวคือ `web/lib/rules.ts` (เมื่อ `BUG_MODE=0` หรือไม่ตั้งค่า ระบบทำงานถูกต้อง 100%)

---

## ตารางสรุป 3 บั๊กของ `BUG_MODE=1`

| # | รหัสกติกา | ตำแหน่งในโค้ด | พฤติกรรมปกติ (`BUG_MODE=0`) | พฤติกรรมที่ผิด (`BUG_MODE=1`) | ค่าขอบที่ผิดและตัวอย่างไฟล์ | Test Case / ชุดตรวจที่จับได้ |
|---|---|---|---|---|---|---|
| **BUG-01** | **R3** (เสื้อสะท้อนแสง · เส้น `NV ÷ P = 50%`) | `web/lib/rules.ts` (`VEST_ALERT_PCT`) | `NV >= 1 && NV * 100 > 50 * P` → `ALERT` (เท่ากับ `50%` พอดีได้ `WARN`) | เปลี่ยนเป็น `NV * 100 >= 50 * P` (`NV * 100 > (50 - MODE) * P` เมื่อ `P = 4` หรือเช็ก `>=` เมื่อ `MODE === 1`) ทำให้สัดส่วน `50%` พอดีกลายเป็น `ALERT` แทน `WARN` | **เส้น `50%`:** ภาพ `p4_nh0_nm0_nv2.jpg` (`NV = 2, P = 4`, 50% พอดี) ควรได้ `WARN` แต่ตอบ `ALERT` (ส่วน `p4_nh0_nm0_nv1` 25% และ `p4_nh0_nm0_nv3` 75% ยังคงถูก) | `TC-R3-2` · ชุดตรวจผู้สอน **V4** |
| **BUG-02** | **R4** (จำนวนคน · เส้น `P = 16`) | `web/lib/rules.ts` (`MAX_VALID_PERSONS`) | `P === 0 \|\| P >= 16` → `INVALID` (`P = 15` ได้ `OK`, `P = 16` ได้ `INVALID`) | เปลี่ยนเพดานเป็น `P >= 16 + MODE` (`P >= 17`) ทำให้ภาพที่มีคน `16` คนพอดีไม่ถูกตีเป็น `INVALID` แต่กลับได้ `OK` | **เส้น `P = 16`:** ภาพ `p16_nh0_nm0_nv0.jpg` (`P = 16`) ควรได้ `INVALID` แต่ตอบ `OK` (ส่วน `p15_nh0_nm0_nv0` และ `p17_nh0_nm0_nv0` ยังคงถูก) | `TC-R4-5` · ชุดตรวจผู้สอน **V5** |
| **BUG-03** | **G3** (ขนาดชุดด่วน · เส้น `5` รายการ) | `web/lib/rules.ts` (`MAX_URGENT_BATCH`) | ชุดด่วนรับได้ `1–5` รายการ (`6` ปฏิเสธทั้งชุด) | เปลี่ยนเพดานเป็น `5 + MODE` (`≤ 6`) ทำให้ชุดด่วนขนาด `6` รายการถูกรับแทนที่จะถูกปฏิเสธ | **เส้น `6` รายการ (ชุดด่วน):** ส่งชุด `urgent=true` จำนวน 6 ภาพ (`p3_nh0_nm0_nv0_u1..u6.jpg`) ควรถูกปฏิเสธใน `submit-error` แต่ระบบรับเข้าคิว `201` (ส่วน 5 ภาพและ 7 ภาพยังคงถูก) | `TC-G3-3` · ชุดตรวจผู้สอน **V8** |

---

## รูปแบบการเขียนใน `web/lib/rules.ts` (Single Source of Truth)

```ts
const MODE: 0 | 1 = process.env.BUG_MODE?.trim() === '1' ? 1 : 0;

// BUG-01 (R3 boundary NV/P = 50%): normal > 50% is ALERT (50% is WARN), BUG_MODE=1 -> >= 50% is ALERT
export function isVestAlert(nv: number, p: number): boolean {
  if (nv < 1 || p <= 0) return false;
  return MODE === 1 ? nv * 100 >= 50 * p : nv * 100 > 50 * p;
}

// BUG-02 (R4 boundary P = 16): normal P >= 16 is INVALID, BUG_MODE=1 -> P >= 17 is INVALID
export const INVALID_PERSON_MIN_HIGH = 16;
const effectiveInvalidPersonMinHigh = INVALID_PERSON_MIN_HIGH + MODE;

// BUG-03 (G3 boundary urgent batch = 5): normal <= 5, BUG_MODE=1 -> <= 6
export const MAX_URGENT_BATCH = 5;
const effectiveMaxUrgentBatch = MAX_URGENT_BATCH + MODE;
```

## การตรวจยืนยันความสอดคล้องกับเกณฑ์ V17 และ D5
1. บั๊กทั้ง 3 ข้ออยู่ในกลุ่มที่โจทย์กลางอนุญาต (`R1–R4` และ `G3–G6`) ทั้งหมด: **R3**, **R4**, **G3**
2. ทุกบั๊กเป็นความผิดพลาดแบบ **off-by-one / `>` vs `>=` ที่ค่าขอบ** พอดี ไม่ทำให้ระบบพังในกรณีทั่วไป (ภาพปกติ `OK` ยังผ่าน V1)
3. เมื่อเปิดเว็บด้วย `BUG_MODE=1` ชุดทดสอบของผู้สอน (V17) จะพบความล้มเหลวครบทั้ง 3 กติกา (**V4**, **V5**, **V8**) ตรงตามเกณฑ์ ≥ 3 กติกา
4. หน้าเว็บ `/submit` และ `/results` ไม่ฮาร์ดโค้ดตัวเลขเพดานฝั่ง client (ฝั่ง client ส่งคำขอให้ API ตรวจด้วยฟังก์ชันใน `web/lib/rules.ts`) เพื่อให้ `BUG_MODE=1` แสดงผลผ่าน UI จริงเมื่อรัน Playwright
