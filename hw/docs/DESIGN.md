# System Design · SiteGate (แทร็ก A ข้อ 7 · ผู้สอบ 15)

**ระบบ:** SiteGate — หัวหน้ากะอัปโหลดภาพคนงานหน้าประตูไซต์เป็นชุด → ตรวจ `Person` · `NO-Hardhat` · `NO-Mask` · `NO-Safety Vest` → สถานะต่อภาพ (R1–R4 · G7) → ผู้จัดการความปลอดภัยแก้ผลได้ → รายงานรายวันต่อไซต์
**แทร็ก:** A · `yolo11s.pt` Fine-tune · FastAPI Micro-batching · NGINX 1.27 `least_conn` + Passive Failover · GPU บน Modal `A10G:2` (1 container ตลอดงาน)
**ค่าประจำข้อ:** nonce `c3bv3nk7zkzm` · `SEED = 2404432068` · ป้ายเครื่อง / `STUDENT_TAG` = `hw-15a-c3bv3n`
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) (FR-01…FR-17 · G1–G12 · R1–R4 · NFR-01…NFR-10) · [USER-STORIES.md](USER-STORIES.md) · [TEST-DATA.md](TEST-DATA.md) · `BUGS-SECRET.md` (แยกไฟล์)

เอกสารนี้เป็น **สัญญาที่บล็อกสร้างโค้ดต้องทำตาม**: ชื่อ service · ชื่อตาราง · ชื่อ endpoint · header · `data-testid` · อัลกอริทึม G3–G6 ถ้าบล็อกใดต้องเปลี่ยน ให้แก้เอกสารนี้ก่อน

| หัวข้อ | เนื้อหา | เกณฑ์ |
|---|---|---|
| [1](#1-สถาปัตยกรรม-architecture--mermaid-14) | Architecture (Mermaid 1/4) | A3a |
| [2](#2-แบบจำลองข้อมูล-er--mermaid-24) | ER (Mermaid 2/4) | A3a |
| [3](#3-ลำดับการทำงาน-sequence--mermaid-34) | Sequence (Mermaid 3/4) | A3a |
| [4](#4-สถานะของรายการ-state--mermaid-44) | State (Mermaid 4/4) | A3a |
| [5](#5-api-contract--dispatcher--nginx--upstream) | API contract Dispatcher ↔ NGINX ↔ upstream | A3b |
| [6](#6-outbox-และ-dispatcher--g3--g4--g5--g6) | Outbox และ Dispatcher · G3 · G4 · G5 · G6 | A3b |
| [7](#7-api-ของเว็บและการควบคุมสิทธิ์-g12) | API ของเว็บ · สิทธิ์ G12 | — |
| [8](#8-กติกาและรายงาน-r1r4--g7--g8--g9g11) | โมดูลกติกา · R1–R4 · G7–G11 · `BUG_MODE` | — |
| [9](#9-ข้อกำหนดของเว็บเพื่อการตรวจ-ครบ-5-ส่วน) | ข้อกำหนดของเว็บเพื่อการตรวจ (5 ส่วน · ทุก `data-testid`) | A3c |
| [10](#10-โหมด-gpu-บน-modal) | โหมด GPU บน Modal | — |
| [11](#11-โครงโค้ดใต้-hwapp-และตารางตามรอย) | โครงโค้ด · ตารางตามรอยกติกา → ส่วนประกอบ | — |

---

## 1. สถาปัตยกรรม (Architecture · Mermaid 1/4)

2 ฝั่งคุยกันด้วย HTTP โดยตรง **ไม่มีโบรกเกอร์ข้อความ** · ตาราง `items` ใน PostgreSQL เป็นคิวงาน (Outbox) · **Dispatcher เป็นฝ่ายเรียก NGINX เสมอ** เพราะเครื่องที่เช่าเรียกกลับมาหาเครื่องเราไม่ได้

```mermaid
flowchart LR
    B["Browser / Playwright"] -->|"HTTP :3430 (CI) / :3431 (laptop)"| WEB

    subgraph LOCAL["Laptop / GitHub Actions · docker compose project app"]
        WEB["web · Next.js 15 :3430<br/>pages + /api/* + lib/rules.ts"]
        DISP["Dispatcher · K=4 async workers<br/>(started in web process)"]
        DB[("db · PostgreSQL 16<br/>items = Outbox<br/>overrides · attempts · upstream_stats")]
        WEB <-->|"SQL · pg_advisory_xact_lock (G6)"| DB
        DISP <-->|"claim FOR UPDATE SKIP LOCKED (G4)"| DB
        WEB -.->|"same Node process"| DISP
        subgraph MOCK["AI_MODE=mock"]
            NGXM["nginx · 1.27 :8080<br/>least_conn + failover<br/>API key check"]
            M0["mock-ai-0 :8101"]
            M1["mock-ai-1 :8201"]
            NGXM --> M0
            NGXM --> M1
        end
        NGXM -->|"log_format hw"| LOGM["hw/app/logs/nginx_access.log<br/>nginx_error.log"]
    end

    subgraph GPU["Modal container A10G:2 · hw-15a-c3bv3n (AI_MODE=gpu)"]
        TUN["modal.forward(8080)<br/>https tunnel"]
        NGXG["NGINX 1.27 :8080<br/>least_conn + failover<br/>API key check"]
        G0["GPU 0 · CUDA_VISIBLE_DEVICES=0<br/>FastAPI micro-batch :8101-8104"]
        G1["GPU 1 · CUDA_VISIBLE_DEVICES=1<br/>FastAPI micro-batch :8201-8204"]
        LG["eval + loadgen<br/>-> http://127.0.0.1:8080"]
        REC["recorder.py<br/>heartbeat -> evidence-live"]
        TUN --> NGXG
        NGXG --> G0
        NGXG --> G1
        LG --> NGXG
        NGXG -->|"log_format hw"| LOGG["/root/hw/results/serving/<br/>nginx_access.log · nginx_error.log"]
    end

    DISP -->|"POST /v1/detect + Bearer AI_API_KEY<br/>AI_BASE_URL=http://nginx:8080"| NGXM
    DISP -->|"POST /v1/detect + Bearer AI_API_KEY<br/>AI_BASE_URL=https://...modal.run"| TUN
```

| ส่วน | ที่อยู่ | หน้าที่ | Requirement |
|---|---|---|---|
| `web` | container `web` · พอร์ตใน container `3430` | หน้าเว็บทั้งหมด · API · ตรวจสิทธิ์ · ตรวจ G1–G3 · G6 · **คิดสถานะ R1–R4 · G7** (`lib/rules.ts`) · รายงาน G9–G11 · `/telemetry` | FR-01…FR-11 · FR-13 · FR-14 |
| Dispatcher | ใน process เดียวกับ `web` (เริ่มจาก `instrumentation.ts`) · K = `DISPATCHER_CONCURRENCY` (ค่าตั้งต้น 4) worker | หยิบรายการจาก Outbox ตาม G4 · ส่ง HTTP ไป NGINX · ลองซ้ำ G5 · บันทึกผลและ header | FR-04 · FR-05 |
| `db` | container `db` (`postgres:16-alpine`) · ไม่เปิดพอร์ตออกนอก compose | บัญชี · รายการ · ภาพ (bytea) · ผลของโมเดล · ประวัติการแก้ผล · ประวัติการส่งแต่ละครั้ง · สถานะ Dispatcher | FR-03 |
| `nginx` | container `nginx` (`nginx:1.27-alpine`) | ตรวจ API key · `least_conn` · Failover · แนบ `X-Request-Id` · `X-Upstream` · `X-Upstream-Status` · ล็อกรูปแบบ `hw` | FR-12 · NFR-09 |
| `mock-ai-0` · `mock-ai-1` | container · พอร์ต `8101` และ `8201` (เลียนแบบกลุ่ม GPU 0 / GPU 1) | ตอบตาม API contract เดียวกับ GPU จากชื่อไฟล์ · `poison` · `fail2` · หน่วง `MOCK_DELAY_MS` | FR-12 |
| GPU server | Modal container · `ai/serve/` | FastAPI + micro-batching ของ `best.pt` · 4 process ต่อ GPU | FR-16 |

หลักการ
1. **กติกาคิดที่เว็บที่เดียว** — upstream (mock หรือ GPU) ส่งกลับเฉพาะ `raw` + `answer` · `lib/rules.ts` เป็นโค้ดชุดเดียวทั้ง 2 โหมด
2. **สลับโหมดด้วย `.env` เท่านั้น** — `AI_MODE` · `AI_BASE_URL` · `AI_API_KEY` (NFR-10) ไม่แก้โค้ด
3. **ห้ามเพิ่ม service นอกรายชื่อ** `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` — Dispatcher จึงอยู่ใน container `web`

---

## 2. แบบจำลองข้อมูล (ER · Mermaid 2/4)

```mermaid
erDiagram
    UNITS ||--o{ USERS : "staff belongs to"
    UNITS ||--o{ BATCHES : owns
    UNITS ||--o{ ITEMS : owns
    USERS ||--o{ BATCHES : submits
    USERS ||--o{ OVERRIDES : performs
    BATCHES ||--|{ ITEMS : contains
    ITEMS ||--|| ITEM_BLOBS : "image bytes"
    ITEMS ||--o{ ATTEMPTS : "sent as (max 3)"
    ITEMS ||--o{ OVERRIDES : "audited by"

    UNITS {
        text code PK "U1 or U2"
        text name "site 1 or site 2"
    }
    USERS {
        int id PK
        text username UK
        text password_hash "scrypt"
        text role "staff reviewer admin"
        text unit_code FK "null for reviewer and admin"
    }
    BATCHES {
        bigint id PK
        text unit_code FK
        int submitted_by FK
        boolean urgent
        int item_count "1-30, urgent 1-5"
        timestamptz received_at
    }
    ITEMS {
        bigint id PK "identity = receive order"
        bigint batch_id FK
        text unit_code FK
        text filename "data-item"
        boolean urgent "data-urgent"
        text status "QUEUED PROCESSING OK WARN ALERT INVALID ERROR"
        text original_status "first final status, never overwritten"
        int seq UK "data-seq, null until first pick"
        int attempts "0-3, data-attempts"
        int p_count "P"
        int nh_count "NH"
        int nm_count "NM"
        int nv_count "NV"
        jsonb raw "boxes conf_threshold imgsz"
        text x_upstream "last X-Upstream as received"
        text request_id "last X-Request-Id as received"
        text last_error
        timestamptz received_at
        date submit_date "Asia/Bangkok date of received_at"
        timestamptz picked_at
        timestamptz lease_until "crash recovery"
        timestamptz finished_at
    }
    ITEM_BLOBS {
        bigint item_id PK,FK
        text mime "image/jpeg or image/png"
        int size_bytes "max 5242880"
        bytea bytes
    }
    ATTEMPTS {
        bigint id PK
        bigint item_id FK
        int attempt_no "1-3"
        int http_status "0 when no response"
        text x_upstream
        text x_upstream_status
        text request_id
        text error
        timestamptz t_send
        timestamptz t_recv
    }
    OVERRIDES {
        bigint id PK
        bigint item_id FK
        int edited_by FK
        text status_before
        text status_after
        text reason "10 or more code points after trim"
        timestamptz edited_at
    }
    DISPATCHER_STATE {
        int id PK "always 1"
        boolean paused
        int urgent_streak "consecutive urgent picks (G4)"
        int next_seq "last seq given, reset to 0"
        int epoch "incremented by test reset"
    }
    UPSTREAM_STATS {
        text upstream PK "same text as X-Upstream entry"
        int response_count "data-count"
        timestamptz last_response_at
        boolean last_failed
        int epoch
    }
```

ข้อบังคับและดัชนี (ไฟล์ `web/db/schema.sql`)

| เรื่อง | ข้อกำหนด |
|---|---|
| ค่าที่อนุญาต | `CHECK (status IN ('QUEUED','PROCESSING','OK','WARN','ALERT','INVALID','ERROR'))` · `CHECK (attempts BETWEEN 0 AND 3)` · `CHECK (role IN ('staff','reviewer','admin'))` · `CHECK (size_bytes <= 5242880)` · **ไม่มี** `CHECK` ของจำนวนรายการในชุดด่วน (G3 ตรวจที่ `validateBatch()` ที่เดียว · หัวข้อ 8) |
| คิวที่ Dispatcher อ่าน | `CREATE INDEX items_queue ON items (urgent, received_at, id) WHERE status = 'QUEUED'` |
| G6 | `CREATE INDEX items_pending_normal ON items (status) WHERE urgent = false AND status IN ('QUEUED','PROCESSING')` |
| หน้า `/results` | `CREATE INDEX items_newest ON items (unit_code, received_at DESC, id DESC)` |
| รายงาน | `CREATE INDEX items_report ON items (submit_date, unit_code, status)` · `submit_date` เขียนตอน INSERT = `(received_at AT TIME ZONE 'Asia/Bangkok')::date` (ไม่ขึ้นกับ TZ ของเครื่อง · NFR-10) |
| `seq` | `UNIQUE (seq)` · ให้ค่าใน claim transaction จาก `dispatcher_state.next_seq + 1` เท่านั้น |
| ประวัติแก้ผล | `overrides` INSERT อย่างเดียว (ไม่มี UPDATE / DELETE ในโค้ด ยกเว้น test reset) · `items.original_status` เขียนครั้งเดียวด้วย `COALESCE(original_status, $new)` |
| ภาพ | เก็บใน `item_blobs.bytes` (bytea) ในธุรกรรมเดียวกับ `items` → ชุดที่ถูกปฏิเสธไม่เหลือไฟล์ค้าง · test reset ล้างได้ด้วย `TRUNCATE` |
| บัญชี | seed ตอนเริ่ม `web`: `units` (`U1` ไซต์ 1 · `U2` ไซต์ 2) และ 4 บัญชี (หัวข้อ [9.2](#92--บัญชีทดสอบ)) · `INSERT … ON CONFLICT DO NOTHING` |

session ไม่ได้เก็บในฐานข้อมูล: ใช้ cookie `sg_session` แบบลงลายมือชื่อ (หัวข้อ [7.1](#71-การยืนยันตัวตน))

---

## 3. ลำดับการทำงาน (Sequence · Mermaid 3/4)

ครอบคลุม: ส่งชุด (G1–G3 · G6) → Dispatcher หยิบ (G4) → ส่ง + Failover ที่ NGINX → ลองซ้ำ (G5) → คิดสถานะ (R1–R4 · G7) → ดูผล → แก้ผล (G8)

```mermaid
sequenceDiagram
    autonumber
    actor S as staff1 / staff2
    participant W as web (Next.js :3430)
    participant DB as PostgreSQL (Outbox)
    participant D as Dispatcher worker
    participant N as NGINX :8080
    participant U as upstream (mock-ai or GPU)
    actor R as reviewer1

    S->>W: POST /api/batches (files[], urgent)
    W->>W: check role = staff, G1 size, G2 type and bytes, G3 urgent max 5
    alt G1 / G2 / G3 fails
        W-->>S: 400 {code, message} -> submit-error (0 rows)
    else valid
        W->>DB: BEGIN + pg_advisory_xact_lock(70706)
        opt normal batch
            W->>DB: P = count normal QUEUED + PROCESSING
        end
        alt normal and P + n > 200
            W->>DB: ROLLBACK
            W-->>S: 429 + Retry-After -> submit-error (0 rows)
        else accepted
            W->>DB: INSERT batch, items (QUEUED, attempts 0, seq null), item_blobs
            W->>DB: COMMIT
            W-->>S: 201 {batch_id, items}
        end
    end

    loop each worker while not paused
        D->>DB: claim tx - lock dispatcher_state, pick by G4, SKIP LOCKED
        DB-->>D: item (PROCESSING, seq = next_seq + 1)
        loop attempt 1..3 until success (G5)
            D->>DB: attempts = attempt, lease_until = now + 90s
            D->>N: POST /v1/detect, Bearer key, X-Attempt, X-Item-Id, file
            N->>N: check API key (401 if wrong)
            N->>U: least_conn pick
            alt connect error or timeout
                N->>U: proxy_next_upstream to other server
            end
            U-->>N: 200 {raw, answer} or 500
            N-->>D: response + X-Request-Id + X-Upstream + X-Upstream-Status
            D->>DB: INSERT attempts row, update upstream_stats
            alt 200 and answer valid
                D->>D: status = evaluateStatus(answer) (R1-R4, G7)
                D->>DB: status = original_status = result, counts, raw, headers
            else failed and attempt below 3
                D->>D: wait 250 ms x attempt
            else failed on attempt 3
                D->>DB: status = original_status = ERROR
            end
        end
    end

    S->>W: GET /results (poll /api/items every 1 s)
    W->>DB: SELECT items of own unit, newest first
    W-->>S: result-row list with data-* attributes
    R->>W: POST /api/items/{id}/override {status, reason}
    W->>W: role = reviewer, reason 10+ code points (G8)
    W->>DB: INSERT overrides, UPDATE items.status (original_status kept)
    W-->>R: 200 or 400 -> override-error
```

---

## 4. สถานะของรายการ (State · Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : batch accepted (G1 G2 G3 G6)
    state Evaluate <<choice>>
    QUEUED --> PROCESSING : first pick by G4, seq assigned, attempts 1
    PROCESSING --> PROCESSING : retry G5 or crash resume
    PROCESSING --> ERROR : third send failed (G5)
    PROCESSING --> Evaluate : HTTP 200 and answer valid
    Evaluate --> INVALID : R4 P is 0 or P at least 16
    Evaluate --> ALERT : R1 NH at least 1 or R2 NM at least 2 or R3 NV over half of P
    Evaluate --> WARN : R2 NM is 1 or R3 NV 1+ and at most half of P
    Evaluate --> OK : no rule matched

    state Final {
        OK
        WARN
        ALERT
        INVALID
    }
    Final --> Final : reviewer override G8 (OK WARN ALERT INVALID)
    ERROR --> Final : reviewer override G8
    ERROR --> [*] : staff may resubmit the image as a new item
```

กติกาของสถานะ
- `Evaluate` เลือกตาม G7 `INVALID` > `ALERT` > `WARN` > `OK` (R4 ตรวจก่อน · ถ้า P = 0 ไม่คำนวณ R3 จึงไม่หารด้วย 0)
- `original_status` = สถานะสุดท้ายแรกที่ระบบคิด (`OK`/`WARN`/`ALERT`/`INVALID`/`ERROR`) ไม่เปลี่ยนเมื่อแก้ผล · ก่อนได้สถานะสุดท้าย `data-original-status` แสดงค่าเดียวกับ `data-status`
- แก้ผลได้เฉพาะรายการที่มีสถานะสุดท้ายแล้ว (`QUEUED`/`PROCESSING` → 409) · สถานะเป้าหมายเลือกได้ `OK` · `WARN` · `ALERT` · `INVALID` (เลือกค่าเดิมซ้ำก็รับ และบันทึกประวัติ)
- `POST /api/test/reset` ลบทุกรายการ (ไม่ใช่การเปลี่ยนสถานะ)

---

## 5. API contract · Dispatcher ↔ NGINX ↔ upstream

สัญญาเดียวใช้ทั้ง `AI_MODE=mock` (NGINX = container `nginx`) และ `AI_MODE=gpu` (NGINX บน Modal ผ่าน tunnel) · สคริปต์วัดคุณภาพและ `loadgen` บนเครื่องที่เช่าใช้ endpoint เดียวกันที่ `http://127.0.0.1:8080`

### 5.1 Endpoints

| Method · path | ผู้ตอบ | ต้องมี API key | ผล |
|---|---|---|---|
| `POST /v1/detect` | NGINX → upstream (`least_conn`) | ✓ | ตรวจภาพ 1 ไฟล์ → `raw` + `answer` |
| `GET /v1/health` | NGINX → upstream | ✓ | `200 {"status":"ok","server":"…"}` (ใช้ตรวจว่ามีเส้นทางถึง upstream) |
| `GET /lb/health` | NGINX ตอบเอง | ✗ | `200 {"status":"ok"}` · `access_log off` |
| `GET /health` | upstream แต่ละพอร์ตโดยตรง (ภายในเครื่องเท่านั้น) | ✗ | ใช้ตอนรอโมเดลโหลดเสร็จ / healthcheck ของ compose |

### 5.2 Request · `POST /v1/detect`

| ส่วน | ค่า |
|---|---|
| `Authorization` | `Bearer <AI_API_KEY>` — **NGINX ตรวจ** ด้วย `map $http_authorization` ไม่ตรง → `401` และไม่ส่งต่อ upstream (NFR-05) |
| `Content-Type` | `multipart/form-data` · field `file` = ไบต์ของภาพ JPG/PNG พร้อม `filename` เดิม (mock อ่านค่าจากชื่อนี้) |
| `X-Attempt` | `1` · `2` · `3` = ครั้งที่ส่งของรายการนี้ (G5) · mock ใช้ตัดสิน `fail2` แบบไม่ต้องเก็บสถานะ จึงถูกต้องแม้ 2 ครั้งแรกไปคนละ container |
| `X-Item-Id` | id ของรายการ (ใช้ trace · mock ใช้เป็นคีย์สำรองเมื่อไม่มี `X-Attempt`) |
| ขนาด | ≤ 5,242,880 ไบต์ของภาพ (ตรวจแล้วที่ G2) · NGINX `client_max_body_size 6m` |
| Timeout | Dispatcher ยกเลิกคำขอเมื่อครบ **60,000 ms** (`AbortController`) = ล้มเหลว 1 ครั้ง · NGINX `proxy_connect_timeout 2s` · `proxy_send_timeout 30s` · `proxy_read_timeout 60s` |

### 5.3 Response · `200 OK`

Header ที่ NGINX แนบทุกคำตอบ (`add_header … always`) และ Dispatcher **บันทึกตามที่ได้รับ ไม่สร้างเอง**

| Header | ค่า | ใช้ที่ |
|---|---|---|
| `X-Request-Id` | `$request_id` 32 ตัวฐาน 16 | `items.request_id` → `data-request-id` · `attempts.request_id` |
| `X-Upstream` | `$upstream_addr` เช่น `127.0.0.1:8201` (GPU) · `172.18.0.5:8101` (mock) · ถ้า failover มีหลายค่า `"a, b"` | `items.x_upstream` → `data-upstream` |
| `X-Upstream-Status` | `$upstream_status` ลำดับเดียวกับ `X-Upstream` เช่น `"502, 200"` | คิด `upstream_stats` (หัวข้อ 6.6) |

Body (JSON) — upstream เป็นผู้สร้าง ทั้ง mock และ GPU

```json
{
  "server": "gpu1-8201",
  "raw": {
    "boxes": [
      {"cls": "Person", "conf": 0.9134, "xyxy": [12, 40, 118, 296]},
      {"cls": "NO-Hardhat", "conf": 0.6610, "xyxy": [30, 40, 90, 92]},
      {"cls": "NO-Safety Vest", "conf": 0.1840, "xyxy": [20, 120, 110, 240]}
    ],
    "conf_threshold": 0.35,
    "imgsz": 640
  },
  "answer": {"P": 1, "NH": 1, "NM": 0, "NV": 0},
  "timing": {"queue_ms": 2.1, "model_ms": 14.8, "batch_size": 6}
}
```

| ช่อง | กติกา |
|---|---|
| `raw.boxes` | ทุกกรอบที่ `conf ≥ 0.10` · `cls` = ชื่อคลาส 10 คลาสของ `data.yaml` · `conf` ทศนิยม 4 ตำแหน่ง · `xyxy` พิกเซลของภาพต้นฉบับ |
| `raw.conf_threshold` | ค่าเดียวที่เลือกจาก Validation Set (0.10–0.90) ใช้ตลอด ทั้ง Baseline และโมเดลที่เทรน |
| `answer` | จำนวนกรอบที่ `conf ≥ conf_threshold` ของ `Person` → `P` · `NO-Hardhat` → `NH` · `NO-Mask` → `NM` · `NO-Safety Vest` → `NV` · จำนวนเต็ม 0–999 |
| ตรวจที่ Dispatcher | `answer` ต้องมีครบ 4 ช่อง เป็นจำนวนเต็ม 0–999 · ไม่ครบหรือ JSON เสีย = **ล้มเหลว 1 ครั้ง** (FR-05 · เข้า G5) |

### 5.4 Error

| รหัส | ผู้ตอบ | ความหมาย | Dispatcher |
|---|---|---|---|
| `401` | NGINX | ไม่มี / ผิด API key | ล้มเหลว 1 ครั้ง (G5) + log ข้อผิดพลาดการตั้งค่า |
| `400` · `413` | upstream / NGINX | ภาพเปิดไม่ได้ · ใหญ่เกิน | ล้มเหลว 1 ครั้ง |
| `500` | upstream | inference ล้มเหลว · mock `poison` · mock `fail2` ครั้งที่ 1–2 | ล้มเหลว 1 ครั้ง · NGINX **ไม่** ส่งต่อ (ไม่มี `http_500` ใน `proxy_next_upstream`) |
| `502` · `504` | NGINX | ต่อ upstream ไม่ได้ทุกตัว / หมดเวลา | ล้มเหลว 1 ครั้ง |
| `0` (ไม่มีคำตอบ) | — | ต่อ NGINX ไม่ได้ · ครบ 60 วินาที | ล้มเหลว 1 ครั้ง · `request_id` / `x_upstream` = `null` |

### 5.5 NGINX (`hw/app/nginx/templates/default.conf.template` · โหมดจำลอง)

ใช้กลไก `envsubst` ของ image ทางการ (`/etc/nginx/templates/*.template` → `/etc/nginx/conf.d/`) แทนเฉพาะตัวแปรที่มีใน environment (`AI_API_KEY`) · ตัวแปรของ NGINX (`$request_id` ฯลฯ) ไม่ถูกแทน · ป้ายเครื่องเป็นข้อความตายตัว

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-15a-c3bv3n';

map $http_authorization $hw_auth_ok { default 0; "Bearer ${AI_API_KEY}" 1; }
map $upstream_addr      $hw_proxied { ""      0; default 1; }   # 401 / health ไม่ลง access log

upstream detect_pool {
    least_conn;
    server mock-ai-0:8101 max_fails=1 fail_timeout=10s;   # กลุ่ม GPU 0
    server mock-ai-1:8201 max_fails=1 fail_timeout=10s;   # กลุ่ม GPU 1
    keepalive 32;
}

server {
    listen 8080;
    client_max_body_size 6m;
    access_log /var/log/hw/nginx_access.log hw if=$hw_proxied;   # -> hw/app/logs/
    error_log  /var/log/hw/nginx_error.log warn;
    add_header X-Request-Id      $request_id      always;
    add_header X-Upstream        $upstream_addr   always;
    add_header X-Upstream-Status $upstream_status always;

    location = /lb/health { access_log off; default_type application/json; return 200 '{"status":"ok"}'; }

    location /v1/ {
        if ($hw_auth_ok = 0) { return 401; }
        proxy_pass http://detect_pool;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header X-Request-Id $request_id;
        proxy_connect_timeout 2s;
        proxy_send_timeout    30s;
        proxy_read_timeout    60s;
        proxy_next_upstream error timeout non_idempotent;
        proxy_next_upstream_tries 2;
    }
}
```

| เรื่อง | โหมดจำลอง (`hw/app/nginx/`) | โหมด GPU (`hw/app/ai/serve/` → สำเนาที่ `results/serving/`) |
|---|---|---|
| upstream | `mock-ai-0:8101` · `mock-ai-1:8201` | `127.0.0.1:8101`–`8104` · `127.0.0.1:8201`–`8204` (สลับ GPU 0 / GPU 1 ในรายการ) |
| `max_fails` / `fail_timeout` | `1` / `10s` | `1` / `10s` (ค่าเริ่มต้นของบทเรียน · รายงานใน `SERVING.md`) |
| `proxy_next_upstream_tries` | `2` | `3` |
| ล็อก | `/var/log/hw/` (mount `./logs`) | `/root/hw/results/serving/nginx_access.log` · `nginx_error.log` (ไฟล์เดียวต่อเนื่อง ไม่หมุน) |
| API key | `AI_API_KEY` จาก `.env` (ค่าโหมดจำลอง ไม่ใช่ความลับ) | env `AI_API_KEY` จาก Modal secret `hw-api-key` · สำเนาที่ commit แทนด้วย `YOUR_API_KEY` |
| แบบ `c1` · `c2` | — | `nginx_c1.conf` · `nginx_c2.conf` = upstream `127.0.0.1:8101` ตัวเดียว (ต่างกันที่ `MAX_BATCH` ของ process) |
| ชื่อ host ของ upstream | NGINX resolve `mock-ai-0` / `mock-ai-1` ครั้งเดียวตอนเริ่ม → `nginx` ต้อง `depends_on: condition: service_healthy` ของ mock ทั้ง 2 · หลัง `docker compose stop mock-ai-1` (V16) NGINX ยังถือ IP เดิม การต่อไปที่ IP นั้นล้มเหลว / หมดเวลา 2 s → ส่งต่อ `mock-ai-0` · **อย่ารีสตาร์ท `nginx` ขณะ mock ตัวใดหยุดอยู่** (จะเริ่มไม่ขึ้นเพราะ `host not found in upstream`) | ใช้ `127.0.0.1` ไม่มีปัญหา DNS |

### 5.6 รูปแบบจำลอง (`mock-ai-0` · `mock-ai-1`)

| ขั้น | กติกา |
|---|---|
| 1 | ตรวจ `Authorization` ซ้ำ (ไม่ตรง → 401) · รอ `MOCK_DELAY_MS` มิลลิวินาที (ค่าตั้งต้น 200) |
| 2 | ชื่อไฟล์ (ตัด path) มี `poison` (ไม่สนตัวพิมพ์) → **500 ทุกครั้ง** |
| 3 | มี `fail2` → `X-Attempt` ≤ 2 → **500** · ≥ 3 → ตอบปกติ (ไม่มี header → นับเองต่อ `X-Item-Id` ใน container) |
| 4 | ตัดนามสกุลสุดท้าย แปลงเป็นตัวพิมพ์เล็ก จับ `^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?:_.*)?$` · ไม่ตรง หรือค่าใดเกิน 999 → ใช้ `p3_nh0_nm0_nv0` |
| 5 | ตอบ `answer` = ค่าที่อ่านได้ · `raw.boxes` = กรอบสมมติจำนวนตรงกับ `answer` (`conf` 0.9000) · `conf_threshold` 0.25 · `imgsz` 640 · `server` = `mock-ai-0` / `mock-ai-1` |

เทคโนโลยี: Python 3.12 + FastAPI + `python-multipart` (โครงเดียวกับ GPU server) · ไม่อ่านเนื้อภาพ

---

## 6. Outbox และ Dispatcher · G3 · G4 · G5 · G6

### 6.1 ภาพรวม

| ขั้น | ใคร | ธุรกรรม |
|---|---|---|
| รับชุด | `POST /api/batches` | 1 ธุรกรรม: lock G6 → นับ P → INSERT ทั้งชุด หรือไม่ INSERT เลย |
| หยิบ | Dispatcher worker | 1 ธุรกรรมสั้น ต่อ 1 รายการ: lock แถว `dispatcher_state` → เลือกตาม G4 → ตั้ง `PROCESSING` + `seq` |
| ส่ง | Dispatcher worker | **นอกธุรกรรม** (ไม่ถือ lock ระหว่างรอ HTTP) · ส่งซ้ำในตัว worker เดิม |
| บันทึกผล | Dispatcher worker | 1 ธุรกรรมต่อครั้งที่ส่ง: INSERT `attempts` · UPDATE `items` · UPSERT `upstream_stats` |

ค่าคงที่ (ใน `lib/rules.ts`): `MAX_BATCH = 30` · `MAX_URGENT_BATCH = 5` · `MAX_FILE_BYTES = 5242880` · `URGENT_STREAK_LIMIT = 4` · `MAX_ATTEMPTS = 3` · `QUEUE_CAP = 200` · `AI_TIMEOUT_MS = 60000`

### 6.2 G3 · ชุดด่วน (และ G1 · G2 ที่ตรวจพร้อมกัน)

ตรวจใน `validateBatch(files, urgent)` (ฟังก์ชันบริสุทธิ์ ไม่แตะฐานข้อมูล) **ก่อน** เปิดธุรกรรม ผิดข้อใด → `400` ไม่บันทึกอะไร

| ลำดับ | ตรวจ | ผิด → `code` |
|---|---|---|
| 1 | ผู้เรียกเป็น `staff` (มี `unit_code`) | `403 forbidden` |
| 2 | G1 · `n = files.length` · `1 ≤ n ≤ 30` | `batch_empty` · `batch_too_large` |
| 3 | G3 · ถ้า `urgent` → `n ≤ 5` | `urgent_too_large` |
| 4 | G2 · ทุกไฟล์: นามสกุล `.jpg`/`.jpeg`/`.png` (ไม่สนตัวพิมพ์) **และ** magic bytes `FF D8 FF` (JPEG) หรือ `89 50 4E 47 0D 0A 1A 0A` (PNG) **และ** `0 < size ≤ 5,242,880` | `file_type` · `file_too_large` (ระบุชื่อไฟล์ในข้อความ) |

- `urgent` มาจาก field `urgent` ของ form (`true`/`on`/`1` = ด่วน) และใช้กับทั้งชุด → `items.urgent` ทุกแถวของชุดเท่ากัน → `data-urgent`
- ชุดด่วน **ไม่ถูกนับใน P และไม่ถูกปฏิเสธด้วย G6** (หัวข้อ 6.5)
- Next.js route ตั้ง body limit ให้รับได้ ≥ 30 × 5 MB (อ่าน `request.formData()` ใน route handler · ไม่ใช้ Server Action ที่จำกัด 1 MB)

### 6.3 G4 · ลำดับ 4 : 1 และ `data-seq`

`dispatcher_state` มี 1 แถว (`id = 1`) ทุก claim ล็อกแถวนี้ก่อน → **claim ทั้งระบบเรียงกันทีละรายการ** แม้มี K worker · `seq` และ `urgent_streak` จึงถูกต้องเสมอ · `FOR UPDATE SKIP LOCKED` บนแถวของ `items` กันการหยิบซ้ำ

```sql
BEGIN;
SELECT paused, urgent_streak, next_seq, epoch FROM dispatcher_state WHERE id = 1 FOR UPDATE;
-- paused = true  -> COMMIT แล้ว sleep 200 ms (ไม่หยิบ)

-- กลุ่มที่ต้องการ (pickGroup ใน lib/rules.ts)
--   normal_waiting := EXISTS (SELECT 1 FROM items WHERE status='QUEUED' AND urgent = false)
--   want := (normal_waiting AND urgent_streak >= 4) ? 'normal' : 'urgent'
SELECT id, urgent FROM items
 WHERE status = 'QUEUED' AND urgent = (:want = 'urgent')
 ORDER BY received_at, id
 FOR UPDATE SKIP LOCKED LIMIT 1;
-- ไม่พบในกลุ่มที่ต้องการ -> ลองอีกกลุ่ม (ไม่มีด่วน -> หยิบปกติ · ไม่มีปกติ -> หยิบด่วน)
-- ไม่พบเลย -> COMMIT แล้ว sleep 200 ms

UPDATE items SET status = 'PROCESSING', seq = :next_seq + 1, picked_at = now(),
                 lease_until = now() + interval '90 seconds'
 WHERE id = :id;
UPDATE dispatcher_state
   SET next_seq = next_seq + 1,
       urgent_streak = CASE WHEN :picked_urgent THEN urgent_streak + 1 ELSE 0 END
 WHERE id = 1;
COMMIT;
```

| กรณี | `urgent_streak` | ปกติรอ | หยิบ |
|---|---|---|---|
| ด่วนติดกัน 3 | 3 | มี | ด่วน (ถ้ามี) → streak 4 |
| ด่วนติดกัน 4 | 4 | มี | **ปกติ** → streak 0 |
| ด่วนติดกันหลายรายการ | ≥ 4 | ไม่มี | ด่วนต่อได้ (streak เพิ่มต่อ) |
| ไม่มีด่วนรอ | ใดก็ได้ | มี | ปกติ → streak 0 |

- เรียงในกลุ่มด้วย `received_at, id` (`id` เป็น identity ตามลำดับ INSERT → ลำดับไฟล์ในชุด)
- `seq` ให้ **เฉพาะการหยิบครั้งแรก** · การส่งซ้ำ (G5) และการกู้รายการค้าง (6.4) ไม่หยิบใหม่ จึงไม่เปลี่ยน `seq` และ `urgent_streak`
- ตัวอย่าง V9 (หยุด → ปกติ 10 · ด่วน 5 + 5 → เปิด): `seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทั้ง 10 ถูกหยิบก่อนปกติรายการที่ 3 (`seq` 13)
- `POST /api/test/dispatcher {"paused": true|false}` → `UPDATE dispatcher_state SET paused = $1` · worker ที่กำลังส่งอยู่ทำรายการนั้นให้จบ แต่ไม่หยิบรายการใหม่

### 6.4 G5 · ลองซ้ำไม่เกิน 3 ครั้ง

```text
process(item):                                   # อยู่ใน worker ที่หยิบ (หรือกู้) รายการนั้น
  for attempt in item.attempts+1 .. MAX_ATTEMPTS:
      UPDATE items SET attempts = attempt, lease_until = now()+90s WHERE id = item.id AND status = 'PROCESSING'
      res = POST AI_BASE_URL/v1/detect (Bearer, X-Attempt: attempt, X-Item-Id, file)   # timeout 60 s
      INSERT attempts(item, attempt, http_status|0, x_upstream, x_upstream_status, request_id, error, t_send, t_recv)
      updateUpstreamStats(res)                                                         # 6.6 (ข้ามถ้า epoch เปลี่ยน)
      if res.status == 200 and validAnswer(res.answer):
          s = evaluateStatus(res.answer)                                               # R1–R4 + G7
          UPDATE items SET status = s, original_status = COALESCE(original_status, s), counts, raw,
                           x_upstream, request_id, finished_at = now() WHERE id = item.id AND status = 'PROCESSING'
          return
      UPDATE items SET last_error = …, x_upstream = …, request_id = … WHERE id = item.id
      if attempt < MAX_ATTEMPTS: sleep(250 ms × attempt)
  UPDATE items SET status = 'ERROR', original_status = COALESCE(original_status,'ERROR'), finished_at = now()
```

| เรื่อง | การออกแบบ |
|---|---|
| ล้มเหลว 1 ครั้ง | HTTP ≠ 200 · ไม่มีคำตอบภายใน 60 วินาที · เชื่อมต่อไม่ได้ · `answer` ผิด schema |
| `attempts` | เพิ่ม **ก่อน** ส่งแต่ละครั้ง = จำนวนครั้งที่ส่งจริง → รายการปกติ = 1 · `fail2` = 3 (สำเร็จ) · `poison` = 3 (`ERROR`) · ไม่มีครั้งที่ 4 เพราะลูปจบที่ `MAX_ATTEMPTS` |
| ไม่บล็อกรายการอื่น | การส่งซ้ำอยู่ใน worker เดียว · worker อื่นหยิบรายการถัดไปต่อ → "รายการอื่นในชุดได้ผลครบ" (V10) |
| Failover ระดับ NGINX | ต่อ upstream ไม่ได้ / timeout → NGINX ส่งไป upstream อื่นในคำขอเดียวกัน (`proxy_next_upstream error timeout non_idempotent`) = Dispatcher เห็นเป็น **1 ครั้ง** ที่สำเร็จ → V16 ไม่เกิด `ERROR` |
| กู้รายการค้าง | ก่อน claim ทุกรอบ worker ลองหยิบ `status='PROCESSING' AND lease_until < now()` ด้วย `FOR UPDATE SKIP LOCKED` แล้วเรียก `process()` ต่อจาก `attempts` เดิม (ถ้า `attempts = 3` แล้ว → `ERROR` ทันที) · ไม่ค้าง `PROCESSING` หลังรีสตาร์ท (NFR-06) |
| reset ระหว่างส่ง | `id` ไม่ถูกใช้ซ้ำหลัง reset (9.3) · UPDATE มีเงื่อนไข `status='PROCESSING'` และรายการถูกลบแล้ว → 0 แถว · INSERT `attempts` ชน FK → จับแล้วทิ้งรายการ · สถิติ upstream ข้ามเมื่อ `epoch` ที่จำตอน claim ≠ `epoch` ปัจจุบัน |
| ส่งใหม่ | ผู้ส่งงานส่งภาพเดิมเป็นชุดใหม่ = รายการใหม่ (`attempts = 0` · `seq` ว่าง) |
| เวลา (NFR-04) | 30 รายการ × 200 ms ÷ K = 4 ≈ 1.5–2 วินาที · กรณีแย่ (`poison`): 3 × 200 ms + 250 + 500 ms ≈ 1.4 วินาทีต่อรายการ → ชุด 30 จบ < 60 วินาทีเสมอ |

### 6.5 G6 · เพดาน 200 และ HTTP 429

```sql
BEGIN;
SELECT pg_advisory_xact_lock(70706);          -- ทุกการส่งชุดเรียงกัน: 2 ไซต์ส่งพร้อมกันไม่ทำให้เกิน 200
-- เฉพาะชุดปกติ:
SELECT count(*) AS p FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING');
-- admitNormal(p, n):  p + n <= 200 -> รับ
--   ไม่รับ -> ROLLBACK · 429 · Retry-After = retryAfterSeconds(p, n)
INSERT INTO batches … ; INSERT INTO items … ; INSERT INTO item_blobs … ;
COMMIT;
```

```ts
// lib/rules.ts
export const retryAfterSeconds = (p: number, n: number) =>
  Math.max(60, Math.ceil((p + n - 200) / 8) * 60);   // จำนวนเต็มล้วน: Math.floor((p+n-200+7)/8)*60
```

| P + n | ผล | `Retry-After` |
|---|---|---|
| 199 · 200 | `201` รับ | — |
| 201 | `429` | `60` |
| 208 · 209 · 217 | `429` | `60` · `120` · `180` |
| ชุดด่วน ขณะ P = 200 | `201` รับ (ไม่นับ ไม่ตรวจ) | — |

- คำตอบ 429: header `Retry-After: <วินาที>` + body `{"code":"queue_full","message":"คิวงานปกติเต็ม (P + n เกิน 200) ลองใหม่ใน <x> วินาที","retry_after":<x>}` → หน้า `/submit` แสดง `message` ใน `submit-error`
- Dispatcher เปลี่ยนสถานะโดยไม่ถือ advisory lock ได้ เพราะทำให้ P **ลดลง** เท่านั้น (อาจปฏิเสธเกินเล็กน้อยในเสี้ยววินาที แต่ไม่รับเกิน 200)
- ค่า P เดียวกันแสดงที่ `telemetry-pending` (ใช้ query เดียวกัน `countPendingNormal()`)

### 6.6 สถิติ upstream และ `/telemetry`

| เรื่อง | กติกา |
|---|---|
| แยกค่า | `X-Upstream` แยกด้วย `,` และ ` : ` → รายการที่อยู่ · `X-Upstream-Status` แยกแบบเดียวกัน จับคู่ตามลำดับ |
| นับคำตอบ | ทุกที่อยู่ที่มีรหัส HTTP จาก upstream (ไม่ใช่ `502`/`504` ที่ NGINX สร้างเพราะต่อไม่ได้) → `response_count + 1` · `last_response_at = now()` |
| ล้มเหลวล่าสุด | ที่อยู่ที่ได้รหัส ≠ `200` (รวมต่อไม่ได้) → `last_failed = true` · ได้ `200` → `false` · ที่อยู่ที่เห็นครั้งแรกถูกสร้างแถว (count 0) |
| `data-state` | `down` เมื่อ `last_failed` **หรือ** (`last_response_at` ว่างหรือเก่ากว่า 30 วินาที **และ** มี upstream อื่นที่ `last_response_at` ภายใน 30 วินาที) · มิฉะนั้น `up` · คิดตอนอ่าน |
| `data-count` | `response_count` ตั้งแต่ reset (`TRUNCATE upstream_stats` ใน reset) |
| `telemetry-pending` | `countPendingNormal()` = รายการปกติ `QUEUED` + `PROCESSING` |

---

## 7. API ของเว็บและการควบคุมสิทธิ์ (G12)

### 7.1 การยืนยันตัวตน

- `POST /api/auth/login` `{"username","password"}` → ตรวจ `scrypt` → `200` + `Set-Cookie: sg_session=<payload>.<HMAC-SHA256>; HttpOnly; SameSite=Lax; Path=/` (payload = `uid` · `username` · `role` · `unit` · `exp` 12 ชั่วโมง) · ผิด → `401 {"message":"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"}` → `login-error`
- ลายมือชื่อใช้ `SESSION_SECRET` (ว่าง → สุ่มตอนเริ่ม process) · ตรวจได้ใน `middleware.ts` (Web Crypto) โดยไม่ต้องต่อฐานข้อมูล
- `POST /api/auth/logout` ล้าง cookie · หลัง login พาไปหน้าตามบทบาท: `staff` → `/submit` · `reviewer` → `/results` · `admin` → `/telemetry`

### 7.2 ตารางสิทธิ์ (หน้าเว็บตรวจใน `middleware.ts` · API ตรวจซ้ำในทุก route ด้วย `requireRole()`)

| เส้นทาง | `staff` | `reviewer` | `admin` | ไม่มี session |
|---|---|---|---|---|
| `/login` · `GET /api/health` | ✓ | ✓ | ✓ | ✓ |
| `/submit` · `POST /api/batches` | ✓ (unit ตัวเอง) | ✗ | ✗ | → `/login` |
| `/results` · `GET /api/items` | ✓ (เฉพาะ unit ตัวเอง · กรองใน SQL) | ✓ ทุก unit | ✗ | → `/login` |
| `POST /api/items/{id}/override` · `GET /api/items/{id}/overrides` | ✗ | ✓ | ✗ | 401 |
| `/report` · `GET /api/report` · `GET /api/report/csv` | ✗ | ✓ | ✗ | → `/login` |
| `/telemetry` · `GET /api/telemetry` | ✗ | ✗ | ✓ | → `/login` |

✗ ที่หน้าเว็บ → redirect `/login?denied=1` · ✗ ที่ API → `403 {"code":"forbidden"}` และไม่ทำงานใด · `staff` ขอ item ของอีก unit → `404`

### 7.3 Endpoints ของเว็บ

| Method · path | Body / query | ผลสำเร็จ | ผลผิด |
|---|---|---|---|
| `GET /api/health` | — | `200 {"status":"ok"}` (หลัง `SELECT 1` สำเร็จ) | `503 {"status":"db_down"}` |
| `POST /api/batches` | multipart: `files` (หลายไฟล์) · `urgent` | `201 {"batch_id","items":[{"id","item"}]}` | `400` G1–G3 · `403` · `429` + `Retry-After` |
| `GET /api/items` | — | `200 [{id,item,unit,urgent,status,original_status,seq,attempts,upstream,request_id,P,NH,NM,NV}]` ใหม่อยู่บน ไม่แบ่งหน้า | `403` |
| `POST /api/items/{id}/override` | `{"status","reason"}` | `200 {"status","original_status"}` | `400 reason_too_short` / `bad_status` · `403` · `409 not_final` |
| `GET /api/report?date=YYYY-MM-DD` | ไม่ใส่ = วันนี้ Asia/Bangkok | `200 [{date,unit,total,ok,warn,alert,invalid,error,ok_rate,red}]` 2 แถว (`U1`,`U2`) | `400 bad_date` · `403` |
| `GET /api/report/csv?date=` | เหมือนกัน | `200 text/csv` · `Content-Disposition: attachment; filename="sitegate-report-<date>.csv"` | `403` |
| `GET /api/telemetry` | — | `200 {"pending_normal","paused","upstreams":[{upstream,state,count,last_response_at}]}` | `403` |
| `POST /api/test/reset` | header `X-Test-Key` | `200 {"ok":true}` | `403` key ผิด · `404` เมื่อ `ENABLE_TEST_API≠1` |
| `POST /api/test/dispatcher` | `{"paused":true|false}` + `X-Test-Key` | `200 {"paused":…}` | เหมือนกัน |

---

## 8. กติกาและรายงาน (R1–R4 · G7 · G8 · G9–G11)

ทุกกติกาที่มีตัวเลขอยู่ใน `web/lib/rules.ts` เป็นฟังก์ชันบริสุทธิ์ (unit test ได้ด้วย Vitest ไม่ต้องมีฐานข้อมูล · NFR-08) และเป็น **ที่เดียว** ที่อ่าน `BUG_MODE`

| ฟังก์ชัน | กติกา | สาระ |
|---|---|---|
| `evaluateStatus({P,NH,NM,NV})` | R1–R4 · G7 | `if (P === 0 \|\| P >= 16) return 'INVALID'` · ALERT เมื่อ `NH >= 1` หรือ `NM >= 2` หรือ `NV >= 1 && NV*100 > 50*P` · WARN เมื่อ `NM === 1` หรือ `NV >= 1 && NV*100 <= 50*P` · มิฉะนั้น `OK` (เทียบจำนวนเต็มล้วน) |
| `validAnswer(x)` | FR-05 | 4 ช่อง `Number.isInteger` และ 0–999 |
| `validateBatch(files, urgent)` | G1 · G2 · G3 | หัวข้อ 6.2 |
| `pickGroup(normalWaiting, streak)` | G4 | หัวข้อ 6.3 |
| `MAX_ATTEMPTS` · `shouldRetry(attempt)` | G5 | `attempt < 3` |
| `admitNormal(p, n)` · `retryAfterSeconds(p, n)` | G6 | หัวข้อ 6.5 |
| `reasonOk(reason)` | G8 | `[...reason.trim()].length >= 10` (นับ code point · สระ/วรรณยุกต์ไทยนับตัวละ 1) |
| `okRate(ok, warn, alert)` | G9 · G10 | `D = ok+warn+alert` · `D = 0` → `{text:'NA', red:false}` · `rate10 = Math.floor((2000*ok + D) / (2*D))` (ปัดครึ่งขึ้นด้วยจำนวนเต็ม) · `text = (rate10/10).toFixed(1)` · `red = rate10 < 900` |
| `bangkokDate(ts)` | G9 | วันที่ตาม `Asia/Bangkok` (`Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'})`) |
| `csvReport(rows)` | G11 | หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · 1 บรรทัดต่อ unit · ค่าเดียวกับ `report-row` |

รายงาน (`GET /api/report`) — ใช้สถานะ **หลังแก้ผล** (`items.status`) นับตาม `submit_date` และ `unit_code`; `total = ok + warn + alert + invalid + error` (เฉพาะสถานะสุดท้าย ไม่นับ `QUEUED`/`PROCESSING`) · แสดงทั้ง `U1` และ `U2` เสมอ (ไม่มีรายการ → ศูนย์ทั้งหมด · `NA`)

`BUG_MODE=1` เปลี่ยนค่าขอบของกติกา 3 ข้อในกลุ่ม R1–R4 · G3–G6 ผ่านฟังก์ชันในตารางข้างบนเท่านั้น (รายละเอียดอยู่ใน `docs/BUGS-SECRET.md` ไม่อยู่ในเอกสารนี้) · หน้าเว็บไม่แสดงว่าเปิดโหมดนี้

ข้อบังคับของ `BUG_MODE` (ทำให้ V17 และ D5 ใช้ได้จริง)

| เรื่อง | ข้อกำหนด |
|---|---|
| ที่อ่านค่า | `hw/app/web/lib/rules.ts` **ไฟล์เดียว** (`process.env.BUG_MODE === "1"`) · เว็บเป็น Next.js (TypeScript) ไม่มีโมดูล Python ฝั่งเว็บ ร่างที่อ้าง `web/app/rules.py` หรือ `web/app/submit.py` ให้ถือว่าหมายถึง `lib/rules.ts` |
| เวลาอ่าน | อ่านตอนรันฝั่ง server ทุกครั้งที่เรียก ไม่ฝังค่าตอน `next build` · ห้ามใช้ชื่อ `NEXT_PUBLIC_*` → เปลี่ยน `.env` แล้ว `docker compose up -d web` ก็พอ ไม่ต้อง build ใหม่ |
| ห้ามตรวจซ้ำ | ค่าขอบของ G3 (ด่วน ≤ 5) · R3 · R4 ต้องไม่ถูกตรวจซ้ำในที่อื่น: ไม่มี `CHECK` ในฐานข้อมูล · ไม่ตรวจใน browser (`submit-files` ไม่มีการจำกัดจำนวน) · ไม่มีใน mock หรือ GPU server · ไม่อย่างนั้นบั๊กที่ตั้งใจใส่จะไม่แสดงผล |
| ส่งค่า | `docker-compose.yml` ส่ง `BUG_MODE` จาก `.env` เข้า service `web` · `.env.example` = `0` · การวัดผลโหมด GPU ใช้ `0` เสมอ |

---

## 9. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

ชุดทดสอบ Playwright ของผู้สอนรันใน GitHub Actions กับเว็บโหมดจำลอง ส่วนนี้คือข้อกำหนดทั้งหมดและวิธีที่ระบบทำตาม

### 9.1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ตอบ `200` `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่แก้ไฟล์ใด
- service ใน `docker-compose.yml`: **`web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1`** (ไม่มี service อื่น)
- NGINX โหมดจำลอง: `least_conn` + Failover (`max_fails=1 fail_timeout=10s` · `proxy_next_upstream error timeout non_idempotent`) + `log_format hw` → ล็อกที่ **`hw/app/logs/nginx_access.log`** (bind mount `./logs:/var/log/hw`)
- ชุด 30 รายการได้สถานะสุดท้ายครบภายใน **60 วินาที** (ประมาณการ 2 วินาที · หัวข้อ 6.4)

**พอร์ต:** container `web` ฟังที่ `3430` · compose publish 2 พอร์ตไปที่ container เดียวกัน:

```yaml
  web:
    ports:
      - "${WEB_PORT_COMPAT:-3430}:3430"   # ข้อกำหนดกลาง + GitHub Actions ของผู้สอน
      - "${WEB_PORT:-3431}:3430"          # ค่าของทีมบน laptop (PLATFORM.md)
```

→ `127.0.0.1:3430` ใช้ได้ทันทีหลัง `cp .env.example .env` และ `127.0.0.1:3431` ใช้บน laptop · ถ้าบนเครื่องใดพอร์ต 3430 ถูกใช้ ให้ตั้ง `WEB_PORT_COMPAT` ใน `.env` (ห้ามตั้ง 2 ค่าเท่ากัน)

**ค่าใน `hw/app/.env.example`** (โหมดจำลอง · ไม่มีความลับ)

| ตัวแปร | ค่า | หมายเหตุ |
|---|---|---|
| `AI_MODE` | `mock` | โหมด GPU = `gpu` |
| `ENABLE_TEST_API` | `1` | |
| `TEST_KEY` | `hw-test-key` | |
| `BUG_MODE` | `0` | |
| `MOCK_DELAY_MS` | `200` | |
| `STUDENT_TAG` | `hw-15a-c3bv3n` | |
| `AI_BASE_URL` | `http://nginx:8080` | โหมด GPU = URL ของ Modal tunnel |
| `AI_API_KEY` | `mock-api-key-not-secret` | ค่าโหมดจำลอง · โหมด GPU ใส่ใน `.env` (gitignored) |
| `WEB_PORT` · `WEB_PORT_COMPAT` | `3431` · `3430` | |
| `POSTGRES_USER` · `POSTGRES_PASSWORD` · `POSTGRES_DB` | `sitegate` · `sitegate-dev` · `sitegate` | ฐานข้อมูลไม่เปิดพอร์ตออกนอก compose |
| `DISPATCHER_CONCURRENCY` | `4` | |
| `AI_TIMEOUT_MS` | `60000` | |
| `SESSION_SECRET` | ว่าง | ว่าง → สุ่มตอนเริ่ม |
| `INSTANCE_ID` | ว่าง | โหมด GPU = Modal task id (แสดงใน `build-stamp`) |
| `GIT_COMMIT` | ว่าง | ว่าง → ใช้ `GITHUB_SHA` ของ Actions (compose ส่งต่อเข้า `web`) → อ่าน `HEAD` จาก `.git` ถ้ามีใน container → `nogit` · บน laptop: `GIT_COMMIT=$(git rev-parse HEAD) docker compose up -d --build` |
| `NGINX_PORT` | `8080` | พอร์ตบนเครื่องของ `nginx` (mock pool) · ชุด E2E อ่านตัวแปรพอร์ตชุดเดียวกันนี้ |
| `ACCOUNT_PASSWORD` | ว่าง | ใช้เฉพาะ `AI_MODE=gpu` |

ลำดับการเริ่ม: `db` (healthcheck `pg_isready`) → `mock-ai-0` · `mock-ai-1` (healthcheck `GET /health`) → `nginx` (`depends_on` healthy) → `web` (รอฐานข้อมูล → migrate `schema.sql` → seed บัญชี → `next start` → Dispatcher เริ่มใน `instrumentation.ts`) · `/api/health` ตอบ 200 เมื่อทุกขั้นเสร็จ

### 9.2 · บัญชีทดสอบ

รหัสผ่านทุกบัญชี `Hw-test-pass` (seed เมื่อ `AI_MODE=mock` · เมื่อ `AI_MODE=gpu` ใช้รหัสจาก `ACCOUNT_PASSWORD` ใน `.env` และ `Hw-test-pass` ใช้ไม่ได้)

| ชื่อผู้ใช้ | บทบาท | `role` | หน่วยงาน (`unit_code`) | ในเรื่องนี้ | หน้าแรกหลัง login |
|---|---|---|---|---|---|
| `staff1` | ผู้ส่งงาน | `staff` | `U1` | หัวหน้ากะไซต์ 1 | `/submit` |
| `staff2` | ผู้ส่งงาน | `staff` | `U2` | หัวหน้ากะไซต์ 2 | `/submit` |
| `reviewer1` | ผู้ตรวจทาน | `reviewer` | ทุกหน่วยงาน (`null`) | ผู้จัดการความปลอดภัย | `/results` |
| `admin1` | ผู้ดูแลระบบ | `admin` | — (`null`) | เจ้าหน้าที่ไอที | `/telemetry` |

### 9.3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` · `mock-ai-1` ใช้ API contract เดียวกับฝั่ง GPU (หัวข้อ 5) · ผลมาจาก **ชื่อไฟล์** `p<P>_nh<NH>_nm<NM>_nv<NV>` ตามหัวข้อ "รูปแบบจำลอง" ของโจทย์ · มีข้อความต่อท้ายได้ เช่น `p6_nh0_nm1_nv3_a.jpg` · ชื่อแบบอื่น = `p3_nh0_nm0_nv0` · ใช้เวลา `MOCK_DELAY_MS` ต่อรายการ (หัวข้อ 5.6)
- ชื่อมี `poison` → HTTP 500 ทุกครั้ง → `ERROR` · `data-attempts=3`
- ชื่อมี `fail2` → HTTP 500 ใน 2 ครั้งแรกของรายการนั้น ครั้งที่ 3 ตอบปกติ → ผลตามชื่อ · `data-attempts=3` (ใช้ `X-Attempt` จาก Dispatcher)
- API ทดสอบ (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี header `X-Test-Key: hw-test-key` ไม่ตรง → `403` · ปิดอยู่ → `404`)

| API | ผล | การทำงานในระบบ |
|---|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล และรายงานทั้งหมด คงบัญชีผู้ใช้ · ตั้ง Dispatcher เป็นทำงาน · ตั้งเลข `data-seq` กลับเป็น 0 | 1 ธุรกรรม: `TRUNCATE overrides, attempts, item_blobs, items, batches, upstream_stats` (**ไม่ใช้** `RESTART IDENTITY` · ดูหมายเหตุ) · `UPDATE dispatcher_state SET paused=false, urgent_streak=0, next_seq=0, epoch=epoch+1` · คง `users` `units` |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิด Dispatcher (ใช้ทดสอบ G4 และ G6: หยุด → ส่งชุด → เปิด) | `UPDATE dispatcher_state SET paused=$1` · มีผลกับการหยิบครั้งถัดไป (≤ 200 ms) |

หมายเหตุ reset ขณะ worker กำลังส่ง: `items.id` **ไม่ถูกนำกลับมาใช้** (ไม่ `RESTART IDENTITY`) → worker ที่ถือรายการเก่าอยู่ UPDATE `WHERE id = :old AND status = 'PROCESSING'` ได้ 0 แถว และ INSERT `attempts` ชน FK → worker จับข้อผิดพลาดนั้น ถือว่า "รายการถูกลบ" แล้วทิ้งผลเงียบ ๆ (ไม่ retry · ไม่ log เป็น error) · ถ้าใช้ `RESTART IDENTITY` รายการใหม่ id เดียวกันอาจถูกเขียนผลของรายการเก่าทับ · `data-seq` เริ่มใหม่ที่ 1 ได้เพราะมาจาก `dispatcher_state.next_seq` ไม่ใช่ `id`

### 9.4 · หน้าเว็บและ `data-testid`

| หน้า | เส้นทาง | `data-testid` ที่ต้องมี | การออกแบบ |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` | form → `POST /api/auth/login` · ผิด → ข้อความใน `login-error` |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple accept="image/jpeg,image/png">`) · `submit-urgent` (`<input type="checkbox">`) · `submit-send` · `submit-error` | ใช้ `submit-files` (ข้อนี้รายการเป็นภาพ ไม่มี `submit-text`) · `fetch` multipart → `POST /api/batches` · `400`/`429` → `message` ใน `submit-error` (มี `Retry-After` แสดงด้วย) · สำเร็จ → ล้าง form + แสดงจำนวนที่รับ |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 รายการ) · ในแถวมีปุ่ม `override-open` (render เฉพาะ `reviewer`) | ทุกรายการที่มีสิทธิ์เห็นในหน้าเดียว **ไม่แบ่งหน้า** (≥ 300 แถว) · รายการใหม่อยู่บน (`received_at DESC, id DESC`) · poll `/api/items` ทุก 1 วินาที · แสดง P · NH · NM · NV |
| แก้ผล | กล่องโต้ตอบใน `/results` | `override-status` (`<select>`: `OK` `WARN` `ALERT` `INVALID`) · `override-reason` (`<textarea>`) · `override-submit` · `override-error` | → `POST /api/items/{id}/override` · `400`/`403`/`409` → `override-error` · สำเร็จ → ปิดกล่อง แถวอัปเดต `data-status` (คง `data-original-status`) |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อ 1 หน่วยงาน) · `report-export-csv` | `report-date` ค่าตั้งต้น = วันนี้ Asia/Bangkok · เปลี่ยนวัน → โหลดใหม่ · แถว `U1` `U2` เสมอ · `report-export-csv` = ลิงก์ `/api/report/csv?date=<ค่าใน report-date>` (`download`) · แถวที่แดงมีพื้นแดง |
| สถานะระบบ | `/telemetry` | `telemetry-pending` (จำนวนรายการปกติที่ `QUEUED` + `PROCESSING`) · `upstream-row` (1 แถวต่อ 1 upstream) | poll `/api/telemetry` ทุก 2 วินาที · `telemetry-pending` มีข้อความเป็นตัวเลขล้วน |
| ทุกหน้า | — | `build-stamp` ท้ายหน้า แสดง `STUDENT_TAG` · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ (โหมด GPU แสดง instance id ด้วย) | ใน `app/layout.tsx` (รวมหน้า `/login`) เช่น `hw-15a-c3bv3n · mock · a1b2c3d · 2026-12-20T08:15:30Z` · โหมด GPU ต่อท้าย `· modal ta-01J…` · layout ตั้ง `export const dynamic = "force-dynamic"` และอ่าน `process.env` ตอน request เพื่อไม่ให้เวลาและ `AI_MODE` ถูกฝังตอน `next build` |

แอตทริบิวต์ของแถว

| องค์ประกอบ | แอตทริบิวต์ | ค่าในระบบ |
|---|---|---|
| `result-row` | `data-item` | `items.filename` (ชื่อไฟล์เดิม) |
| | `data-unit` | `U1` / `U2` |
| | `data-urgent` | `true` / `false` |
| | `data-status` | `items.status` (`QUEUED` `PROCESSING` `OK` `WARN` `ALERT` `INVALID` `ERROR`) |
| | `data-original-status` | `items.original_status` (ยังไม่มี → ค่าเดียวกับ `data-status`) |
| | `data-seq` | `items.seq` · ว่าง (`""`) เมื่อยังไม่ถูกหยิบ |
| | `data-attempts` | `items.attempts` (0–3) |
| | `data-upstream` | `items.x_upstream` (ค่า `X-Upstream` ตามที่ได้รับ) · ว่างเมื่อยังไม่มี |
| | `data-request-id` | `items.request_id` (ค่า `X-Request-Id`) · ว่างเมื่อยังไม่มี |
| `report-row` | `data-unit` · `data-ok-rate` (`90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` | จาก `GET /api/report` (หัวข้อ 8) |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up`/`down`) · `data-count` (จำนวนคำตอบตั้งแต่ reset) | จาก `upstream_stats` (หัวข้อ 6.6) |

ข้อกำหนดร่วม
- หน้า `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (อย่างน้อย 300 แถว) รายการใหม่อยู่บน · ตัวกรองตามสถานะ (US-25 · Could) ถ้ามี ค่าตั้งต้นต้องเป็น "ทั้งหมด" เพื่อไม่ให้ซ่อน `result-row` จากชุดทดสอบ
- หน้า `/report` เปิดมาเป็นวันนี้ตามเวลา Asia/Bangkok · `total` = รายการที่ได้สถานะสุดท้ายแล้ว (`OK` + `WARN` + `ALERT` + `INVALID` + `ERROR`)
- คำขอที่ถูกปฏิเสธแสดงข้อความใน `submit-error` หรือ `override-error` และ **ไม่บันทึกรายการใดในชุดนั้น** · การปฏิเสธตาม G6 ตอบ HTTP 429 พร้อม `Retry-After` ที่ `POST /api/batches`
- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้าใด ถูกพากลับ `/login` (หน้าเว็บ) หรือได้ `403` (API)

### 9.5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14) และกลไกที่รองรับ

| รหัส | ทดสอบ | กติกา | คะแนน | กลไกในระบบ |
|---|---|---|---|---|
| V1 | เปิดระบบ · `/api/health` · ล็อกอิน 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | — | 1 | 9.1 · 9.2 · 7.1 · `gate.jpg` → `p3_nh0_nm0_nv0` → `OK` |
| V2 · V3 · V4 · V5 | ค่าขอบ 3 จุดตามตารางของโจทย์ | R1 · R2 · R3 · R4 | ข้อละ 2 | `evaluateStatus()` เทียบจำนวนเต็ม (R3 `NV*100 <= 50*P`) · mock อ่านชื่อไฟล์ |
| V6 | หลายเงื่อนไข → สถานะสำคัญที่สุด | G7 | 1 | R4 ก่อน → ALERT → WARN → OK |
| V7 | ชุด 30 / 31 · ไฟล์ 5,242,880 / 5,242,881 ไบต์ | G1 · G2 | 1 | `validateBatch()` ก่อนธุรกรรม (6.2) |
| V8 | ด่วน 5 รับ · 6 ปฏิเสธ · `data-urgent` | G3 | 1 | `MAX_URGENT_BATCH = 5` · `items.urgent` |
| V9 | หยุด → ปกติ 10 + ด่วน 5 + 5 → เปิด → `data-seq` | G4 | 1 | claim ล็อก `dispatcher_state` + `urgent_streak` (6.3) |
| V10 | `fail2` → ผลปกติ `attempts=3` · `poison` → `ERROR` `attempts=3` · รายการอื่นครบ | G5 | 1 | `X-Attempt` + ลองซ้ำใน worker (6.4) |
| V11 | หยุด → ค้าง 200 รับ · รายการที่ 201 → 429 `Retry-After: 60` · ด่วนยังรับ | G6 | 1 | advisory lock + `retryAfterSeconds()` (6.5) |
| V12 | แก้ผล: สิทธิ์ · เหตุผล 9 / 10 / 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 | `reasonOk()` · `overrides` · `original_status` |
| V13 | อัตราปกติ + สีแดง 3 จุด · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล (1) · CSV ตรงกับ `report-row` (1) | G9 · G10 · G11 | 2 | `okRate()` `rate10 < 900` · `csvReport()` ใช้ข้อมูลชุดเดียวกับ `report-row` |
| V14 | `staff2` ไม่เห็น `U1` · `admin1` ส่ง/แก้ไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 | `middleware.ts` + `requireRole()` + กรอง unit ใน SQL (7.2) |
| V15 | ส่ง 30 → `upstream-row` 2 แถว `data-count > 0` · `nginx_access.log` มี 2 upstream | — | 1 | `least_conn` + K = 4 คำขอพร้อมกัน · `upstream_stats` · log mount |
| V16 | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 → ไม่ใช่ `ERROR` ครบ 20 | — | 1 | `proxy_next_upstream error timeout non_idempotent` · `proxy_connect_timeout 2s` · `max_fails=1` |
| V17 | `BUG_MODE=1` → ไม่ผ่าน ≥ 3 กติกาใน R1–R4 · G3–G6 | — | 1 | ฟังก์ชันใน `lib/rules.ts` อ่าน `BUG_MODE` (`BUGS-SECRET.md`) |

---

## 10. โหมด GPU บน Modal

| เรื่อง | การออกแบบ |
|---|---|
| container | 1 function `gpu="A10G:2"` รันทุกช่วงต่อเนื่อง `setup → train → eval → serve → load → failover → teardown` ใน container เดียว ไม่รีสตาร์ท (K4) · `recorder.py` เป็นงานแรก · เขียนช่วงลง `~/hw/PHASE` |
| เทรน | **DDP บน 2 × A10G** (`device="0,1"` · `gpus = 2` ใน `train-config.json`) · `yolo11s.pt` 10 คลาส · `seed = 2404432068` · 80 epoch · `imgsz 640` · batch รวม 64 (32 ต่อ GPU) · ตัวคุมเวลาหยุดเมื่อ `เวลาที่ใช้ + 1.5 × เวลา epoch ล่าสุด > 52 นาที` → ช่วง `train` ≤ 60 นาที · `baseline.pt` = สำเนา `last.pt` เมื่อจบ epoch ที่ 3 (`trainer.epoch == 2`) · logic ของ log, baseline และตัวคุมเวลาอยู่ใน `ai/train/sitegate_trainer.py` (`SiteGateTrainer`) เพราะ callback หายใน process ลูกของ DDP · เลือก checkpoint และ `conf_threshold` จาก Validation Set 114 ภาพเท่านั้น · คัดลอก `best.pt` และ `baseline.pt` ไป `~/hw/results/train/weights/` ก่อนออกจากช่วง `train` (K5) · รายละเอียดอยู่ในสูตรเทรนของ B08 · **ความเสี่ยง:** ตาราง "2 แทร็ก" ของ HOMEWORK-README เขียนว่าแทร็ก A "เทรนบน GPU 1 ใบ" (ตัวเลือก DDP เขียนไว้เฉพาะแทร็ก B) · K4 ต้องการเพียง GPU ≥ 1 ใบมี util ≥ 30% ในช่วง `train` จึงผ่านทั้ง 2 แบบ แต่ผู้ตรวจที่ยึดตารางอาจถือว่า DDP ผิดข้อกำหนด · ถ้าจะลดความเสี่ยงให้เปลี่ยนเป็น `device=0` (`gpus = 1`) แล้วลด epoch ให้พอดี 60 นาที · ไม่ว่าเลือกแบบไหน ต้องบันทึกใน `train-config.json` และ `DATA-CARD.md` ให้ตรงกับที่รันจริง |
| failover (NFR-03) | `ai/loadgen/failover.py` ยิงโหลด 90 วินาที แล้วหยุด process กลุ่ม GPU 1 (`8201`–`8204`) ที่วินาทีที่ 30 ± 2 · NGINX ส่งต่อไปกลุ่ม GPU 0 ด้วย `proxy_next_upstream` (กติกาเดียวกับโหมดจำลองในหัวข้อ 5.5) |
| serve | `ai/serve/server.py` (FastAPI + micro-batch `MAX_BATCH=32` รอ 5 ms) · 4 process ต่อ GPU: `8101`–`8104` (`CUDA_VISIBLE_DEVICES=0`) · `8201`–`8204` (`CUDA_VISIBLE_DEVICES=1`) · ตอบตามหัวข้อ 5.3 |
| NGINX | ติดตั้งใน image (1.27) · config สร้างตอนเริ่มจาก template + `AI_API_KEY` ของ secret · upstream `127.0.0.1` เท่านั้น |
| eval / loadgen | รันใน container เดียวกัน ยิง `http://127.0.0.1:8080/v1/detect` พร้อม API key · อ่าน `X-Request-Id` / `X-Upstream` จากคำตอบ |
| เว็บโหมด GPU | laptop ตั้ง `.env`: `AI_MODE=gpu` · `AI_BASE_URL=<modal.forward(8080) URL>` · `AI_API_KEY=<key>` · `INSTANCE_ID=<Modal task id>` → `docker compose up -d web` · Dispatcher ใช้สัญญาเดียวกัน (service `nginx`/`mock-ai-*` ยังรันได้แต่ไม่ถูกเรียก) |
| ความลับ | key และ token อยู่ใน Modal secret / `.env` ที่ gitignored เท่านั้น · ไม่ print ลงล็อก |

---

## 11. โครงโค้ดใต้ `hw/app/` และตารางตามรอย

```text
hw/app/
├── docker-compose.yml          web · db · nginx · mock-ai-0 · mock-ai-1 (project "app")
├── .env.example                ค่าโหมดจำลองในหัวข้อ 9.1
├── logs/                       nginx_access.log · nginx_error.log (bind mount · .gitkeep)
├── nginx/templates/default.conf.template
├── mock-ai/                    Dockerfile · server.py (หัวข้อ 5.6)
├── web/
│   ├── Dockerfile              node:22-alpine · next build (standalone) · ฟังพอร์ต 3430
│   ├── db/schema.sql           ตารางหัวข้อ 2 · migrate + seed ตอนเริ่ม
│   ├── lib/rules.ts            กติกาทั้งหมด + BUG_MODE (หัวข้อ 8)
│   ├── lib/{db,auth,access,report,telemetry}.ts
│   ├── lib/dispatcher.ts       claim G4 · process G5 · recovery · upstream_stats
│   ├── instrumentation.ts      เริ่ม Dispatcher (Node runtime · กันเริ่มซ้ำด้วย globalThis)
│   ├── middleware.ts           ตรวจ session + สิทธิ์ของหน้า
│   ├── app/{login,submit,results,report,telemetry}/page.tsx · app/layout.tsx (build-stamp)
│   ├── app/api/...             หัวข้อ 7.3
│   └── tests/                  Vitest: rules · report · access
├── dashboard/                  dashboard ระหว่างเทรน + timelapse
└── ai/
    ├── train/                  train.py · baseline epoch 3 · split.json · logs
    ├── serve/                  server.py · nginx.conf.template · nginx_c1/c2 · start_cluster.sh
    ├── eval/                   eval_hidden.py (baseline + trained · ORDER)
    └── loadgen/                loadgen.py (c1 c2 c3) · failover.py
```

ตารางตามรอย: กติกา → จุดที่บังคับ → การทดสอบ

| กติกา | บังคับที่ | หัวข้อ | ทดสอบ |
|---|---|---|---|
| G1 · G2 · G3 | `validateBatch()` ใน `POST /api/batches` | 6.2 | V7 · V8 · unit test |
| G4 | claim transaction ใน `lib/dispatcher.ts` + `pickGroup()` | 6.3 | V9 |
| G5 | `process()` ใน `lib/dispatcher.ts` + `X-Attempt` ของ mock | 6.4 | V10 |
| G6 | advisory lock + `admitNormal()` / `retryAfterSeconds()` | 6.5 | V11 · test ส่งพร้อมกัน |
| G7 · R1–R4 | `evaluateStatus()` | 8 | V2–V6 · unit test |
| G8 | `reasonOk()` + `overrides` | 7.3 · 8 | V12 |
| G9 · G10 · G11 | `okRate()` · `csvReport()` · `GET /api/report[/csv]` | 8 | V13 |
| G12 | `middleware.ts` · `requireRole()` · กรอง unit | 7.2 | V14 |
| Failover | NGINX `proxy_next_upstream` · `max_fails` | 5.5 | V15 · V16 · `failover.py` |
