# Run summary · bughunt

TEST-PLAN TCs: 68 · recorded: 68 · passed: 55 · failed: 13 · missing: 0

| TC | Pri | Title | Result | Checks | Run s | GIF (KB · frames · GIF s · real s · speed-up) | Class | First failed check |
|---|---|---|---|---:|---:|---|---|---|
| TC-BOOT-01 | P0 | compose down/up --build: 5 services up, /api/health 200 within 600 s | PASS | 8/8 | 16.3 | not kept (bug-hunt run, test passed) |  |  |
| TC-AUTH-01 | P0 | login staff1: redirect, HttpOnly session, build-stamp | PASS | 7/7 | 1.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-AUTH-02 | P1 | wrong password: login-error, no session | PASS | 4/4 | 1.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-AUTH-03 | P0 | role matrix pages and APIs; staff2 cannot see U1 | PASS | 17/17 | 3.1 | not kept (bug-hunt run, test passed) |  |  |
| TC-G1-01 | P0 | normal batch of 0, 1, 2 photos | PASS | 7/7 | 5.4 | not kept (bug-hunt run, test passed) |  |  |
| TC-G1-02 | P0 | normal batch of 29, 30, 31 photos (30 final within 60 s) | PASS | 8/8 | 8.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-G2-01 | P0 | size boundary 5,242,879 / 5,242,880 / 5,242,881 bytes | PASS | 7/7 | 5.2 | not kept (bug-hunt run, test passed) |  |  |
| TC-G2-02 | P0 | real PNG and real JPEG are accepted | PASS | 6/6 | 2.6 | not kept (bug-hunt run, test passed) |  |  |
| TC-G2-03 | P0 | bad member rejects the whole batch (text .jpg, JPEG bytes .gif, real GIF) | PASS | 9/9 | 4.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-G3-01 | P0 | urgent batch of 4, 5, 6 photos | **FAIL** | 1/2 | 4.2 | [TC-G3-01.gif](../../../test/evidence/bughunt/gif/TC-G3-01.gif) · 288 · 35 · 3.5 · 3.4 · x1 | unclassified | urgent 5 accepted: got `"งานด่วนส่งได้ไม่เกิน 5 ภาพต่อชุด"` want `""` |
| TC-G4-01 | P0 | urgent streak <= 4 while normal waits (10 normal, 5 + 5 urgent) | **FAIL** | 1/2 | 3.2 | [TC-G4-01.gif](../../../test/evidence/bughunt/gif/TC-G4-01.gif) · 91 · 27 · 2.7 · 2.7 · x1 | unclassified | urgent 5 (staff2) accepted: got `400` want `201` |
| TC-G4-02 | P1 | only urgent waiting: urgent runs back to back, FIFO | **FAIL** | 0/0 | 127.4 | [TC-G4-02.gif](../../../test/evidence/bughunt/gif/TC-G4-02.gif) · 435 · 195 · 19.5 · 124.2 · x6.37 | unclassified | Error: items not final after 120000 ms:  |
| TC-G5-01 | P0 | ok / fail2 / poison: attempts 1 / 3 / 3, no 4th request | PASS | 8/8 | 7.6 | not kept (bug-hunt run, test passed) |  |  |
| TC-G5-02 | P0 | resubmitted poison is a new item with its own attempts | PASS | 6/6 | 8.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-G5-03 | P1 | upstream timeout, bad answer, refused connection count as failures | PASS | 7/7 | 13.2 | not kept (bug-hunt run, test passed) |  |  |
| TC-G6-01 | P0 | pending 199 + 1 = 200 is accepted | PASS | 4/4 | 5.4 | not kept (bug-hunt run, test passed) |  |  |
| TC-G6-02 | P0 | P=200: n=1,8,9,17 -> 429 with Retry-After 60,60,120,180 | PASS | 6/6 | 3.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G6-03 | P0 | P=200: urgent batch of 5 is still accepted | **FAIL** | 0/1 | 3.8 | [TC-G6-03.gif](../../../test/evidence/bughunt/gif/TC-G6-03.gif) · 226 · 31 · 3.1 · 3.1 · x1 | unclassified | urgent 5 at P=200 accepted: got `"งานด่วนส่งได้ไม่เกิน 5 ภาพต่อชุด"` want `""` |
| TC-R1-1 | P0 | R1 NH=0 (below line) -> OK | PASS | 4/4 | 3.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-R1-2 | P0 | R1 NH=1 (on line) -> ALERT | PASS | 4/4 | 3.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-R1-3 | P0 | R1 NH=2 (above line) -> ALERT | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R2-1 | P0 | R2 NM=0 -> OK | PASS | 4/4 | 3.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-R2-2 | P0 | R2 NM=1 -> WARN | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R2-3 | P0 | R2 NM=2 -> ALERT | PASS | 4/4 | 3.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-R2-4 | P0 | R2 NM=3 -> ALERT | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R3-1 | P0 | R3 P=4 NV=1 (25%) -> WARN | PASS | 4/4 | 3.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-R3-2 | P0 | R3 P=4 NV=2 (50%, on line) -> WARN | **FAIL** | 2/3 | 4.7 | [TC-R3-2.gif](../../../test/evidence/bughunt/gif/TC-R3-2.gif) · 486 · 38 · 3.8 · 3.8 · x1 | unclassified | p4_nh0_nm0_nv2_r3b.jpg data-status: got `"ALERT"` want `"WARN"` |
| TC-R3-3 | P0 | R3 P=4 NV=3 (75%) -> ALERT | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R4-1 | P0 | R4 P=0 -> INVALID | PASS | 4/4 | 3.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-R4-2 | P0 | R4 P=1 -> OK | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R4-3 | P0 | R4 P=2 -> OK | PASS | 4/4 | 3.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-R4-4 | P0 | R4 P=15 -> OK | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-R4-5 | P0 | R4 P=16 (upper line) -> INVALID | **FAIL** | 2/3 | 4.4 | [TC-R4-5.gif](../../../test/evidence/bughunt/gif/TC-R4-5.gif) · 473 · 38 · 3.8 · 3.8 · x1 | unclassified | p16_nh0_nm0_nv0_r4e.jpg data-status: got `"OK"` want `"INVALID"` |
| TC-R4-6 | P0 | R4 P=17 -> INVALID | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-PRI-1 | P0 | G7 R4 INVALID beats R1 ALERT | **FAIL** | 2/3 | 4.6 | [TC-PRI-1.gif](../../../test/evidence/bughunt/gif/TC-PRI-1.gif) · 435 · 39 · 3.9 · 3.8 · x1 | unclassified | p16_nh1_nm0_nv0_pri1.jpg data-status: got `"ALERT"` want `"INVALID"` |
| TC-MOCK-1 | P0 | name outside pattern -> default p3 -> OK | PASS | 4/4 | 2.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-G7-02 | P1 | G7 R2 WARN + R3 ALERT -> ALERT; R2 WARN + R3 WARN -> WARN | PASS | 5/5 | 5.5 | not kept (bug-hunt run, test passed) |  |  |
| TC-G7-03 | P1 | G7 R4 + R1 + R2 + R3 -> INVALID; R1 + R2 -> ALERT | PASS | 5/5 | 4.2 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR06-01 | P0 | reviewer sees 300 rows on one page, newest first, all row attributes | PASS | 6/6 | 21 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR06-02 | P1 | status filter, photo and box overlay, P/NH/NM/NV tiles | PASS | 12/12 | 9.6 | not kept (bug-hunt run, test passed) |  |  |
| TC-G8-01 | P0 | override reasons of 9 and 4 code points are rejected | PASS | 5/5 | 6.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G8-02 | P0 | reasons of 10 / 11 / padded 10 accepted, padded 9 rejected; original kept; audit | PASS | 8/8 | 9.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-G8-03 | P0 | staff1 / admin1 cannot override (403, no button, no audit) | PASS | 6/6 | 3.1 | not kept (bug-hunt run, test passed) |  |  |
| TC-G9-01 | P0 | U1 7 OK 2 WARN 1 ALERT 2 INVALID 1 ERROR -> total 13, 70.0, red | PASS | 3/3 | 4.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G9-02 | P1 | override WARN -> OK changes 70.0 to 80.0, total stays 13 | PASS | 3/3 | 7.9 | not kept (bug-hunt run, test passed) |  |  |
| TC-G9-03 | P1 | U2 D=0 -> NA none; D=1 (1 OK) -> 100.0; D=2 (1 OK 1 WARN) -> 50.0 | PASS | 3/3 | 6.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G9-04 | P1 | half-up rounding: 1/16 -> 6.3, 62/69 -> 89.9 | PASS | 2/2 | 8.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G9-05 | P1 | 188/209 -> 90.0 none; report day = Bangkok date of receipt | PASS | 4/4 | 14.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-G10-01 | P0 | red boundary on rounded rate: 89.9 red, 90.0 none, 90.1 none | PASS | 3/3 | 13.4 | not kept (bug-hunt run, test passed) |  |  |
| TC-G11-01 | P0 | CSV export: header, U1 row equals report-row, follows override | PASS | 4/4 | 7 | not kept (bug-hunt run, test passed) |  |  |
| TC-G12-01 | P0 | staff2 sees only U2; reviewer sees U1 and U2 | PASS | 3/3 | 4.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-G12-02 | P0 | admin1 cannot submit / see results / report; staff1 cannot open telemetry / report | PASS | 10/10 | 4.4 | not kept (bug-hunt run, test passed) |  |  |
| TC-G12-03 | P0 | reviewer1: results and report allowed, telemetry denied | PASS | 5/5 | 3.3 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR11-01 | P1 | health schema and build-stamp on every role page | **FAIL** | 6/7 | 6.1 | [TC-FR11-01.gif](../../../test/evidence/bughunt/gif/TC-FR11-01.gif) · 428 · 52 · 5.2 · 5.2 · x1 | unclassified | short commit is 7 hex characters (FR-11): got `"nogit"` want `true` |
| TC-FR13-01 | P0 | Test API: key required, feature flag, reset reliable | **FAIL** | 8/9 | 16.7 | [TC-FR13-01.gif](../../../test/evidence/bughunt/gif/TC-FR13-01.gif) · 391 · 150 · 15 · 15 · x1 | unclassified | 40/40 resets answer 200: got `2` want `0` |
| TC-FR14-01 | P1 | BUG_MODE 0 vs 1 on R3 50 %, R4 P=16, urgent 5; no hint on the page | PASS | 8/8 | 10.8 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR12-01 | P0 | mock contract: name parsing, suffix, fallback, poison, fail2, delay | PASS | 7/7 | 4.7 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR16-01 | P0 | NGINX: Bearer key checked, 401s never reach an upstream, ids returned | PASS | 7/7 | 2.9 | not kept (bug-hunt run, test passed) |  |  |
| TC-LB-01 | P1 | 30 photos use both mock upstreams (telemetry + access log) | PASS | 7/7 | 6.6 | not kept (bug-hunt run, test passed) |  |  |
| TC-FO-01 | P0 | stop mock-ai-1, wait 10 s, 20 photos all final non-ERROR, telemetry down | PASS | 6/6 | 19.3 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR04-01 | P0 | dispatcher: pause/resume, one request per attempt, seq on first pick, proxy headers stored | PASS | 6/6 | 10.3 | not kept (bug-hunt run, test passed) |  |  |
| TC-FR15-01 | P1 | training audit: seed, split, epochs, baseline after epoch 3, no Test set | **FAIL** | 3/4 | 2.7 | [TC-FR15-01.gif](../../../test/evidence/bughunt/gif/TC-FR15-01.gif) · 178 · 22 · 2.2 · 2.2 · x1 | unclassified | training artifacts present in results/train: got `["train/split.json", "train/train-config.json", "train/train-log.csv", "train/val-log.csv", "train/model-card.json", "train/data.yaml"]` want `[]` |
| TC-FR17-01 | P1 | eval / loadgen audit: ORDER, concurrency 4, N levels, warm-up 10 s, measure 60 s, failover 90 s | **FAIL** | 4/5 | 4.1 | [TC-FR17-01.gif](../../../test/evidence/bughunt/gif/TC-FR17-01.gif) · 200 · 36 · 3.6 · 3.5 · x1 | unclassified | eval / loadgen artifacts present: got `["quality/predictions.jsonl", "quality/baseline_predictions.jsonl", "serving/loadgen_raw.jsonl", "serving/summary.json", "serving/failover_timeline.json"]` want `[]` |
| TC-NFR01-01 | P1 | serving SLO: p95 latency <= 500 ms and error rate < 1 % per passed level | **FAIL** | 0/1 | 2.5 | [TC-NFR01-01.gif](../../../test/evidence/bughunt/gif/TC-NFR01-01.gif) · 97 · 22 · 2.2 · 2.2 · x1 | unclassified | serving/summary.json present: got `["serving/summary.json"]` want `[]` |
| TC-NFR02-01 | P1 | quality: trained f1_no_hardhat >= 0.800 and >= baseline + 0.050 | **FAIL** | 0/1 | 3.6 | [TC-NFR02-01.gif](../../../test/evidence/bughunt/gif/TC-NFR02-01.gif) · 127 · 32 · 3.2 · 3.2 · x1 | unclassified | quality predictions present: got `["quality/predictions.jsonl", "quality/baseline_predictions.jsonl"]` want `[]` |
| TC-NFR06-01 | P0 | concurrent batches at the cap, web restart mid-run, repeated override | PASS | 12/12 | 97.4 | not kept (bug-hunt run, test passed) |  |  |
| TC-NFR08-01 | P1 | data-testid / data-* contract on every page; rules unit tests without DB | PASS | 14/14 | 4.6 | not kept (bug-hunt run, test passed) |  |  |
| TC-NFR10-01 | P1 | env switches tag, AI_MODE, base URL, key, port without code edits; Bangkok report date | PASS | 6/6 | 4.6 | not kept (bug-hunt run, test passed) |  |  |

## Difference against the acceptance run (BUG_MODE=0)

| TC | acceptance | BUG_MODE=1 | First failed check in BUG_MODE=1 |
|---|---|---|---|
| TC-G3-01 | passed | failed | urgent 5 accepted: got `"งานด่วนส่งได้ไม่เกิน 5 ภาพต่อชุด"` want `""` |
| TC-G4-01 | passed | failed | urgent 5 (staff2) accepted: got `400` want `201` |
| TC-G4-02 | passed | failed | Error: items not final after 120000 ms:  |
| TC-G6-03 | passed | failed | urgent 5 at P=200 accepted: got `"งานด่วนส่งได้ไม่เกิน 5 ภาพต่อชุด"` want `""` |
| TC-R3-2 | passed | failed | p4_nh0_nm0_nv2_r3b.jpg data-status: got `"ALERT"` want `"WARN"` |
| TC-R4-5 | passed | failed | p16_nh0_nm0_nv0_r4e.jpg data-status: got `"OK"` want `"INVALID"` |
| TC-PRI-1 | passed | failed | p16_nh1_nm0_nv0_pri1.jpg data-status: got `"ALERT"` want `"INVALID"` |
