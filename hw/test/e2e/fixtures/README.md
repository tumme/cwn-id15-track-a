# ภาพทดสอบจริงของ `tc_report.mjs`

ภาพถ่ายหน้างานจริง 8 ภาพ (640×640) จาก Dataset ของโจทย์ [construction-site-safety v28](https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety/dataset/28) (Roboflow Universe · CC BY 4.0) · ใช้แทนภาพสีเทาที่สคริปต์เคยสร้างเอง

- **จำนวน** ยังมาจากชื่อไฟล์ที่อัปโหลด (`p{P}_nh{NH}_nm{NM}_nv{NV}`) ตามข้อกำหนดของโหมดจำลอง
- **ตำแหน่งกรอบ** มาจาก label จริงของภาพใน Dataset: mock AI หา sha256 ของภาพใน [`app/mock-ai/fixture_boxes.json`](../../../app/mock-ai/fixture_boxes.json) แล้ววาดกรอบคนจริง P กรอบ (ใหญ่สุดก่อน) · ถ้าภาพมีกรอบ NO-Hardhat / NO-Mask / NO-Vest ไม่พอ จะวาดที่ส่วนศีรษะ / ใบหน้า / ลำตัวของคนในภาพแทน · ภาพที่ไม่อยู่ในตารางยังได้กรอบสังเคราะห์แบบเดิม
- `tc_report.mjs` เลือกภาพที่มีคนใน label อย่างน้อย P คน (P = 15–17 ใช้ `site7` / `site8` ที่มีคน 21 / 18 คน)
- สร้างใหม่ได้ด้วย `python3 make_fixtures.py <โฟลเดอร์ Dataset>` · ตรวจ mock ด้วย `node hw/test/mock-boxes.test.mjs`

| ไฟล์ | ที่มาใน Dataset | person | NO-Hardhat | NO-Mask | NO-Vest |
|---|---|---|---|---|---|
| `site1.jpg` / `.png` | `valid/images/-1079-_png_jpg.rf.19092a3937930012f9fd9c1ce57f5a7b.jpg` | 5 | 0 | 1 | 2 |
| `site2.jpg` / `.png` | `valid/images/-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8.jpg` | 3 | 0 | 1 | 2 |
| `site3.jpg` / `.png` | `valid/images/-1989-_png_jpg.rf.8cb3d6087bb86d08e693b4250fbf96e3.jpg` | 6 | 0 | 4 | 4 |
| `site4.jpg` / `.png` | `valid/images/00596_jpg.rf.d030c5d98b937d080d75db1c1b269a84.jpg` | 5 | 3 | 5 | 5 |
| `site5.jpg` / `.png` | `valid/images/4_jpg.rf.a937c41e1fc4d92e9e1f8c2d9efeb87d.jpg` | 4 | 0 | 0 | 0 |
| `site6.jpg` / `.png` | `valid/images/ppe_0355_jpg.rf.508753d5b708536eca53de192b927c61.jpg` | 4 | 2 | 4 | 1 |
| `site7.jpg` / `.png` | `train/images/construction-268-_jpg.rf.7f61f198051a137993ee8c2936c75ecb.jpg` | 21 | 0 | 14 | 1 |
| `site8.jpg` / `.png` | `valid/images/-3766-_png_jpg.rf.81ead992d4b8047ec7beb28b7532cf0a.jpg` | 18 | 4 | 3 | 16 |
