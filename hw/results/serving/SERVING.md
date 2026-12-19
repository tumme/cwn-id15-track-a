# SERVING — Track A · ข้อ 7 SiteGate (`hw-15a-c3bv3n`)

เครื่อง: Modal `A10G:2` (NVIDIA A10 24 GB × 2) instance `ta-01MA5C2HSFBCTX4856WSZNMK2R` · โมเดล `best.pt` (YOLO11s fine-tune) · ตัวเลขทั้งหมดมาจาก [`summary.json`](summary.json) และ `heartbeat.jsonl` ของ branch `evidence-live`

SLO ของข้อ 7: p95 ของ `latency_ms` ≤ **500 ms** และ error rate < **1%** · loadgen ยิงที่ `http://127.0.0.1:8080` (NGINX) บนเครื่องเดียวกัน ขั้นละ warm-up 10 วินาที + วัด 60 วินาที

## ความจุ 3 แบบ

| แบบ | การตั้งค่า | ความจุ (N สูงสุดที่ผ่าน SLO) | p95 ที่ความจุ | throughput ที่ความจุ | ขั้นแรกที่ไม่ผ่าน |
|---|---|---:|---:|---:|---|
| `c1` | 1 process บน GPU 0 · `MAX_BATCH=1` | **32** | 363.21 ms | 93.617 req/s | N=48: p95 528.29 ms |
| `c2` | 1 process บน GPU 0 · micro-batching `MAX_BATCH=32` · รอ 5 ms | **48** | 496.03 ms | 141.15 req/s | N=64: p95 585.57 ms |
| `c3` | 8 process (GPU 0: 8101–8104 · GPU 1: 8201–8204) · `MAX_BATCH=32` · รอ 5 ms · NGINX `least_conn` | **192** | 460.79 ms | 547.317 req/s | N=256: p95 610.37 ms |

- อัตราส่วน `c2 ÷ c1` = 48 ÷ 32 = **1.50**
- อัตราส่วน `c3 ÷ c2` = 192 ÷ 48 = **4.00**
- ทุกขั้นที่รันมี error rate 0.0%

## ค่าที่ตั้งจริง

| ค่า | ใช้จริง | ที่มา |
|---|---|---|
| จำนวน process | c1 = 1 · c2 = 1 · c3 = 4 ต่อ GPU (รวม 8) | `app/ai/serve/launch_2gpu.sh` |
| `MAX_BATCH` | c1 = 1 · c2/c3 = 32 | `launch_2gpu.sh` |
| เวลารอรวม batch | 5 ms (`BATCH_WAIT_MS`) | `app/ai/serve/server.py` |
| `conf_threshold` | 0.25 (ส่ง `raw` ทุกกรอบที่ conf ≥ 0.10) | `server.py` · `train-config.json` |
| `max_fails` · `fail_timeout` | `max_fails=1 fail_timeout=30s` ทุก server | [`nginx.conf`](nginx.conf) · [`nginx_c1.conf`](nginx_c1.conf) · [`nginx_c2.conf`](nginx_c2.conf) |
| retry ของ NGINX | `proxy_next_upstream error timeout non_idempotent` · `proxy_next_upstream_tries 0` (ลองได้ทุก server) | `nginx.conf` |
| สถานะ upstream ร่วมกันทุก worker | `zone track_a_c3 256k` | `nginx.conf` |

ไฟล์ `nginx*.conf` ใน repo ใส่ `YOUR_API_KEY` แทนค่าจริง

## คอขวด

1. **c1 ติดที่การทำทีละรูปใน process เดียว:** throughput คงที่ราว 93–100 req/s ตั้งแต่ N=2 ถึง N=48 (99.333 → 99.6 req/s) แต่ p95 โตตาม N (24.66 ms ที่ N=2 → 363.21 ms ที่ N=32 → 528.29 ms ที่ N=48) แปลว่าคำขอแค่ต่อคิวรอ · GPU 0 ใช้เฉลี่ยเพียง 32.1% (สูงสุด 41%) ช่วง c1 จาก heartbeat จึงไม่ใช่ GPU ที่เต็ม
2. **c2 ช่วยได้จาก batching แต่ยังติดที่ process เดียว:** throughput ขึ้นเป็นราว 141 req/s ตั้งแต่ N=8 (142.017) แล้วไม่ขึ้นอีก (N=96 ได้ 140.817) ขณะที่ GPU 0 เฉลี่ย 33.1% (สูงสุด 88%) · ส่วนที่ทำบน CPU ใน process เดียว (ถอดรหัสภาพ เตรียมภาพ HTTP) เป็นตัวจำกัด
3. **c3 กระจาย 8 process บน 2 GPU:** throughput ขึ้นถึง 547.317 req/s ที่ N=192 (3.9 เท่าของ c2) · GPU 0 และ GPU 1 ใช้เฉลี่ย 64.5% และ 65.0% (สูงสุด 100% ทั้งคู่) · จาก N=192 ไป N=256 throughput เพิ่มแค่ 1% (547.317 → 552.617) แต่ p95 ขึ้นจาก 460.79 เป็น 610.37 ms จึงอิ่มตัวแล้ว
4. ข้อเสนอถ้าต้องการความจุเพิ่ม: เพิ่ม process ต่อ GPU หรือย้ายการถอดรหัสภาพไป GPU เพราะ GPU ยังไม่เต็มตลอดเวลาในทุกแบบ

## Failover

| เรื่อง | ค่า |
|---|---|
| ผู้ใช้พร้อมกัน N_f | max(1, ⌊192 × 0.5⌋) = **96** |
| เวลาเริ่ม | 2026-12-18T20:51:05.397Z |
| หยุดกลุ่ม GPU 1 (8201–8204) | 2026-12-18T20:51:35.398Z (วินาทีที่ 30) |
| error ช่วง [0, 30) · [30, 40) · [40, 90) | 0 · 0 · **0** → ผ่าน |
| `nginx_error.log` | `connect() failed (111: Connection refused) while connecting to upstream` เวลา 2026/12/18 20:51:35 (ภายใน 1 วินาทีหลังหยุด) |
| heartbeat | หน่วยความจำ GPU 1 จาก 5603 MB เหลือ 4 MB ในรอบ heartbeat ถัดไป (4.5 วินาทีหลังหยุด) |

ภาพหน้าเว็บระหว่างโหลดและ failover: [`evidence/gif/gpu-load.gif`](../../evidence/gif/gpu-load.gif) · [`evidence/gif/gpu-failover.gif`](../../evidence/gif/gpu-failover.gif)
