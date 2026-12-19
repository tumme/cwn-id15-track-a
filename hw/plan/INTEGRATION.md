# SiteGate integration report (B14, round 2)

Run date: 2026-12-19. Scope: Track A, problem 07, examinee 15. **No GPU or Modal job was started.**

## Result against the done criteria

| Criterion | Result | Evidence |
|---|---|---|
| `docker compose up` from a clean checkout | **PASS** | Clean copy of `hw/app` (no `node_modules`, `.next`, logs or `.env`), then `cp .env.example .env && docker compose -p sgclean up -d --build`: exit 0. `/api/health` returned 200 `{"status":"ok"}` on both web ports after 29 s, and db, mock-ai-0, mock-ai-1 and nginx were healthy. Host ports were overridden by env (`WEB_PORT_COMPAT=4430 WEB_PORT=4431 NGINX_PORT=18080`) because 3430 belongs to the Track B stack on this machine. The copy and its volume were removed afterwards. |
| Unit tests | **PASS** | `cd app/web && npm test`: Vitest 6/6. `npx tsc --noEmit`: clean. `py_compile` of every `app/**/*.py`: OK. |
| Full E2E suite | **PASS 64 · FAIL 0 · BLOCKED 4** (68/68 run, Playwright exit 0) | 2026-12-19T14:02:34Z–14:11:41Z, one port set for the harness and compose: `WEB_PORT=3431 WEB_PORT_COMPAT=3432 NGINX_PORT=8080`. P0 49/49 passed. See `test/TEST-REPORT.md` and `test/evidence/acceptance/`. |
| `modal_pipeline --dry-run` | **PASS** | `python3 app/ai/modal_pipeline.py --dry-run`: exit 0, `local_file_preflight.ok = true`, nothing missing. No Modal SDK or GPU was used. |
| DEF-01: 40 consecutive resets while workers run | **PASS** | In TC-FR13-01 (no harness retry): 40/40 returned 200 with the dispatcher idle, and 40/40 returned 200 with 1–4 items PROCESSING at every reset. 0 items were left 3 s after the last reset. `test/e2e/tools/reset_under_load.mjs` also gave 40/40, with an override racing the reset in 20 rounds (`test/evidence/acceptance-b14-run1/reset-under-load.json`). The web log had no `deadlock` line, and no TC in the final run needed a reset retry. |

**BLOCKED (needs real GPU results):** TC-FR15-01, TC-FR17-01, TC-NFR01-01 and TC-NFR02-01. They read `results/train/*`, `results/quality/*` and `results/serving/*`, which only the Modal A10G:2 run writes, and this block may not start that run. Their static code checks pass (3/3 and 4/4). The suite now reports them as BLOCKED with a reason instead of FAIL; they are not counted as passed. After the GPU run, rerun `cd test/e2e && npx playwright test specs/10-artifacts.spec.ts`.

## What was fixed

1. **Port mismatch between the E2E harness and compose** (the cause of the 47/68 in round 1)
   - `test/e2e/lib/env.ts` is now the single source of ports: `WEB_PORT` (3431), `WEB_PORT_COMPAT` (3432), `NGINX_PORT` (8080), `SIDE_PORT_A/B` (3491/3492). `BASE_URL` and `NGINX_URL` are derived from them. A `BASE_URL` whose port differs from `WEB_PORT` aborts the run.
   - `COMPOSE_ENV` passes the same `WEB_PORT`, `WEB_PORT_COMPAT` and `NGINX_PORT`, so the TC-BOOT-01 down/up, failover, `ENABLE_TEST_API=0` and `BUG_MODE` switches drive the stack the harness is testing.
   - Hard-coded `127.0.0.1:8080` in `specs/08-service.spec.ts` and side ports 3491/3492 in `specs/04-dispatch.spec.ts` and `specs/08-service.spec.ts` now come from env. The TC-BOOT-01 evidence page shows the real ports.
   - Round 1 used `BASE_URL=:4341` against project `sitegate-b14` while `sql()` and compose calls hit project `app`. That stack was torn down (`down -v`). The suite runs only on project `app`.
2. **DEF-01: reset deadlock** (`app/web/lib/db.ts`)
   - Reset locks `dispatcher_state` FOR UPDATE before the UPDATE and TRUNCATE, the same order the workers use.
   - It sets `lock_timeout 10s` and retries the whole transaction up to 5 times on `40P01`/`55P03`. This covers the remaining cycle: an override locks `items` and then `overrides`, while TRUNCATE locks `overrides` first.
   - `test/e2e/lib/api.ts` comment updated.
3. **DEF-02: build-stamp showed `nogit`**
   - `app/docker-compose.yml` passes `GIT_COMMIT` and `GITHUB_SHA` (plus `INSTANCE_ID`, `ACCOUNT_PASSWORD`, `SESSION_SECRET`, `AI_TIMEOUT_MS`, which the web reads but compose did not pass).
   - `app/web/lib/server-ui.ts` also reads `.git/packed-refs`.
   - Verified on the clean copy: `GITHUB_SHA=0123456…` shows `0123456`.
   - In the E2E run the stamp showed `c93f57a`, a **synthetic** sha1 of the `hw/app` tarball passed as `GITHUB_SHA`, because this workspace is not a git checkout. Without env or `.git` it still shows `nogit`, as DESIGN describes.
4. **Missing `app/.env.example`**
   - HOMEWORK-README tells the grader to run `cp .env.example .env`, and this file did not exist, so a clean checkout would have failed on the first command.
   - The new file holds mock defaults only, no secrets: `AI_MODE=mock`, `ENABLE_TEST_API=1`, `TEST_KEY=hw-test-key`, `BUG_MODE=0`, `MOCK_DELAY_MS=200`, `STUDENT_TAG=hw-15a-c3bv3n`, `WEB_PORT_COMPAT=3430`, `WEB_PORT=3431`, `NGINX_PORT=8080`, and the DB user/password used by compose and the test sidecar.
5. **Web healthcheck in compose**: `wget -qO- http://127.0.0.1:3430/api/health`. `docker compose ps` now shows all 5 services healthy.
6. **BLOCKED outcome in the E2E harness**
   - `specs/10-artifacts.spec.ts` blocks (Playwright skip plus annotation `BLOCKED`) after its static checks pass when GPU results are missing.
   - `lib/tc.ts` records `status: "blocked"` with `blocked_reason`, and the HUD shows BLOCKED in the GIF.
   - `tools/summarize.py` counts PASS, FAIL and BLOCKED separately.
7. **TC-FR13-01 extended** with a step that runs 40 resets while workers process items, checks that every reset met PROCESSING items, and checks for stale writes. A standalone check was added as `tools/reset_under_load.mjs`.
8. **Docs**
   - `docs/DESIGN.md` §9.1 env table: `POSTGRES_PASSWORD` is `sitegate-dev`, matching compose. The `GIT_COMMIT` row now describes how the commit is actually found. Rows were added for `NGINX_PORT` and `ACCOUNT_PASSWORD`. `docs/tools/check_design.py` still passes.
   - `test/e2e/README.md` documents the single-port env.
   - `test/TEST-REPORT.md`, `test/evidence/classification.json` and `test/evidence/dev-run-failures.md` were updated with real results.

## Runs (all real)

| Run | When (UTC) | Ports | Result |
|---|---|---|---|
| B14 round 1 | 13:37Z | harness 4341, compose 3431 (mismatch) | 47/21. Invalid run. |
| B14 round 2, run 1 | 13:51Z | 3431/3432/8080 for everything | 64 passed, 4 failed (GPU artifacts) → `test/evidence/acceptance-b14-run1/` |
| B14 round 2, final | 14:02Z | 3431/3432/8080 for everything | **64 PASS · 0 FAIL · 4 BLOCKED**. 68 GIFs, all within limits (960 px, 10 fps, ≤ 19.5 s, ≤ 3 MB; 31.9 MB total). |

## Not done or open

- The D5 bug-hunt suite (`BUG_MODE=1`) was not rerun in full this round. TC-FR14-01, which switches `BUG_MODE` 0/1 on R3, R4 and G3, passed 8/8. The earlier bug-hunt result (3/3 bugs caught) is in `test/BUG-HUNT.md`. BUGS-SECRET was not opened or changed.
- The 4 GPU TCs stay BLOCKED until the Modal run produces `results/`.
- Repo assembly (outside this block's folder): the root `README.md` and `.gitignore` header described in B01's board note, and `hw-final` tagging.
- The stack `app` is left running on 3431/3432/8080 with `BUG_MODE=0`.

## B10 round 3 (local driver fixes)

- `app/web/lib/db.ts` now updates the password hash on username conflicts while seeding `staff1`, `staff2`, `reviewer1` and `admin1`. Each web boot therefore applies the password selected by the current `AI_MODE`; the added `app/web/tests/db.test.ts` covers a GPU-to-mock restart and checks that the seed SQL refreshes the hashes.
- `app/ai/loadgen/gpu_scenes.py` reads `app/.env` (with existing process environment values taking precedence) and defaults its GIF output to root-level `evidence/gif/`, matching the submitted `hw/` layout. No B10 script writes to `ROOT/app/results` or `ROOT/app/evidence`.
- Round 2 pipeline fixes remain in place: the Modal weight download runs before local files are added to the image, `PROJECT_ROOT` has a short-path fallback, `RECORDER_PY` uses the documented Mac default, FastAPI `/v1/detect` is exercised with a real JPEG and model stub, and pipeline evaluation checks detect responses and prediction status rates.
- Verification for this round: `cd app/web && npm test` passed (7/7), `npx tsc --noEmit` passed, Python unit tests passed (4/4, including FastAPI `TestClient` with a real JPEG and stub model), Python `py_compile` passed, and `RECORDER_PY=/workspace/inputs/shared/t0_kit/recorder.py python3 app/ai/modal_pipeline.py --dry-run` passed with `local_file_preflight.ok=true`. Test-only Python dependencies were installed under `app/ai/.test-deps` and removed after the run. No Modal/GPU run was started; the requested Docker/Playwright driver run is left for the examiner on Mac.

## B10 round 2 (smoke-test fixes)

- `app/ai/modal_pipeline.py` now runs the weight-download `.run_commands(...)` before every `.add_local_*` call, and its `PROJECT_ROOT` calculation falls back safely when the mounted module has too few parents (for example `/root/modal_pipeline.py`).
- The recorder source is selected with `RECORDER_PY`; its default is `/Users/admin/Documents/GitHub/05_Final_Homework_id15/team-workspace/inputs/shared/t0_kit/recorder.py`. This Linux checkout supplied its existing recorder path explicitly for local dry-run preflight. The recorder file was not changed.
- Removed postponed annotations from `app/ai/serve/server.py` so FastAPI resolves the function-local `UploadFile` at route registration. Added a CPU `TestClient` test that uploads a generated real JPEG to `/v1/detect` with a model stub and verifies the response contract.
- Before quality evaluation, the Modal pipeline now posts a validation JPEG through NGINX and requires HTTP 200 plus `raw.boxes` and a valid `answer` object. After each baseline/trained hidden-eval pass it requires at least 95% HTTP 200 prediction statuses.
- Verification on this host: `python3 -m py_compile ...` passed; `python3 app/ai/smoke.py` passed; `RECORDER_PY=/workspace/inputs/shared/t0_kit/recorder.py python3 app/ai/modal_pipeline.py --dry-run` returned `local_file_preflight.ok=true`; `python3 -m unittest discover -s app/ai/tests -v` passed 2/2 using temporary FastAPI/Pillow/NumPy dependencies under `app/ai/`. Temporary dependencies were removed afterwards. No Modal or GPU run was started, and hidden-eval contents were not opened.

## B10 round 4 (C1 real ORDER items + E2E.md)

- `app/ai/loadgen/gpu_scenes.py` now requires the local archive path through `--hidden-eval-zip` or `HIDDEN_EVAL_ZIP`. It unpacks with the same safe extractor as the Modal pipeline into a temporary directory, derives `ORDER = sorted(ids, key=sha256("c3bv3nk7zkzm:" + id))`, checks an included ORDER file against that formula, and uploads the first ten original image files with their id filenames through the local GPU-mode web. The temporary extract is removed after capture.
- `app/ai/common.py` owns the shared ORDER formula; eval, loadgen, and the C1 driver use it. A bad or incomplete optional ORDER file now fails instead of silently changing item order.
- The driver saves web-observed status, request id, and UTC observation time in `results/deploy/web_observations.json`. The `gpu-e2e.gif` records login, file selection/submission, status progress, and the ten final result cards in ORDER sequence. It enforces at least 15 frames, at least 10 seconds, and at most 3 MiB.
- After downloading the Modal results volume into `results/`, create `results/deploy/E2E.md` with this single command: `python3 app/ai/loadgen/e2e_report.py`. It joins the web JSON request ids to `results/serving/nginx_access.log` and reports tag/instance, displayed statuses, NGINX upstream and HTTP status, `$msec` as UTC completion time, and `request_time`.
- Verification on this host: Python unit tests passed 8/8, including an internally generated fake hidden-eval zip, ORDER parity/mismatch checks, NGINX report join, 15-frame/10-second GIF limits, and the CPU FastAPI TestClient JPEG test. `RECORDER_PY=/workspace/inputs/shared/t0_kit/recorder.py python3 app/ai/modal_pipeline.py --dry-run` passed with no missing local files; Python compilation passed. No real hidden-eval zip was opened and no Modal/GPU run was started.

## B10 round 5 (nginx keep-alive RST fix)

- Set `keepalive_timeout 4s` inside the `gpu_models` upstream for every pipeline-rendered config (`nginx_c1.conf`, `nginx_c2.conf`, and c3's `nginx.conf`) and `app/ai/serve/nginx.conf.template`. The existing `least_conn`, `max_fails=1`, `fail_timeout=10s`, and `keepalive 64` settings are unchanged.
- Pipeline-launched Uvicorn workers now use `--timeout-keep-alive 75`; `start_cluster.sh` uses the same value. This keeps server idle connections open longer than NGINX retains its upstream connections.
- Added `app/ai/tests/test_keepalive.py`: it renders and checks all three pipeline configs and the serving template against the actual Uvicorn command and cluster launch script.
- Verification: `PYTHONPATH=app/ai/.test-deps python3 -m unittest discover -s app/ai/tests -v` passed 9/9; `nginx -t` in `nginx:1.27-alpine` passed for generated c1, c2, c3 configs and the template; `py_compile`, `bash -n`, and `RECORDER_PY=/workspace/inputs/shared/t0_kit/recorder.py python3 app/ai/modal_pipeline.py --dry-run` passed. No Modal/GPU run was started.

## B10 round 6 (GIF check + non-fatal evidence errors)

- `app/ai/loadgen/gpu_scenes.py` now checks the saved E2E GIF against the stated minimum of 10 frames and 10 seconds (`min_frames=10`). This accepts Pillow's coalescing of adjacent identical captures when the saved GIF still has at least ten frames and enough playback time.
- Scene capture and local GPU-mode web/browser startup failures now emit a warning, keep any output already written, and advance to the next scene. The driver still sends `serve_done` after the E2E capture attempt and `client_done` after the failover attempt; Modal phase errors still stop the driver.
- Added unit tests for 11 distinct saved GIF frames totaling 11.9 seconds despite repeated captured frames, and for a failed GIF save retaining a partial file while the next scene runs.
- Verification: `PYTHONPATH=app/ai/.test-deps python3 -m unittest discover -s app/ai/tests -v` passed 10/10, including the FastAPI `TestClient` JPEG/model-stub test; `python3 -m py_compile app/ai/modal_pipeline.py app/ai/loadgen/gpu_scenes.py app/ai/serve/server.py app/ai/tests/test_gpu_scenes.py app/ai/tests/test_server_detect.py` passed; `RECORDER_PY=/workspace/inputs/shared/t0_kit/recorder.py python3 app/ai/modal_pipeline.py --dry-run` passed with `local_file_preflight.ok=true`. Temporary test dependencies were removed. No Modal/GPU run was started.
