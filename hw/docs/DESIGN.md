# System Design Document · SiteGate (โจทย์ 7 · แทร็ก A)

**ระบบ:** SiteGate — ตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์ก่อสร้าง (`NO-Hardhat`, `NO-Mask`, `NO-Safety Vest`, `Person`)  
**แทร็ก:** A · YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn` + Passive Failover  
**ผู้จัดทำ:** เกียรติบรรจง ชาวน่าน · **รหัสพนักงาน:** 33562 · **เลขผู้สอบ:** 15 · **Repo:** `cwn-id15-track-a`  
**ป้ายเครื่อง (`STUDENT_TAG`):** `hw-15a-c3bv3n` *(กำหนดค่าจริงจาก Nonce วัน T0)*  
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md) · `problems/07_sitegate.md` · `README.md`

---

## 1. สถาปัตยกรรมระบบ (Architecture · Mermaid 1/4)

ระบบแบ่งเป็น 2 ฝั่งที่สื่อสารกันด้วย HTTP โดยตรง (**ไม่มี message broker**):
1. **เครื่องเรา (`hw/app/docker-compose.yml`)**: เว็บ Next.js (พอร์ต `3430`), PostgreSQL 16 (เก็บข้อมูลหลัก + Outbox Queue), Outbox Dispatcher, และชุดโหมดจำลอง (`nginx`, `mock-ai-0`, `mock-ai-1`)
2. **เครื่องเช่า GPU (2× NVIDIA L4 บน Modal, โหมด `AI_MODE=gpu`, `hw/app/ai/serve/modal_app.py`)**: NGINX (พอร์ต `8080` ภายใน container, เปิดออกอินเทอร์เน็ตผ่าน HTTPS URL ของ Modal เท่านั้น) กระจายโหลดด้วย `least_conn` + Passive Failover ไปยัง FastAPI Micro-batching 8 process (`8101–8104` บน GPU 0 และ `8201–8204` บน GPU 1)

```mermaid
flowchart LR
    U["Browser / Playwright"] -->|"HTTP :3430"| WEB["Next.js Web (:3430) + Rule Engine (lib/rules.ts)"]

    subgraph LOCAL["Local Machine (docker-compose.yml)"]
        WEB <-->|"SQL + Advisory Lock"| DB["PostgreSQL 16 (Outbox + Audit Trail)"]
        WEB -->|"Save Uploads"| VOL["Volume: /data/uploads"]
        DISP["Outbox Dispatcher (G4 4:1, G5 Retry)"] <-->|"FOR UPDATE SKIP LOCKED"| DB
        DISP -->|"Read Images"| VOL
        MOCKNGX["Mock NGINX (:8080 least_conn + Failover)"]
        M0["mock-ai-0 (:8101)"]
        M1["mock-ai-1 (:8201)"]
        MOCKNGX --> M0
        MOCKNGX --> M1
        MOCKNGX -->|"access_log"| MLOG["hw/app/logs/nginx_access.log"]
    end

    subgraph GPU["Rented Node (2x L4 · Modal · STUDENT_TAG)"]
        NGX["NGINX 1.27 (:8080 least_conn + Failover)"]
        G0["GPU 0: FastAPI Micro-batch (:8101-:8104)"]
        G1["GPU 1: FastAPI Micro-batch (:8201-:8204)"]
        NGX -->|"CUDA_VISIBLE_DEVICES=0"| G0
        NGX -->|"CUDA_VISIBLE_DEVICES=1"| G1
        NGX -->|"log_format hw"| GLOG["results/serving/nginx_access.log"]
    end

    DISP -->|"AI_MODE=mock · HTTP + Bearer"| MOCKNGX
    DISP -->|"AI_MODE=gpu · HTTP + Bearer"| NGX
```

**หลักการออกแบบสำคัญ:**
- เครื่องเช่า GPU ไม่สามารถเรียกกลับมาหาเครื่องเราได้ → **Dispatcher เป็นฝ่ายเรียก NGINX เสมอ** (pull จาก PostgreSQL Outbox → push ผ่าน HTTP ไป NGINX)
- **กติกา R1–R4 และ G7 คิดที่ฝั่งเว็บ/Dispatcher เสมอ** (`web/lib/rules.ts` เป็น Single Source of Truth) ฝั่ง GPU/Mock คืนเฉพาะ `raw` และ `answer` (`P`, `NH`, `NM`, `NV`)
- สลับโหมดด้วย `.env`: `AI_MODE=mock` ชี้ `AI_BASE_URL=http://nginx:8080` · `AI_MODE=gpu` ชี้ `AI_BASE_URL=https://<workspace>--cwn-id15-track-a-serve-serve.modal.run`

---

## 2. แบบจำลองข้อมูล (ER Diagram · Mermaid 2/4)

```mermaid
erDiagram
    UNITS |o--o{ USERS : assigns
    UNITS ||--o{ BATCHES : owns
    UNITS ||--o{ ITEMS : belongs_to
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ BATCHES : submits
    USERS ||--o{ OVERRIDES : performs
    BATCHES ||--|{ ITEMS : contains
    ITEMS ||--o{ DETECTIONS : produces
    ITEMS ||--o{ OVERRIDES : audited_by

    UNITS {
        text code PK
        text name
    }
    USERS {
        int id PK
        text username UK
        text password_hash
        text role
        text unit_code FK
    }
    SESSIONS {
        text token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    BATCHES {
        uuid id PK
        text unit_code FK
        int submitted_by FK
        boolean urgent
        int item_count
        timestamptz created_at
    }
    ITEMS {
        uuid id PK
        uuid batch_id FK
        text unit_code FK
        date submit_date
        text original_filename
        text mime_type
        bigint size_bytes
        text storage_path
        boolean urgent
        text status
        text original_status
        bigint enqueue_order UK
        int seq
        int attempts
        int cnt_p
        int cnt_nh
        int cnt_nm
        int cnt_nv
        text x_upstream
        text x_request_id
        text last_error
        timestamptz created_at
        timestamptz picked_at
        timestamptz finished_at
    }
    DETECTIONS {
        bigint id PK
        uuid item_id FK
        text cls
        numeric conf
        int x1
        int y1
        int x2
        int y2
    }
    OVERRIDES {
        bigint id PK
        uuid item_id FK
        int edited_by FK
        text status_before
        text status_after
        text reason
        timestamptz edited_at
    }
    DISPATCHER_STATE {
        int id PK
        boolean paused
        int consecutive_urgent
        int next_seq
        timestamptz heartbeat_at
    }
    UPSTREAM_STATS {
        text upstream PK
        int response_count
        timestamptz last_response_at
        int fail_count
        timestamptz last_ok_at
        timestamptz last_fail_at
    }
```

**ดัชนีหลัก (Indexes) และข้อบังคับฐานข้อมูล:**
- `items_outbox_idx ON items (status, urgent DESC, created_at ASC, enqueue_order ASC) WHERE status = 'QUEUED'` — ให้ Dispatcher หยิบรายการด่วน/ปกติที่เก่าที่สุดได้แบบ `O(log N)`
- `items_unit_date_idx ON items (unit_code, submit_date, status)` — สำหรับคำนวณรายงานรายวัน G9–G11
- `items_created_desc_idx ON items (created_at DESC, id DESC)` — สำหรับหน้า `/results` แสดงรายการใหม่อยู่บน (≥ 300 แถวไม่แบ่งหน้า)
- `overrides` เป็นตาราง append-only และ `items.original_status` ถูกเขียนครั้งเดียวเมื่อได้ผลครั้งแรกจากโมเดล ไม่ถูกเขียนทับเมื่อมีการแก้ผล (G8)
- `items.submit_date` คำนวณจาก `(now() AT TIME ZONE 'Asia/Bangkok')::date` เสมอ (G9)

---

## 3. ลำดับการทำงานของระบบ (Sequence Diagram · Mermaid 3/4)

```mermaid
sequenceDiagram
    actor S as Staff (U1/U2)
    participant W as Next.js Web (:3430)
    participant DB as PostgreSQL Outbox
    participant D as Outbox Dispatcher
    participant N as NGINX least_conn (:8080)
    participant G as FastAPI GPU 0/1 or Mock
    actor R as Reviewer

    S->>W: 1. POST /api/submit (files[], urgent)
    W->>W: 2. Validate G1 (1-30), G2 (JPG/PNG <=5MB), G3 (urgent <=5)
    W->>DB: 3. Advisory lock + Check G6 (P_q + n <= 200 if normal)
    alt G6 exceeded
        W-->>S: HTTP 429 + Retry-After header (0 rows saved)
    else Valid batch
        W->>DB: 4. INSERT batch + items (status=QUEUED, attempts=0, seq=NULL)
        W-->>S: HTTP 201 Created
    end

    loop Dispatcher Worker Loop (when not paused)
        D->>DB: 5. Claim next item via G4 4:1 (FOR UPDATE SKIP LOCKED)
        Note over D,DB: Assign seq on first claim only, set PROCESSING and attempts to 1
        loop While item has no result and sends remain (at most 3)
            D->>N: 6. POST /v1/detect (Bearer AI_API_KEY, X-Attempt, file)
            N->>G: 7. least_conn forward (failover on error/timeout)
            alt HTTP 200 OK
                G-->>N: raw boxes (conf>=0.10) + answer (P, NH, NM, NV)
                N-->>D: 200 + X-Upstream + X-Request-Id
                D->>D: 8. Evaluate R1-R4 & G7 via lib/rules.ts
                D->>DB: 9. Save status, original_status, counts, detections, upstream_stats
            else Non-200 or Timeout (60s)
                N-->>D: 5xx / timeout
                D->>DB: 10. Record failure, retry same item if attempts < 3, else set ERROR
            end
        end
    end

    S->>W: 11. GET /results (own site only)
    R->>W: 12. POST /api/results/:id/override (reason >= 10 chars)
    W->>DB: 13. INSERT overrides + UPDATE items.status (keep original_status)
    R->>W: 14. GET /report and /api/report/csv
```

---

## 4. แผนภาพสถานะของรายการ (State Diagram · Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : Batch passes G1, G2, G3, G6

    QUEUED --> PROCESSING : First claim under G4, assign seq and set attempts to 1

    PROCESSING --> PROCESSING : Failed send and attempts < 3, increment attempts and retry
    PROCESSING --> ERROR : Third send failed (G5)

    PROCESSING --> INVALID : P == 0 or P >= 16 (R4, G7 highest priority)
    PROCESSING --> ALERT : Valid P and NH >= 1 or NM >= 2 or NV*100 > 50*P
    PROCESSING --> WARN : Valid P, no ALERT and NM == 1 or NV >= 1
    PROCESSING --> OK : 1 <= P <= 15 and NH == 0 and NM == 0 and NV == 0

    OK --> OK : Reviewer override G8 (original_status preserved)
    OK --> WARN : Reviewer override G8
    OK --> ALERT : Reviewer override G8
    OK --> INVALID : Reviewer override G8

    WARN --> OK : Reviewer override G8
    WARN --> ALERT : Reviewer override G8
    WARN --> INVALID : Reviewer override G8

    ALERT --> OK : Reviewer override G8
    ALERT --> WARN : Reviewer override G8
    ALERT --> INVALID : Reviewer override G8

    INVALID --> OK : Reviewer override G8
    INVALID --> WARN : Reviewer override G8
    INVALID --> ALERT : Reviewer override G8

    ERROR --> [*] : Final (Staff may re-submit new item)
```

---

## 5. API Contract · Dispatcher ↔ NGINX ↔ Upstream (Track A)

ใช้สัญญาเดียวกันทั้ง **โหมด GPU (`AI_MODE=gpu`)** และ **โหมดจำลอง (`AI_MODE=mock`)**

### 5.1 Endpoints

| Method & Path | ผู้ตอบ | Auth | วัตถุประสงค์ |
|---|---|---|---|
| `GET /lb/health` | NGINX เอง | ไม่ต้อง | ตรวจว่า NGINX เปิดรับที่พอร์ต `8080` → `200 {"status":"ok","service":"nginx"}` |
| `GET /health` | Upstream (`8101–8104`, `8201–8204` หรือ `mock-ai-0/1`) | ไม่ต้อง | ตรวจความพร้อมของแต่ละ process พร้อม `X-Upstream` |
| `POST /v1/detect` | NGINX → Upstream (`least_conn`) | `Authorization: Bearer <AI_API_KEY>` | รับภาพ 1 ไฟล์และคืนผลตรวจจับ 10 คลาส (`raw`) และ 4 คลาสหลัก (`answer`: `P`, `NH`, `NM`, `NV`) |

### 5.2 Request (`POST /v1/detect`)

- **Headers:**
  - `Authorization: Bearer <AI_API_KEY>` (NGINX ตรวจค่า key ก่อนส่งต่อ ตอบ `401` เมื่อไม่มีหรือค่าไม่ตรง ส่วน Upstream ตรวจซ้ำ)
  - `Content-Type: multipart/form-data`
  - `X-Attempt: <1|2|3>` (Dispatcher ส่งเลขรอบความพยายาม เพื่อให้ `mock-ai-0` และ `mock-ai-1` ตอบกรณี `fail2` ได้สม่ำเสมอแม้โหลดบาลานซ์สลับ container)
  - `X-Item-Id: <uuid>` (สำหรับ trace ภายใน)
- **Body:** form field `file` = ไบต์ของภาพ JPG/PNG พร้อม `filename` ดั้งเดิม (เช่น `p6_nh0_nm1_nv3.jpg`)
- **Timeout:** ฝั่ง Dispatcher ตั้ง `60,000 ms` · ฝั่ง NGINX `proxy_connect_timeout 2s; proxy_send_timeout 30s; proxy_read_timeout 60s;`

### 5.3 Response (`200 OK`)

- **Response Headers (NGINX บังคับแนบด้วย `always`):**
  - `X-Request-Id: <32-hex-chars>` (`$request_id`)
  - `X-Upstream: <upstream_addr>` (`$upstream_addr` เช่น `127.0.0.1:8101` ในโหมด GPU หรือ `172.x.x.x:8101` ใน Docker Compose mock mode)
- **Response Body (JSON):**

```json
{
  "server": "gpu0-8101",
  "mode": "micro",
  "batch_size": 4,
  "queue_ms": 2.15,
  "model_ms": 18.42,
  "raw": {
    "boxes": [
      { "cls": "Person", "conf": 0.9412, "xyxy": [42, 80, 158, 410] },
      { "cls": "NO-Mask", "conf": 0.8730, "xyxy": [78, 108, 120, 145] },
      { "cls": "NO-Safety Vest", "conf": 0.8215, "xyxy": [58, 170, 142, 290] }
    ],
    "conf_threshold": 0.25,
    "imgsz": 640
  },
  "answer": {
    "P": 6,
    "NH": 0,
    "NM": 1,
    "NV": 3
  }
}
```

- **ข้อกำหนด `raw` และ `answer` (แทร็ก A · SiteGate):**
  - `raw.boxes` เก็บทุกกรอบของทั้ง 10 คลาสที่ `conf ≥ 0.10` (`conf` ทศนิยม 4 ตำแหน่ง, `xyxy` พิกเซลภาพต้นฉบับ)
  - `raw.conf_threshold` อยู่ในช่วง `0.10–0.90` ใช้ค่าเดียวกันตลอดการวัด Baseline และโมเดลที่เทรน
  - `answer` นับเฉพาะกรอบที่ `conf ≥ raw.conf_threshold` ของ 4 คลาสหลัก: `P` (`Person`), `NH` (`NO-Hardhat`), `NM` (`NO-Mask`), `NV` (`NO-Safety Vest`) แต่ละค่าเป็นจำนวนเต็ม `0–999`
- **Error Responses:** `400` (ภาพอ่านไม่ได้), `401` (API key ขาด/ผิด), `413` (ไฟล์ใหญ่เกิน), `500` (inference ล้มเหลว หรือ mock `poison`/`fail2`), `502`/`503`/`504` (upstream ล้มหรือ timeout)

### 5.4 NGINX Configuration & Log Format (Track A Micro-batching Ports)

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-15a-c3bv3n';
access_log /root/hw/results/serving/nginx_access.log hw;   # โหมดจำลอง: /var/log/nginx/nginx_access.log -> hw/app/logs/nginx_access.log
error_log  /root/hw/results/serving/nginx_error.log warn;

upstream detect_servers {
    zone detect_servers 64k;
    least_conn;
    server 127.0.0.1:8101 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8201 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8102 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8202 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8103 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8203 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8104 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8204 max_fails=1 fail_timeout=10s;
    keepalive 64;
}
```

- ใน `location /v1/`: ตั้ง `proxy_next_upstream error timeout non_idempotent;` + `add_header X-Request-Id $request_id always;` + `add_header X-Upstream $upstream_addr always;`
- โหมด Serving ทั้ง 3 แบบ:
  - `nginx_c1.conf`: upstream `127.0.0.1:8101` ตัวเดียว (GPU 0, `MAX_BATCH=1`)
  - `nginx_c2.conf`: upstream `127.0.0.1:8101` ตัวเดียว (GPU 0, `MAX_BATCH=32`, `MAX_WAIT_MS=5`)
  - `nginx.conf` (แบบที่ 3): 8 upstreams (`8101–8104` บน GPU 0 และ `8201–8204` บน GPU 1) + `least_conn` + Failover

---

## 6. การออกแบบ Outbox และ Dispatcher (G3 · G4 · G5 · G6)

### 6.1 G3 · ชุดงานด่วน (Urgent Batch)
- ฝั่ง `POST /api/submit` ตรวจสิทธิ์ (`staff1`/`staff2` เท่านั้น) และอ่าน flag `urgent` (boolean)
- หาก `urgent = true`: ใช้เพดาน `1 ≤ n ≤ 5` (ผ่านฟังก์ชันใน `web/lib/rules.ts`) หากว่างหรือเกิน 5 ให้ตอบ `400` ทันทีโดยไม่บันทึกแถวใด
- หาก `urgent = false`: ใช้เพดาน `1 ≤ n ≤ 30` (G1)
- ทุกไฟล์ในชุดถูกตรวจ magic bytes ของ JPEG (`FF D8 FF`) หรือ PNG (`89 50 4E 47`) และขนาด `≤ 5,242,880` ไบต์ (G2) ก่อนเริ่ม `INSERT`

### 6.2 G6 · เพดานคิว 200 รายการและ HTTP 429
- ทำงานภายใน PostgreSQL transaction พร้อม `SELECT pg_advisory_xact_lock(710007)` เพื่อกัน race condition เมื่อ `staff1` และ `staff2` ส่งพร้อมกัน:
  1. หาก `urgent = true` → **ข้ามการตรวจ G6** (ไม่ถูกนับและไม่ถูกปฏิเสธ)
  2. หาก `urgent = false` → นับ `P_q = SELECT COUNT(*)::int FROM items WHERE urgent = false AND status IN ('QUEUED', 'PROCESSING')`
  3. ตรวจ `if (P_q + n > 200)`:
     - คำนวณ `excess = (P_q + n) - 200`
     - `retryAfter = Math.max(60, Math.ceil(excess / 8) * 60)`
     - `ROLLBACK` (ไม่บันทึกรายการใดและลบไฟล์ชั่วคราว)
     - ตอบ `HTTP 429 Too Many Requests` พร้อม header `Retry-After: <retryAfter>` และ JSON `{ "error": "คิวงานปกติเต็ม (เกิน 200 รายการ)", "retry_after": retryAfter }`
  4. ชุดด่วนที่ผ่าน G1–G3 หรือชุดปกติที่ `P_q + n ≤ 200` → `INSERT` ลง `batches` และ `items` (สถานะ `QUEUED`) แล้ว `COMMIT`

### 6.3 G4 · การจัดลำดับคิว 4 : 1 และ `data-seq`
- ตาราง `dispatcher_state` (1 แถว `id = 1`) เก็บ `paused`, `consecutive_urgent`, `next_seq`
- ทุกรอบการหยิบงาน (claim transaction) ใช้ `SELECT ... FROM dispatcher_state WHERE id = 1 FOR UPDATE`:
  1. หาก `paused = true` → `COMMIT` และรอ 100 ms (ไม่หยิบงานใหม่)
  2. ตรวจว่ามีรายการปกติรออยู่หรือไม่: `EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false)`
  3. ตัดสินใจเลือกกลุ่ม:
     - **กรณี A:** มีรายการปกติรออยู่ **และ** `consecutive_urgent >= 4` → เลือกรายการปกติที่เก่าที่สุด (`WHERE status = 'QUEUED' AND urgent = false ORDER BY created_at ASC, enqueue_order ASC FOR UPDATE SKIP LOCKED LIMIT 1`) แล้วตั้ง `consecutive_urgent = 0`
     - **กรณี B:** มิฉะนั้น ลองเลือกรายการด่วนที่เก่าที่สุดก่อน (`urgent = true`) → ถ้าเจอ เพิ่ม `consecutive_urgent = consecutive_urgent + 1` · ถ้าไม่เจอ เลือกรายการปกติที่เก่าที่สุดแล้วตั้ง `consecutive_urgent = 0`
  4. เมื่อหยิบครั้งแรก เพิ่ม `next_seq` ทีละ 1 ใช้ค่านั้นเป็น `seq`, ตั้ง `status = 'PROCESSING'`, `attempts = 1` และ `picked_at = now()`
  5. `COMMIT` แล้วส่ง HTTP ออกไปนอก transaction (รองรับ concurrency 4–6 worker โดยลำดับ `data-seq` ถูก serialize อย่างแม่นยำใน claim transaction)

### 6.4 G5 · ลองซ้ำสูงสุด 3 ครั้ง และ Telemetry Failover
- Dispatcher ส่งคำขอ `POST /v1/detect` ไป `AI_BASE_URL` พร้อม header `Authorization: Bearer <AI_API_KEY>` และ `X-Attempt: <item.attempts>` (timeout 60 วินาที)
- เก็บ `X-Request-Id` และ `X-Upstream` จากคำตอบตามที่ NGINX ส่งจริงทั้งเมื่อสำเร็จและล้มเหลว
- อัปเดตตาราง `upstream_stats` ตาม upstream ที่ตอบจริง: เพิ่ม `response_count` และ `last_response_at` เมื่อ upstream ตอบ HTTP, อัปเดต `last_ok_at` เมื่อสำเร็จ หรือ `last_fail_at` เมื่อคำขอล้มเหลว
- **เมื่อสำเร็จ (HTTP 200 และแปลง JSON ได้):**
  - เรียก `evaluateStatus({ P, NH, NM, NV })` จาก `web/lib/rules.ts` (R1–R4 + G7)
  - บันทึก `status = computed`, `original_status = computed`, `cnt_p`, `cnt_nh`, `cnt_nm`, `cnt_nv`, `detections`, `finished_at = now()`
- **เมื่อล้มเหลว (HTTP ≠ 200 หรือ timeout 60s หรือ network error):**
  - หาก `attempts < 3`: คงสถานะ `PROCESSING`, เพิ่ม `attempts` ในฐานข้อมูลแล้วส่งซ้ำด้วย `X-Attempt` ใหม่ (คง `seq` เดิมและไม่เปลี่ยนตัวนับ G4)
  - หาก `attempts >= 3`: ตั้ง `status = 'ERROR'`, `original_status = 'ERROR'`, `finished_at = now()` (ไม่มีครั้งที่ 4; ผู้ส่งงานส่งภาพใหม่ได้เป็นรายการใหม่)

### 6.5 การคำนวณ `data-state` ของ `upstream-row` บนหน้า `/telemetry`
- `data-upstream` = ค่าเดียวกับ `X-Upstream`
- `data-count` = `response_count` ตั้งแต่ reset ล่าสุด
- `data-state` = `"down"` เมื่อ **(ก)** คำขอล่าสุดที่ส่งไป upstream นี้ล้มเหลว (`last_fail_at > last_ok_at` หรือไม่เคย `ok` แต่มี `fail`) **หรือ (ข)** ไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมีคำตอบในช่วงนั้น · มิฉะนั้นเป็น `"up"`

---

## 7. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

### ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ต้องตอบ `200` พร้อม `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่ต้องแก้ไฟล์ใด
- ค่าใน `hw/app/.env.example` (โหมดจำลอง):
  - `AI_MODE=mock`
  - `AI_BASE_URL=http://nginx:8080`
  - `AI_API_KEY=hw-mock-api-key`
  - `ENABLE_TEST_API=1`
  - `TEST_KEY=hw-test-key`
  - `BUG_MODE=0`
  - `MOCK_DELAY_MS=200`
  - `STUDENT_TAG=hw-15a-c3bv3n`
  - `VAST_INSTANCE_ID=` (ว่างในโหมด mock, ใส่ `MODAL_TASK_ID` ของ container serve ในโหมด GPU — ชื่อตัวแปรคงเดิมเพื่อไม่ต้องแก้โค้ดเว็บ)
  - `TZ=Asia/Bangkok`
- service ใน `docker-compose.yml` ใช้ชื่อตรงตามข้อกำหนด: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1`
- NGINX ของโหมดจำลองใช้ `least_conn` + Failover และ `log_format hw` เขียนล็อกที่ `hw/app/logs/nginx_access.log` (mount ออกมานอก container)
- ชุดขนาด 30 รายการต้องได้สถานะสุดท้ายครบภายใน **60 วินาที**

### ส่วนที่ 2 · บัญชีทดสอบ

รหัสผ่านของทุกบัญชีคือ `Hw-test-pass` (ใช้ได้เฉพาะโหมดจำลอง · seed อัตโนมัติตอนเริ่มระบบ):

| ชื่อผู้ใช้ | บทบาท (`role`) | หน่วยงาน (`unit`) | สิทธิ์การใช้งาน |
|---|---|---|---|
| `staff1` | `staff` (ผู้ส่งงาน · หัวหน้ากะไซต์ 1) | `U1` | `/submit`, `/results` (เฉพาะ `U1`) |
| `staff2` | `staff` (ผู้ส่งงาน · หัวหน้ากะไซต์ 2) | `U2` | `/submit`, `/results` (เฉพาะ `U2`) |
| `reviewer1` | `reviewer` (ผู้ตรวจทาน · ผู้จัดการความปลอดภัย) | ทุกหน่วยงาน (`NULL`) | `/results` (ทั้ง 2 ไซต์ + แก้ผล), `/report` (+ CSV) |
| `admin1` | `admin` (ผู้ดูแลระบบ · เจ้าหน้าที่ไอที) | — (`NULL`) | `/telemetry` อย่างเดียว |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- **`mock-ai-0` และ `mock-ai-1`:**
  - ใช้ API contract เดียวกับฝั่ง GPU (`GET /health`, `POST /v1/detect`, ตรวจ `Authorization: Bearer <AI_API_KEY>`)
  - หน่วงเวลา `MOCK_DELAY_MS` มิลลิวินาทีต่อรายการ (ค่าเริ่มต้น `200`)
  - อ่านผลจากชื่อไฟล์หลังตัด path และนามสกุลสุดท้าย (อนุญาตส่วนต่อท้าย เช่น `_a` ก่อนนามสกุล):
    1. มีคำว่า `poison` (case-insensitive) → ตอบ `HTTP 500` ทุกครั้ง
    2. มีคำว่า `fail2` (case-insensitive) → ใช้ `X-Attempt`: รอบ 1 และ 2 ตอบ `HTTP 500`, รอบ ≥ 3 ตอบ `HTTP 200` ปกติ
    3. แยกค่า 4 คลาสด้วย regex `^p([0-9]+)_nh([0-9]+)_nm([0-9]+)_nv([0-9]+)` (แต่ละค่า `0–999`) หากไม่ตรงรูปแบบใช้ค่าตั้งต้น **`p3_nh0_nm0_nv0`** (`{"P": 3, "NH": 0, "NM": 0, "NV": 0}`)
    4. สร้าง `raw.boxes` จำนวนตรงตาม `answer` (แต่ละกรอบ `conf: 0.9000 ≥ 0.25`)
- **Test APIs** (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี header `X-Test-Key: hw-test-key` มิฉะนั้นตอบ `403`):

| API | ผล |
|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล ประวัติแก้ผล `upstream_stats` และรายงานทั้งหมด คงบัญชีผู้ใช้ · ตั้ง Dispatcher เป็นทำงาน (`paused = false`) · ตั้ง `consecutive_urgent = 0` และเลข `data-seq` กลับเป็น `0` |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิดการหยิบงานของ Dispatcher (ใช้ทดสอบ G4 และ G6: หยุด → ส่งชุด → เปิด) |

### ส่วนที่ 4 · หน้าเว็บ, `data-testid` และแอตทริบิวต์ `data-*`

| หน้า | เส้นทาง | `data-testid` ที่ต้องมี | ข้อกำหนดเพิ่มเติม |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` | รหัสผิดแสดงข้อความใน `login-error` |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple>`) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` | ผิด G1/G2/G3/G6 ปฏิเสธทั้งชุดและแสดงใน `submit-error` |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 รายการ) · ปุ่ม `override-open` ในแถว (เห็นเฉพาะ `reviewer1`) | แสดงทุกแถวที่มีสิทธิ์ในหน้าเดียวไม่แบ่งหน้า (≥ 300 แถว) ใหม่อยู่บน |
| แก้ผล | กล่องโต้ตอบใน `/results` | `override-status` (select) · `override-reason` · `override-submit` · `override-error` | เหตุผล < 10 ตัวอักษร (หลัง trim) แสดง `override-error` |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อ 1 ไซต์) · `report-export-csv` | เปิดมาเป็นวันนี้ตาม `Asia/Bangkok` · `total = OK + WARN + ALERT + INVALID + ERROR` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` (จำนวนรายการปกติที่ `QUEUED` + `PROCESSING`) · `upstream-row` (1 แถวต่อ 1 upstream) | อัปเดตสด (polling ทุก 2 วินาที) |
| ทุกหน้า | Footer | `build-stamp` | แสดง `STUDENT_TAG` · `AI_MODE` · short commit · เวลา UTC ของเซิร์ฟเวอร์ (โหมด GPU แสดง Modal task id ด้วย) |

| องค์ประกอบ | แอตทริบิวต์ที่ต้องมี |
|---|---|
| `result-row` | `data-item` (ชื่อไฟล์เดิม) · `data-unit` (`U1`/`U2`) · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` · `data-seq` (เริ่มที่ 1 เพิ่มทีละ 1 ทั้งระบบ · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (`0`–`3`) · `data-upstream` · `data-request-id` |
| `report-row` | `data-unit` (`U1`/`U2`) · `data-ok-rate` (เช่น `90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up`/`down`) · `data-count` (จำนวนคำตอบที่ได้จาก upstream นี้ตั้งแต่ reset) |

- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้าใด ต้องถูกพากลับ `/login` หรือได้รหัส `403`
- การปฏิเสธตาม G6 ต้องตอบ HTTP `429` พร้อม header `Retry-After` ที่ API ส่งชุด และไม่บันทึกรายการใด

### ส่วนที่ 5 · ตาราง V1–V17 (สิ่งที่ชุดทดสอบของผู้สอนตรวจ · หมวด V · 22 คะแนน · K14)

| รหัส | ทดสอบอะไร | กติกา | คะแนน | กลไกที่ออกแบบรองรับ |
|---|---|---|---|---|
| **V1** | เปิดระบบได้ · `/api/health` · ล็อกอินครบ 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | — | 1 | `docker-compose.yml` พอร์ต 3430 · auto-migrate + seed · `/api/auth/login` · `mock-ai` |
| **V2** | กติกา R1 ที่ค่าขอบ 3 จุด (`NH = 0, 1, 2`) | R1 | 2 | `evaluateStatus()` ใน `web/lib/rules.ts` |
| **V3** | กติกา R2 ที่ค่าขอบ 3 จุด (`NM = 0, 1, 2, 3`) | R2 | 2 | `evaluateStatus()` ใน `web/lib/rules.ts` |
| **V4** | กติกา R3 ที่ค่าขอบ 3 จุด (`NV/P = 25%, 50%, 75%`) | R3 | 2 | เทียบจำนวนเต็ม `NV * 100 > 50 * P` ใน `web/lib/rules.ts` |
| **V5** | กติกา R4 ที่ค่าขอบ 3 จุด (`P = 0, 1, 2` และ `15, 16, 17`) | R4 | 2 | ตรวจ `P === 0 \|\| P >= 16` ใน `web/lib/rules.ts` |
| **V6** | รายการที่เข้าหลายเงื่อนไขได้สถานะตามลำดับ (`p16_nh1_nm0_nv0` → `INVALID`, `p5_nh0_nm1_nv3` → `ALERT`) | G7 | 1 | ลำดับ `INVALID > ALERT > WARN > OK` ใน `evaluateStatus()` |
| **V7** | ขนาดชุด 30 และ 31 · ขนาดรายการพอดี 5 MB (`5,242,880` ไบต์) และเกิน 1 ไบต์ | G1 · G2 | 1 | ตรวจ magic bytes + ขนาด + จำนวนแบบ atomic ใน `POST /api/submit` |
| **V8** | ชุดด่วน 5 รายการรับ · 6 รายการปฏิเสธ · `data-urgent` ถูก | G3 | 1 | ตรวจ `MAX_URGENT_BATCH = 5` ใน `web/lib/rules.ts` |
| **V9** | หยุด Dispatcher → ส่งปกติ 10 และด่วน 5 + 5 → เปิด → ตรวจ `data-seq` ว่าไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 | G4 | 1 | `POST /api/test/dispatcher` + serialized claim transaction ใน `dispatcher_state` |
| **V10** | `fail2` ได้ผลปกติ `data-attempts` = 3 · `poison` ได้ `ERROR` `data-attempts` = 3 · รายการอื่นในชุดได้ผลครบ | G5 | 1 | Header `X-Attempt` + retry loop สูงสุด 3 ครั้ง |
| **V11** | หยุด Dispatcher → ค้าง 200 รับ · รายการที่ 201 ได้ 429 + `Retry-After: 60` · ชุดด่วนยังรับ | G6 | 1 | `pg_advisory_xact_lock` + สูตร `max(60, ceil((P_q+n-200)/8)*60)` |
| **V12** | การแก้ผล: สิทธิ์ `reviewer1` · เหตุผล 9 · 10 · 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 | `[...reason.trim()].length >= 10` + append-only `overrides` |
| **V13** | อัตราปกติและสีแดงที่ค่าขอบ 3 จุด (`89.9% / 90.0% / 90.1%`) · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล (1) · ไฟล์ CSV คอลัมน์ถูกและตัวเลขตรงกับ `report-row` (1) | G9 · G10 · G11 | 2 | ปัดครึ่งขึ้นเป็นหน่วย 0.1% เทียบจำนวนเต็ม `rate10 < 900` + `/api/report/csv` 9 คอลัมน์ |
| **V14** | `staff2` ไม่เห็นรายการของ `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 | `lib/access.ts` ตรวจทั้ง middleware/page และทุก API route |
| **V15** | ส่ง 30 รายการ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ และ `nginx_access.log` มี upstream 2 ที่อยู่ | — | 1 | NGINX `least_conn` + `mock-ai-0`/`mock-ai-1` + `upstream_stats` |
| **V16** | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → ได้สถานะสุดท้ายที่ไม่ใช่ `ERROR` ครบ 20 | — | 1 | `proxy_next_upstream error timeout non_idempotent` + `max_fails=1 fail_timeout=10s` |
| **V17** | เปิดเว็บด้วย `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (ในกลุ่ม R1–R4 และ G3–G6) | — | 1 | `web/lib/rules.ts` อ่าน `BUG_MODE` ฝังบั๊กขอบ 3 จุด (R3, R4, G3) ตาม `BUGS-SECRET.md` |
