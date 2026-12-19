# Run summary · acceptance

TEST-PLAN TCs: 68 · recorded: 68 · passed: 62 · failed: 6 · missing: 0

| TC | Title | Result | Checks | Run s | GIF (KB · frames · GIF s · real s · speed-up) | First failed check |
|---|---|---|---:|---:|---|---|
| TC-BOOT-01 | compose down/up --build: 5 services up, /api/health 200 within 600 s | PASS | 8/8 | 19.6 | [TC-BOOT-01.gif](../../../evidence/gif/TC-BOOT-01.gif) · 725 · 175 · 17.5 · 17.4 · x1 |  |
| TC-AUTH-01 | login staff1: redirect, HttpOnly session, build-stamp | PASS | 7/7 | 2.2 | [TC-AUTH-01.gif](../../../evidence/gif/TC-AUTH-01.gif) · 162 · 18 · 1.8 · 1.8 · x1 |  |
| TC-AUTH-02 | wrong password: login-error, no session | PASS | 4/4 | 2.1 | [TC-AUTH-02.gif](../../../evidence/gif/TC-AUTH-02.gif) · 108 · 18 · 1.8 · 1.8 · x1 |  |
| TC-AUTH-03 | role matrix pages and APIs; staff2 cannot see U1 | PASS | 17/17 | 3.9 | [TC-AUTH-03.gif](../../../evidence/gif/TC-AUTH-03.gif) · 520 · 32 · 3.2 · 3.1 · x1 |  |
| TC-G1-01 | normal batch of 0, 1, 2 photos | PASS | 7/7 | 5 | [TC-G1-01.gif](../../../evidence/gif/TC-G1-01.gif) · 635 · 42 · 4.2 · 4.1 · x1 |  |
| TC-G1-02 | normal batch of 29, 30, 31 photos (30 final within 60 s) | PASS | 8/8 | 10.3 | [TC-G1-02.gif](../../../evidence/gif/TC-G1-02.gif) · 921 · 88 · 8.8 · 8.8 · x1 |  |
| TC-G2-01 | size boundary 5,242,879 / 5,242,880 / 5,242,881 bytes | PASS | 7/7 | 6.3 | [TC-G2-01.gif](../../../evidence/gif/TC-G2-01.gif) · 608 · 54 · 5.4 · 5.3 · x1 |  |
| TC-G2-02 | real PNG and real JPEG are accepted | PASS | 6/6 | 3.2 | [TC-G2-02.gif](../../../evidence/gif/TC-G2-02.gif) · 502 · 26 · 2.6 · 2.6 · x1 |  |
| TC-G2-03 | bad member rejects the whole batch (text .jpg, JPEG bytes .gif, real GIF) | PASS | 9/9 | 5.9 | [TC-G2-03.gif](../../../evidence/gif/TC-G2-03.gif) · 387 · 49 · 4.9 · 4.8 · x1 |  |
| TC-G3-01 | urgent batch of 4, 5, 6 photos | PASS | 7/7 | 5.4 | [TC-G3-01.gif](../../../evidence/gif/TC-G3-01.gif) · 700 · 46 · 4.6 · 4.6 · x1 |  |
| TC-G4-01 | urgent streak <= 4 while normal waits (10 normal, 5 + 5 urgent) | PASS | 8/8 | 8.1 | [TC-G4-01.gif](../../../evidence/gif/TC-G4-01.gif) · 770 · 69 · 6.9 · 6.8 · x1 |  |
| TC-G4-02 | only urgent waiting: urgent runs back to back, FIFO | PASS | 3/3 | 5 | [TC-G4-02.gif](../../../evidence/gif/TC-G4-02.gif) · 306 · 45 · 4.5 · 4.5 · x1 |  |
| TC-G5-01 | ok / fail2 / poison: attempts 1 / 3 / 3, no 4th request | PASS | 8/8 | 8.4 | [TC-G5-01.gif](../../../evidence/gif/TC-G5-01.gif) · 811 · 73 · 7.3 · 7.2 · x1 |  |
| TC-G5-02 | resubmitted poison is a new item with its own attempts | PASS | 6/6 | 9.7 | [TC-G5-02.gif](../../../evidence/gif/TC-G5-02.gif) · 622 · 85 · 8.5 · 8.4 · x1 |  |
| TC-G5-03 | upstream timeout, bad answer, refused connection count as failures | PASS | 7/7 | 14.7 | [TC-G5-03.gif](../../../evidence/gif/TC-G5-03.gif) · 516 · 129 · 12.9 · 12.8 · x1 |  |
| TC-G6-01 | pending 199 + 1 = 200 is accepted | PASS | 4/4 | 6.2 | [TC-G6-01.gif](../../../evidence/gif/TC-G6-01.gif) · 336 · 54 · 5.4 · 5.4 · x1 |  |
| TC-G6-02 | P=200: n=1,8,9,17 -> 429 with Retry-After 60,60,120,180 | PASS | 6/6 | 4.2 | [TC-G6-02.gif](../../../evidence/gif/TC-G6-02.gif) · 275 · 37 · 3.7 · 3.6 · x1 |  |
| TC-G6-03 | P=200: urgent batch of 5 is still accepted | PASS | 3/3 | 4.7 | [TC-G6-03.gif](../../../evidence/gif/TC-G6-03.gif) · 286 · 42 · 4.2 · 4.1 · x1 |  |
| TC-R1-1 | R1 NH=0 (below line) -> OK | PASS | 4/4 | 4.3 | [TC-R1-1.gif](../../../evidence/gif/TC-R1-1.gif) · 392 · 38 · 3.8 · 3.8 · x1 |  |
| TC-R1-2 | R1 NH=1 (on line) -> ALERT | PASS | 4/4 | 2.9 | [TC-R1-2.gif](../../../evidence/gif/TC-R1-2.gif) · 365 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R1-3 | R1 NH=2 (above line) -> ALERT | PASS | 4/4 | 4.4 | [TC-R1-3.gif](../../../evidence/gif/TC-R1-3.gif) · 394 · 39 · 3.9 · 3.8 · x1 |  |
| TC-R2-1 | R2 NM=0 -> OK | PASS | 4/4 | 3 | [TC-R2-1.gif](../../../evidence/gif/TC-R2-1.gif) · 366 · 26 · 2.6 · 2.5 · x1 |  |
| TC-R2-2 | R2 NM=1 -> WARN | PASS | 4/4 | 3.1 | [TC-R2-2.gif](../../../evidence/gif/TC-R2-2.gif) · 371 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R2-3 | R2 NM=2 -> ALERT | PASS | 4/4 | 3 | [TC-R2-3.gif](../../../evidence/gif/TC-R2-3.gif) · 341 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R2-4 | R2 NM=3 -> ALERT | PASS | 4/4 | 2.9 | [TC-R2-4.gif](../../../evidence/gif/TC-R2-4.gif) · 340 · 26 · 2.6 · 2.5 · x1 |  |
| TC-R3-1 | R3 P=4 NV=1 (25%) -> WARN | PASS | 4/4 | 3 | [TC-R3-1.gif](../../../evidence/gif/TC-R3-1.gif) · 381 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R3-2 | R3 P=4 NV=2 (50%, on line) -> WARN | PASS | 4/4 | 3.1 | [TC-R3-2.gif](../../../evidence/gif/TC-R3-2.gif) · 393 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R3-3 | R3 P=4 NV=3 (75%) -> ALERT | PASS | 4/4 | 4.4 | [TC-R3-3.gif](../../../evidence/gif/TC-R3-3.gif) · 416 · 38 · 3.8 · 3.7 · x1 |  |
| TC-R4-1 | R4 P=0 -> INVALID | PASS | 4/4 | 3 | [TC-R4-1.gif](../../../evidence/gif/TC-R4-1.gif) · 394 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R4-2 | R4 P=1 -> OK | PASS | 4/4 | 3 | [TC-R4-2.gif](../../../evidence/gif/TC-R4-2.gif) · 348 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R4-3 | R4 P=2 -> OK | PASS | 4/4 | 4.1 | [TC-R4-3.gif](../../../evidence/gif/TC-R4-3.gif) · 376 · 36 · 3.6 · 3.5 · x1 |  |
| TC-R4-4 | R4 P=15 -> OK | PASS | 4/4 | 2.9 | [TC-R4-4.gif](../../../evidence/gif/TC-R4-4.gif) · 314 · 26 · 2.6 · 2.5 · x1 |  |
| TC-R4-5 | R4 P=16 (upper line) -> INVALID | PASS | 4/4 | 2.9 | [TC-R4-5.gif](../../../evidence/gif/TC-R4-5.gif) · 387 · 25 · 2.5 · 2.5 · x1 |  |
| TC-R4-6 | R4 P=17 -> INVALID | PASS | 4/4 | 2.9 | [TC-R4-6.gif](../../../evidence/gif/TC-R4-6.gif) · 383 · 25 · 2.5 · 2.5 · x1 |  |
| TC-PRI-1 | G7 R4 INVALID beats R1 ALERT | PASS | 4/4 | 2.9 | [TC-PRI-1.gif](../../../evidence/gif/TC-PRI-1.gif) · 383 · 25 · 2.5 · 2.5 · x1 |  |
| TC-MOCK-1 | name outside pattern -> default p3 -> OK | PASS | 4/4 | 2.9 | [TC-MOCK-1.gif](../../../evidence/gif/TC-MOCK-1.gif) · 349 · 25 · 2.5 · 2.5 · x1 |  |
| TC-G7-02 | G7 R2 WARN + R3 ALERT -> ALERT; R2 WARN + R3 WARN -> WARN | PASS | 5/5 | 5 | [TC-G7-02.gif](../../../evidence/gif/TC-G7-02.gif) · 628 · 40 · 4 · 3.9 · x1 |  |
| TC-G7-03 | G7 R4 + R1 + R2 + R3 -> INVALID; R1 + R2 -> ALERT | PASS | 5/5 | 6.3 | [TC-G7-03.gif](../../../evidence/gif/TC-G7-03.gif) · 685 · 53 · 5.3 · 5.2 · x1 |  |
| TC-FR06-01 | reviewer sees 300 rows on one page, newest first, all row attributes | PASS | 6/6 | 23.5 | [TC-FR06-01.gif](../../../evidence/gif/TC-FR06-01.gif) · 1547 · 195 · 19.5 · 20.6 · x1.06 |  |
| TC-FR06-02 | status filter, photo and box overlay, P/NH/NM/NV tiles | PASS | 12/12 | 10.4 | [TC-FR06-02.gif](../../../evidence/gif/TC-FR06-02.gif) · 1213 · 87 · 8.7 · 8.6 · x1 |  |
| TC-G8-01 | override reasons of 9 and 4 code points are rejected | PASS | 5/5 | 7.7 | [TC-G8-01.gif](../../../evidence/gif/TC-G8-01.gif) · 770 · 66 · 6.6 · 6.6 · x1 |  |
| TC-G8-02 | reasons of 10 / 11 / padded 10 accepted, padded 9 rejected; original kept; audit | PASS | 8/8 | 12.1 | [TC-G8-02.gif](../../../evidence/gif/TC-G8-02.gif) · 1993 · 100 · 10 · 9.9 · x1 |  |
| TC-G8-03 | staff1 / admin1 cannot override (403, no button, no audit) | PASS | 6/6 | 3.8 | [TC-G8-03.gif](../../../evidence/gif/TC-G8-03.gif) · 389 · 32 · 3.2 · 3.1 · x1 |  |
| TC-G9-01 | U1 7 OK 2 WARN 1 ALERT 2 INVALID 1 ERROR -> total 13, 70.0, red | PASS | 3/3 | 5.2 | [TC-G9-01.gif](../../../evidence/gif/TC-G9-01.gif) · 186 · 47 · 4.7 · 4.7 · x1 |  |
| TC-G9-02 | override WARN -> OK changes 70.0 to 80.0, total stays 13 | PASS | 3/3 | 8.4 | [TC-G9-02.gif](../../../evidence/gif/TC-G9-02.gif) · 806 · 74 · 7.4 · 7.3 · x1 |  |
| TC-G9-03 | U2 D=0 -> NA none; D=1 (1 OK) -> 100.0; D=2 (1 OK 1 WARN) -> 50.0 | PASS | 3/3 | 7.5 | [TC-G9-03.gif](../../../evidence/gif/TC-G9-03.gif) · 250 · 67 · 6.7 · 6.6 · x1 |  |
| TC-G9-04 | half-up rounding: 1/16 -> 6.3, 62/69 -> 89.9 | PASS | 2/2 | 9.7 | [TC-G9-04.gif](../../../evidence/gif/TC-G9-04.gif) · 269 · 88 · 8.8 · 8.7 · x1 |  |
| TC-G9-05 | 188/209 -> 90.0 none; report day = Bangkok date of receipt | PASS | 4/4 | 16.4 | [TC-G9-05.gif](../../../evidence/gif/TC-G9-05.gif) · 378 · 149 · 14.9 · 14.9 · x1 |  |
| TC-G10-01 | red boundary on rounded rate: 89.9 red, 90.0 none, 90.1 none | PASS | 3/3 | 14.8 | [TC-G10-01.gif](../../../evidence/gif/TC-G10-01.gif) · 362 · 134 · 13.4 · 13.4 · x1 |  |
| TC-G11-01 | CSV export: header, U1 row equals report-row, follows override | PASS | 4/4 | 8.4 | [TC-G11-01.gif](../../../evidence/gif/TC-G11-01.gif) · 815 · 74 · 7.4 · 7.3 · x1 |  |
| TC-G12-01 | staff2 sees only U2; reviewer sees U1 and U2 | PASS | 3/3 | 4.4 | [TC-G12-01.gif](../../../evidence/gif/TC-G12-01.gif) · 299 · 39 · 3.9 · 3.8 · x1 |  |
| TC-G12-02 | admin1 cannot submit / see results / report; staff1 cannot open telemetry / report | PASS | 10/10 | 6.2 | [TC-G12-02.gif](../../../evidence/gif/TC-G12-02.gif) · 247 · 55 · 5.5 · 5.5 · x1 |  |
| TC-G12-03 | reviewer1: results and report allowed, telemetry denied | PASS | 5/5 | 3.8 | [TC-G12-03.gif](../../../evidence/gif/TC-G12-03.gif) · 240 · 33 · 3.3 · 3.3 · x1 |  |
| TC-FR11-01 | health schema and build-stamp on every role page | **FAIL** | 6/7 | 6 | [TC-FR11-01.gif](../../../evidence/gif/TC-FR11-01.gif) · 427 · 52 · 5.2 · 5.2 · x1 | short commit is 7 hex characters (FR-11): got `"nogit"` want `true` |
| TC-FR13-01 | Test API: key required, feature flag, reset reliable | **FAIL** | 8/9 | 29.4 | [TC-FR13-01.gif](../../../evidence/gif/TC-FR13-01.gif) · 435 · 195 · 19.5 · 26.9 · x1.38 | 40/40 resets answer 200: got `1` want `0` |
| TC-FR14-01 | BUG_MODE 0 vs 1 on R3 50 %, R4 P=16, urgent 5; no hint on the page | PASS | 8/8 | 12.9 | [TC-FR14-01.gif](../../../evidence/gif/TC-FR14-01.gif) · 1720 · 108 · 10.8 · 10.7 · x1 |  |
| TC-FR12-01 | mock contract: name parsing, suffix, fallback, poison, fail2, delay | PASS | 7/7 | 5.5 | [TC-FR12-01.gif](../../../evidence/gif/TC-FR12-01.gif) · 212 · 48 · 4.8 · 4.7 · x1 |  |
| TC-FR16-01 | NGINX: Bearer key checked, 401s never reach an upstream, ids returned | PASS | 7/7 | 3.3 | [TC-FR16-01.gif](../../../evidence/gif/TC-FR16-01.gif) · 129 · 29 · 2.9 · 2.9 · x1 |  |
| TC-LB-01 | 30 photos use both mock upstreams (telemetry + access log) | PASS | 7/7 | 7.6 | [TC-LB-01.gif](../../../evidence/gif/TC-LB-01.gif) · 529 · 67 · 6.7 · 6.6 · x1 |  |
| TC-FO-01 | stop mock-ai-1, wait 10 s, 20 photos all final non-ERROR, telemetry down | PASS | 6/6 | 21.3 | [TC-FO-01.gif](../../../evidence/gif/TC-FO-01.gif) · 445 · 193 · 19.3 · 19.3 · x1 |  |
| TC-FR04-01 | dispatcher: pause/resume, one request per attempt, seq on first pick, proxy headers stored | PASS | 6/6 | 9.6 | [TC-FR04-01.gif](../../../evidence/gif/TC-FR04-01.gif) · 750 · 84 · 8.4 · 8.3 · x1 |  |
| TC-FR15-01 | training audit: seed, split, epochs, baseline after epoch 3, no Test set | **FAIL** | 3/4 | 2.5 | [TC-FR15-01.gif](../../../evidence/gif/TC-FR15-01.gif) · 171 · 22 · 2.2 · 2.2 · x1 | training artifacts present in results/train: got `["train/split.json", "train/train-config.json", "train/train-log.csv", "train/val-log.csv", "train/model-card.json", "train/data.yaml"]` want `[]` |
| TC-FR17-01 | eval / loadgen audit: ORDER, concurrency 4, N levels, warm-up 10 s, measure 60 s, failover 90 s | **FAIL** | 4/5 | 2.6 | [TC-FR17-01.gif](../../../evidence/gif/TC-FR17-01.gif) · 170 · 22 · 2.2 · 2.2 · x1 | eval / loadgen artifacts present: got `["quality/predictions.jsonl", "quality/baseline_predictions.jsonl", "serving/loadgen_raw.jsonl", "serving/summary.json", "serving/failover_timeline.json"]` want `[]` |
| TC-NFR01-01 | serving SLO: p95 latency <= 500 ms and error rate < 1 % per passed level | **FAIL** | 0/1 | 2.5 | [TC-NFR01-01.gif](../../../evidence/gif/TC-NFR01-01.gif) · 96 · 22 · 2.2 · 2.1 · x1 | serving/summary.json present: got `["serving/summary.json"]` want `[]` |
| TC-NFR02-01 | quality: trained f1_no_hardhat >= 0.800 and >= baseline + 0.050 | **FAIL** | 0/1 | 2.6 | [TC-NFR02-01.gif](../../../evidence/gif/TC-NFR02-01.gif) · 111 · 22 · 2.2 · 2.2 · x1 | quality predictions present: got `["quality/predictions.jsonl", "quality/baseline_predictions.jsonl"]` want `[]` |
| TC-NFR06-01 | concurrent batches at the cap, web restart mid-run, repeated override | PASS | 12/12 | 102.5 | [TC-NFR06-01.gif](../../../evidence/gif/TC-NFR06-01.gif) · 729 · 195 · 19.5 · 98.9 · x5.07 |  |
| TC-NFR08-01 | data-testid / data-* contract on every page; rules unit tests without DB | PASS | 14/14 | 5.1 | [TC-NFR08-01.gif](../../../evidence/gif/TC-NFR08-01.gif) · 532 · 43 · 4.3 · 4.2 · x1 |  |
| TC-NFR10-01 | env switches tag, AI_MODE, base URL, key, port without code edits; Bangkok report date | PASS | 6/6 | 4.9 | [TC-NFR10-01.gif](../../../evidence/gif/TC-NFR10-01.gif) · 283 · 43 · 4.3 · 4.3 · x1 |  |
