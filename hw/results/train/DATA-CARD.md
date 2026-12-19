# DATA-CARD — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

| เรื่อง | ค่า |
|---|---|
| Dataset | [`construction-site-safety`](https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety/dataset/28) รุ่น 28 · Roboflow Universe · CC BY 4.0 · รูปแบบ YOLO |
| คลาส | 10 คลาสตาม [`data.yaml`](data.yaml): Hardhat · Mask · NO-Hardhat · NO-Mask · NO-Safety Vest · Person · Safety Cone · Safety Vest · machinery · vehicle |
| คลาสที่โจทย์ใช้ใน `answer` | `Person` → P · `NO-Hardhat` → NH · `NO-Mask` → NM · `NO-Safety Vest` → NV |
| ชุดเทรน | Training Set ทั้งหมด **2,605 ภาพ** (ไม่มีกรอบเลย 6 ภาพ) |
| Validation | Validation Set ทั้งหมด **114 ภาพ** (ไม่มีกรอบเลย 10 ภาพ) · ใช้เลือก checkpoint และ `conf_threshold` |
| ไม่ใช้ | Test Set (82 ภาพ) ไม่ได้ใช้ในการเทรน เลือก checkpoint หรือเลือก `conf_threshold` |
| รายการที่ใช้ | [`split.json`](split.json) เขียนในช่วง `setup` · `id` = ชื่อไฟล์ภาพไม่รวมนามสกุล · `sha256` ของไฟล์ภาพ |
| ขนาดภาพ | 640 × 640 · เทรนที่ `imgsz=640` |

## การกระจายของคลาส

นับจากไฟล์ label ของ Dataset · "ภาพ" = จำนวนภาพที่มีคลาสนั้นอย่างน้อย 1 กรอบ · "กรอบ" = จำนวนกรอบทั้งหมด

| คลาส | train ภาพ | train กรอบ | validation ภาพ | validation กรอบ |
|---|---:|---:|---:|---:|
| Hardhat | 1,314 | 3,145 | 42 | 79 |
| Mask | 1,096 | 1,651 | 19 | 21 |
| **NO-Hardhat** | 1,380 | 2,317 | 37 | 69 |
| **NO-Mask** | 1,531 | 3,097 | 44 | 74 |
| **NO-Safety Vest** | 1,864 | 3,962 | 56 | 106 |
| **Person** | 2,526 | 9,532 | 84 | 166 |
| Safety Cone | 631 | 3,366 | 13 | 44 |
| Safety Vest | 1,319 | 3,033 | 28 | 41 |
| machinery | 2,101 | 5,247 | 26 | 55 |
| vehicle | 744 | 1,545 | 16 | 42 |
| **รวม** | **2,605 ภาพ** | **36,895** | **114 ภาพ** | **697** |

## ข้อสังเกต

- ภาพบวกจริงของตัวชี้วัดหลัก (`NO-Hardhat` ≥ 1) ใน validation มี **37 ภาพ** จาก 114 ภาพ · ภาพลบ 77 ภาพ
- `Person` มีกรอบมากที่สุด (9,532) ส่วน `Mask` มีน้อยที่สุดในกลุ่มคลาสที่เกี่ยวกับคน (1,651)
- validation มีเพียง 114 ภาพ จึงควรอ่านตัวชี้วัดบน validation คู่กับขนาดตัวอย่าง (ดู [`COMPARE.md`](COMPARE.md))
