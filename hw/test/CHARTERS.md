# SiteGate Exploration Charters · Track A / Problem 07

สำรวจเว็บ mock ที่รันจาก Docker Compose ด้วย Playwright วันที่ 2026-12-19 เวลา 15:51–15:54 น. (Asia/Bangkok) ที่ `http://127.0.0.1:3431` โดยใช้บัญชีจำลองตามข้อกำหนด `Hw-test-pass` ข้อมูลที่ส่งเป็นภาพ JPEG ทดสอบ 32×32 ที่สร้างจาก fixture builder ใน `docs/tools/verify_test_data.py` ชื่อ `p3_nh0_nm0_nv0_charter.jpg`.

| Charter | เป้าหมาย / แนวสำรวจ | ขอบเขตและความเสี่ยง | สัญญาณที่เก็บ |
|---|---|---|---|
| C1 · เข้าถึงตามบทบาท | ลองเข้าสู่ระบบและเปิดหน้าเริ่มต้นด้วย staff, reviewer และ admin; ตรวจเส้นทางเมื่อไม่มี session/บทบาทไม่ตรง | FR-01, FR-10, FR-11, G12; session cookie, การพาไปหน้าที่เหมาะกับบทบาท, การรั่วข้อมูลข้ามไซต์ | URL หลัง login, `login-error`, navigation, build stamp, ผล 401/403/redirect |
| C2 · ส่งภาพตั้งแต่ต้นจนจบ | staff เลือกภาพจริงหนึ่งไฟล์ ส่งคิว แล้วติดตามจนเป็นผลสุดท้าย; สังเกตกรณีไฟล์ผิด/ชุดผิดขนาดและตัวเลือก urgent | FR-02–FR-05, FR-12–FR-14; atomic batch, magic bytes/ขนาด, retry, กติกาชื่อไฟล์ mock | ข้อความรับ/ปฏิเสธ, จำนวนแถว, status, attempts, sequence และ upstream |
| C3 · ตรวจผลและรายงาน | reviewer ดูทุกไซต์ เปิดผลและประวัติ override แก้ผลด้วยเหตุผล จากนั้นตรวจรายงานและลิงก์ CSV | FR-06–FR-08, G7–G11; สิทธิ์แก้ผล, เหตุผลอย่างน้อย 10 code point, original status, การปัดและเส้นสีแดง 90.0% | `data-status`, `data-original-status`, ประวัติ, `report-row`, rate/color, CSV response |
| C4 · สุขภาพคิวและ upstream | admin เปิด telemetry หลังมีคำตอบ mock และดู pending กับ upstream แต่ละตัว; ตรวจการเข้าหน้าด้วยบทบาทอื่นและ failover | FR-04, FR-09–FR-13, FR-16; pending ปกติ, สถานะ/จำนวน upstream, key, failover | `telemetry-pending`, `upstream-row` และ log NGINX |

## ความคืบหน้าของ charter

ทั้งสี่ charter ถูกแตะบนระบบที่รันจริงอย่างน้อยหนึ่งเส้นทาง: C1 ทดสอบ login สำเร็จด้วย staff1, reviewer1, admin1; C2 ส่ง JPEG ผ่านหน้า `/submit` และติดตามผล; C3 reviewer1 แก้ผลและเปิด `/report`; C4 admin1 เปิด `/telemetry`. charter เหล่านี้เป็นแนวสำรวจและรายการความเสี่ยง ไม่ใช่การอ้างว่าทุกกรณีใน Test Plan ด้านล่างผ่านแล้ว.
