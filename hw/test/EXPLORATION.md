# SiteGate Exploration Notes · B11

## สภาพแวดล้อม

- เริ่มจาก `app/docker-compose.yml` ด้วย `WEB_PORT_COMPAT=3432 WEB_PORT=3431 docker compose -f docker-compose.yml up -d --build` ใน `app/`; ใช้พอร์ต compat 3432 เพราะพอร์ต 3430 มี service จากงานอื่นครอบครอง (ข้อสังเกตเดิมในกระดานทีม) และเข้าเว็บด้วย Playwright ที่ `http://127.0.0.1:3431`.
- `web`, `db`, `nginx`, `mock-ai-0`, `mock-ai-1` ขึ้นครบและ healthcheck ผ่าน; build ใช้ cache ที่มีอยู่. โหมดเป็น `mock`, delay ค่าเริ่มต้น 200 ms.
- Playwright เปิดหน้า login, สำรวจบทบาท staff/reviewer/admin. บัญชีทดสอบทุกบัญชีใช้รหัส `Hw-test-pass`.
- ใช้ `test/e2e/fixtures/p3_nh0_nm0_nv0_charter.jpg` (158 bytes) สำหรับการส่งหน้าเว็บ.

## เส้นทางที่สำรวจและสิ่งที่เห็น

1. **ไม่มี session → login → staff submit.** เปิด `/` แล้วถูกส่งไป `/login`; login เป็น `staff1` ไป `/submit`. หน้าแสดง input หลายไฟล์ `submit-files`, checkbox `submit-urgent`, `submit-send`. ส่งไฟล์หนึ่งภาพสำเร็จ พร้อมข้อความรับ 1 ภาพ. ผลบน `/results` ปรากฏ `p3_nh0_nm0_nv0_charter.jpg`, `U1`, `OK`, `attempts=1`, `seq=1`; มี upstream `172.20.0.4:8201` และ request id 32 ตัวฐาน 16. ภาพ mock แสดงกรอบ Person ตาม response.
2. **Reviewer แก้ผลและรายงาน.** `reviewer1` ไป `/results` และเห็นรายการ U1 พร้อมปุ่มแก้ผล. เปลี่ยน `OK` เป็น `WARN` ด้วยเหตุผล `ทดสอบการแก้ผล`; หลังบันทึกแถวแสดง `data-status=WARN` และ `data-original-status=OK`. `/report` แสดง U1 total 1, rate `0.0`, alert `red`; U2 total 0, rate `NA`, alert `none`. ลิงก์ export ชี้ `/api/report/csv?date=2026-12-19`.
3. **Admin telemetry.** `admin1` ถูกนำไป `/telemetry`; pending ปกติเป็น 0 และมี upstream row หนึ่งรายการสถานะ `up`, count 1. ตัวอย่างนี้ส่งผ่าน upstream เดียว จึงยังไม่ได้ยืนยันว่าทั้งสอง mock ได้รับโหลดหรือการ failover ทำงาน.
4. **Login ครบสามบทบาท.** staff1, reviewer1 และ admin1 เข้าสู่ระบบได้ และ landing ต่างกันตามบทบาท (`/submit`, `/results`, `/telemetry`). รอบสำรวจนี้ยังไม่ได้ทดสอบรหัสผิดหรือการปฏิเสธสิทธิ์; มีกรณีเหล่านั้นในแผน.

## ประเด็นติดตาม

- หน้าผล poll ทุก 1 วินาทีและหน้า telemetry poll ทุก 2 วินาที จึงควรตรวจกรณี race/refresh และการจัดการสถานะค้างด้วย Playwright.
- การสำรวจ UI ใช้ mock ที่ตอบสำเร็จ; ต้องทดสอบ `fail2`, `poison`, answer schema ผิด, NGINX key/failover และ load balance แยกต่างหาก.
- ต้องเพิ่มกรณีขอบ G1–G12, R1–R4 และสิทธิ์ทุกบทบาทตามตาราง traceability ใน `TEST-PLAN.md`; ผลสำรวจ smoke นี้ไม่แทนผลทดสอบตามแผน.
- ระหว่างสำรวจพบ console error 1 รายการบน landing/login navigation. ตรวจรายละเอียดก่อนปิดงาน UI; การทำงานของเส้นทางหลักข้างต้นยังสำเร็จ.
