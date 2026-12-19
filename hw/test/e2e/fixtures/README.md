# ภาพทดสอบจริงของ `tc_report.mjs`

ภาพถ่ายหน้างานจริง 6 ภาพจาก Dataset ของโจทย์ [construction-site-safety v28](https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety/dataset/28) (Roboflow Universe · CC BY 4.0) ชุด `valid` · ใช้แทนภาพสีเทาที่สคริปต์เคยสร้างเอง

โหมดจำลอง mock AI ยังอ่านคำตอบจาก **ชื่อไฟล์** ที่อัปโหลด (`p{P}_nh{NH}_nm{NM}_nv{NV}`) ไม่ได้อ่านเนื้อภาพ กรอบในหน้าผลจึงเป็นตำแหน่งที่ mock กำหนด ไม่ใช่ตำแหน่งคนในภาพ · ผลกับโมเดลจริงดูที่ `evidence/gif/gpu-*.gif` และ `real-yolo-sitegate.gif`

| ไฟล์ | ที่มาใน Dataset |
|---|---|
| `site1.jpg` | `valid/images/-1079-_png_jpg.rf.19092a3937930012f9fd9c1ce57f5a7b.jpg` |
| `site2.jpg` | `valid/images/-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8.jpg` |
| `site3.jpg` | `valid/images/-1989-_png_jpg.rf.8cb3d6087bb86d08e693b4250fbf96e3.jpg` |
| `site4.jpg` | `valid/images/00596_jpg.rf.d030c5d98b937d080d75db1c1b269a84.jpg` |
| `site5.jpg` | `valid/images/4_jpg.rf.a937c41e1fc4d92e9e1f8c2d9efeb87d.jpg` |
| `site6.jpg` | `valid/images/ppe_0355_jpg.rf.508753d5b708536eca53de192b927c61.jpg` |
