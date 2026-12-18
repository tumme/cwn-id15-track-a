# Model Comparison Report — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

## 1. ตัวชี้วัดบน Validation Set (114 ภาพ, 697 instances)

| Metric | Baseline (`yolo11s.pt`) | Trained (`sitegate_t0/best.pt`) | Delta (Δ) |
|---|---:|---:|---:|
| **mAP50** | `0.0094` | **`0.8145`** | **`+0.8051`** |
| **mAP50-95** | `0.0065` | **`0.5272`** | **`+0.5207`** |
| **Precision** | `0.0138` | `0.9136` | `+0.8998` |
| **Recall** | `0.0716` | `0.7386` | `+0.6670` |

- แหล่งข้อมูล: `hw/results/train/before_after.json` และ `hw/results/train/results.csv`
- **หมายเหตุ:** ยังไม่ได้รัน `baseline_predictions.jsonl` (82 ภาพ) และ `val_predictions.jsonl` บนชุดวัดผลลับ; `hw/results/quality/predictions.jsonl` มีครบ 82/82 ภาพสำหรับโมเดล `trained`

## 2. การวิเคราะห์ Overfitting (จาก `results.csv`)

| Epoch | `train/box_loss` | `val/box_loss` | `train/cls_loss` | `val/cls_loss` | `metrics/mAP50(B)` |
|---:|---:|---:|---:|---:|---:|
| 1 | `1.33933` | `1.76406` | `2.06004` | `2.01252` | `0.47287` |
| 15 | `0.9912` | `1.51528` | `0.87459` | `1.02837` | `0.71713` |
| 30 | `0.77077` | `1.22733` | `0.52236` | `0.68913` | `0.81285` |

**ข้อสรุป:** ทั้ง `train/box_loss` (`1.33933` → `0.77077`) และ `val/box_loss` (`1.76406` → `1.22733`) ลดลงต่อเนื่องจนถึง epoch 30 ขณะที่ `mAP50` เพิ่มขึ้นจาก `0.47287` เป็น `0.81285` ยังไม่พบสัญญาณ overfitting รุนแรง

**สิ่งที่ควรทำต่อ:**
1. เพิ่มจำนวน epoch เป็น 50–60 พร้อม cosine LR และ data augmentation เพิ่มเติมสำหรับคลาสที่ recall ต่ำกว่าค่าเฉลี่ย (`vehicle`, `NO-Hardhat`, `NO-Mask`)
2. รัน `baseline_predictions.jsonl` บนชุดวัดผลลับ 82 ภาพและวิเคราะห์ error cases ราย `id`
