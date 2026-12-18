# บันทึกพรอมต์ที่ใช้จริง · cwn-id15-track-a (ข้อ 7 SiteGate)

## ระยะ A · Requirement & Design
- สร้างเอกสาร `USER-STORIES.md`, `REQUIREMENTS.md`, `DESIGN.md`, `TEST-DATA.md`, `BUGS-SECRET.md` ตามโจทย์ข้อ 7 SiteGate (PPE & site safety detection) และกติกากลาง G1–G12, R1–R4

## ระยะ B · Planning & Build
- วางแผน DAG (`hw/plan/blocks.json`, 12 blocks) และพัฒนาเว็บแอป Next.js + PostgreSQL + NGINX + mock-ai + unit/E2E tests

## ระยะ M · Model Training
- ตั้งค่า T0 ด้วย `t0_init.py --track a --problem 7 --nonce c3bv3nk7zkzm` (`TAG=hw-15a-c3bv3n`, `SEED=2404432068`)
- กู้คืนโค้ด Modal (`modal_app.py`, `nginx.conf`, `MODAL_TASK_ID`) และสั่งเทรน YOLO11s DDP 2× NVIDIA L4 (`30 epochs`, `sitegate_t0`) บน Modal ผ่าน `hw/app/ai/train/modal_train.py`

## ระยะ C · Deploy & Serving
- สร้าง Modal secret `hw-api-key` และ deploy `hw/app/ai/serve/modal_app.py` (2× L4, NGINX :8080 → 8 FastAPI workers `8101–8104`, `8201–8204`, `MAX_BATCH=32`)
- รัน `run_eval.py` (82 ภาพ `hidden_eval`), `run_loadgen.py --mode c3`, และ `--mode failover` (90s)
- บีบอัดไฟล์ล็อกที่เกิน 50 MB (`loadgen_raw.jsonl.gz`, `nginx_error.log.gz`) และปิด Modal app

## ระยะ D · Verification
- รัน `node --test hw/test/rules-explain.test.mjs` (ผ่าน 1/1), ตรวจ `/api/health` และ `/api/auth/me` build-stamp, และตรวจ K7 `request_id` ใน `nginx_access.log` (ผ่าน 100%)

## ระยะ E · ปิดงาน
- จัดทำ `model-card.json`, `train-config.json`, `COMPARE.md`, `SERVING.md`, `deploy/E2E.md`, `cost.md`, `DELIVERY.md` และอัปเดต `submission.json`
