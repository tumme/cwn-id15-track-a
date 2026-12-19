# ภาพทดสอบจริงของ `tc_report.mjs`

ภาพถ่ายหน้างานจริง 11 ภาพ (640×640) จาก Dataset ของโจทย์ [construction-site-safety v28](https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety/dataset/28) (Roboflow Universe · CC BY 4.0) · ใช้แทนภาพสีเทาที่สคริปต์เคยสร้างเอง

- **จำนวน** ยังมาจากชื่อไฟล์ที่อัปโหลด (`p{P}_nh{NH}_nm{NM}_nv{NV}`) ตามข้อกำหนดของโหมดจำลอง
- **ตำแหน่งกรอบ** มาจาก label จริงของภาพใน Dataset: mock AI หา sha256 ของภาพใน [`app/mock-ai/fixture_boxes.json`](../../../app/mock-ai/fixture_boxes.json) แล้ววาดกรอบคนจริง P กรอบ (ใหญ่สุดก่อน) · ถ้าภาพมีกรอบ NO-Hardhat / NO-Mask / NO-Vest ไม่พอ จะวาดที่ส่วนศีรษะ / ใบหน้า / ลำตัวของคนในภาพแทน · ภาพที่ไม่อยู่ในตารางยังได้กรอบสังเคราะห์แบบเดิม
- `tc_report.mjs` เลือกภาพที่มีคนใน label **เท่ากับ P พอดี** (P = 0, 1, 2, 3, 4, 15, 16, 17) จึงมีกรอบครบทุกคนในภาพ · P = 15–17 ใช้ภาพจาก `train` ที่เป็นภาพตัดต่อ 4 ช่อง (mosaic) เพราะ `valid` ไม่มีภาพที่มีคน 15–17 คน
- สร้างใหม่ได้ด้วย `python3 make_fixtures.py <โฟลเดอร์ Dataset>` · ตรวจ mock ด้วย `node hw/test/mock-boxes.test.mjs`

| ไฟล์ | ที่มาใน Dataset | person | NO-Hardhat | NO-Mask | NO-Vest |
|---|---|---|---|---|---|
| `site1.jpg` / `.png` | `valid/images/construction-1114-_jpg.rf.69b25d38992eb6da67701a614f0a3f97.jpg` | 0 | 0 | 0 | 0 |
| `site2.jpg` / `.png` | `valid/images/005559_jpg.rf.5a5ab91289de227b286efca4418ff73d.jpg` | 1 | 0 | 0 | 1 |
| `site3.jpg` / `.png` | `valid/images/youtube-455_jpg.rf.35acd2e91608806a26f3ac4e784ea512.jpg` | 2 | 0 | 2 | 0 |
| `site4.jpg` / `.png` | `valid/images/-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8.jpg` | 3 | 0 | 1 | 2 |
| `site5.jpg` / `.png` | `valid/images/youtube-277_jpg.rf.1bda1581c28b4f6cccd5eda6b23b94ee.jpg` | 3 | 0 | 3 | 2 |
| `site6.jpg` / `.png` | `valid/images/youtube-342_jpg.rf.d7e55a17800f8d87313d7b6f33256ea9.jpg` | 3 | 0 | 0 | 1 |
| `site7.jpg` / `.png` | `valid/images/ppe_0355_jpg.rf.508753d5b708536eca53de192b927c61.jpg` | 4 | 2 | 4 | 1 |
| `site8.jpg` / `.png` | `valid/images/airport_inside_0090_jpg.rf.663e21100a3c4bc66a41cceba5403e51.jpg` | 4 | 4 | 0 | 4 |
| `site9.jpg` / `.png` | `train/images/IMG_5851_jpg.rf.dd0dba7394062139823bef376062dd24.jpg` | 15 | 1 | 9 | 1 |
| `site10.jpg` / `.png` | `train/images/class2_093_jpg.rf.4c9e0190598044e61fc3f2eaab39796e.jpg` | 16 | 0 | 10 | 0 |
| `site11.jpg` / `.png` | `train/images/IMG_5850_jpg.rf.b2f0b8486ed051e5d870f74d9100edbb.jpg` | 17 | 0 | 11 | 2 |
