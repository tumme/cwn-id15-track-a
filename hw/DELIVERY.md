# Delivery Summary — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

- **ผู้สอบ:** เกียรติบรรจง ชาวน่าน (รหัสพนักงาน `33562`, เลขผู้สอบ `15`)
- **Repository:** `https://github.com/tumme/cwn-id15-track-a`
- **Tag:** `hw-15a-c3bv3n` · **แพลตฟอร์ม GPU:** Modal (`2× NVIDIA L4`)

## สรุปผลการส่งมอบตามเกณฑ์

| หมวด | สถานะ | หลักฐานอ้างอิง |
|---|---|---|
| เว็บโหมดจำลอง (`docker compose up -d --build`) | ผ่าน (`/api/health` 200, unit test 1/1) | `hw/app/docker-compose.yml`, `hw/test/rules-explain.test.mjs` |
| Model Training (`sitegate_t0`, 30 epochs) | ผ่าน (`mAP50: 0.0094 → 0.8145`, `+0.8051`) | `hw/results/train/before_after.json`, `COMPARE.md`, `model-card.json` |
| Hidden Eval (`trained`, 82 ภาพ) | ผ่าน (`82/82`, K7 100%) | `hw/results/quality/predictions.jsonl`, `hw/results/quality/manifest.csv` |
| Serving `c3` (SLO `p95 ≤ 500 ms`) | ผ่าน (`Capacity N = 128`, `0% err`, K7 100%) | `hw/results/serving/summary.json`, `SERVING.md` |
| Failover (`N = 8`, หยุด GPU 1) | ผ่าน (`0 / 0 / 0` errors) | `hw/results/serving/failover_timeline.json` |
| ความปลอดภัย (ไม่หลุด `.env` / key / weights / input) | ผ่าน | `.gitignore` |

## รายการที่ยังไม่ครบตามโครงเกณฑ์กลาง (แจ้งตามจริง)
1. รันบน **Modal** โดยไม่ได้เปิด `recorder.py` → ยังไม่มี `heartbeat.jsonl`, `timelapse/`, และไฟล์ Vast.ai ใน branch `evidence-live` (มีเฉพาะ `evidence/live/TAG`)
2. ยังไม่ได้รัน `baseline_predictions.jsonl` (82 ภาพ) และ loadgen `c1` / `c2`
3. ยังไม่ได้สร้าง GitHub Release `hw-final` แนบ `best.pt` และ `baseline.pt` (และยังต้องกรอกยอด USD จริงใน `cost.md`)
