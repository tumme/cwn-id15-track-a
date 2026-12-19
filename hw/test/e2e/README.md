# SiteGate E2E (phase D4 / D5)

Playwright suite that runs **every Test Case in `test/TEST-PLAN.md`** against the mock-mode stack and records
**one GIF per Test Case** in `hw/evidence/gif/TC-*.gif` (10 fps, 960 px wide, <= 3 MB, <= 20 s).

## Run

```bash
export WEB_PORT=3431 WEB_PORT_COMPAT=3432 NGINX_PORT=8080   # same env for compose and the suite
cd hw/app && docker compose up -d --build
cd ../test/e2e
npm ci                                   # @playwright/test 1.66.0-alpha-2026-11-18 (= Chromium 1255 in /opt/ms-playwright)
python3 -m venv .venv && .venv/bin/pip install pillow   # only for fixtures / GIF check
npm test                                 # acceptance run, BASE_URL = http://127.0.0.1:$WEB_PORT
npm run gifs                             # verify every GIF against the limits (decodes every frame)
npm run summary                          # test/evidence/acceptance/summary.md
# D5: web with BUG_MODE=1, same suite, results in test/evidence/bughunt/
(cd ../../app && BUG_MODE=1 docker compose up -d --no-build --no-deps web)
npm run test:bughunt && npm run summary:bughunt
```

Ports (single source: `lib/env.ts`): the harness and every `docker compose` call it makes (TC-BOOT-01 down/up,
failover, `ENABLE_TEST_API=0`, `BUG_MODE`) read the same variables as `hw/app/docker-compose.yml`:
`WEB_PORT` (default 3431, the harness `BASE_URL` is `http://127.0.0.1:$WEB_PORT`), `WEB_PORT_COMPAT` (3432 here; 3430 in
`.env.example`), `NGINX_PORT` (8080) and `SIDE_PORT_A` / `SIDE_PORT_B` (3491 / 3492, temporary side containers).
If a port is taken, export the override once and run both compose and the suite in that shell:

```bash
export WEB_PORT=4431 WEB_PORT_COMPAT=4430 NGINX_PORT=18080
(cd ../../app && docker compose up -d --build) && npm test
```

Setting `BASE_URL` to a port other than `WEB_PORT` aborts the run. `TEST_KEY` defaults to `hw-test-key`.
Some TCs drive Docker (compose project `app`) and read `hw/app/logs/nginx_*.log` and the database
(`docker compose exec db psql`). Workers = 1: every TC starts with `POST /api/test/reset`.
DEF-01 regression (40 resets while workers run): `WEB_PORT=3431 node tools/reset_under_load.mjs 40 out.json`.

## Layout

| Path | What |
|---|---|
| `specs/00-boot … 10-artifacts` | one `test()` per TEST-PLAN id; title starts with the id |
| `lib/tc.ts` | fixture per TC: HUD overlay, GIF recorder, recorded checks, JSON record in `test/evidence/<run>/tc/` |
| `lib/gif.ts` | CDP screencast -> 10 fps timeline -> GIF (unchanged pixels transparent; runs > 19.5 s are time-lapsed, HUD shows real seconds) |
| `lib/hud.ts` | bottom bar on every frame: TC id, step, last checks, real elapsed time, copy of `build-stamp` |
| `lib/data.ts` | upload builders; every image is a real dataset photo whose labels equal the counts in its file name |
| `lib/sidecar.ts` | temporary fake upstream / second web on its own DB (TC-G5-03, TC-NFR10-01), host ports 3491-3492 |
| `fixtures/real/` | 28 label-matched photos + PNG/GIF variants, `labels/*.json`, `manifest.json`, `ATTRIBUTION.md` |
| `tools/build_fixtures.py` | rebuilds `fixtures/real` from the dataset zips (crop / mosaic, labels recounted, fails on any mismatch) |
| `tools/check_gifs.py`, `tools/summarize.py` | evidence checks and run summaries |

## Test images (CC BY 4.0)

Source: Roboflow Universe **construction-site-safety** (`roboflow-universe-projects`), CC BY 4.0, via the Hugging Face
mirror `keremberke/construction-safety-object-detection` (train + valid only; the Test Set is never used). The 10-class
v28 export used for training lives only in the Modal volume, so this copy (same project, raw export, COCO labels with
`person`, `no-hardhat`, `no-mask`, `no-safety vest`) is used. Where no single photo has the needed counts, crops that cut
no relevant box are combined into 2x2 / 3x3 / 4x4 mosaics (the dataset's own Training Set is mosaic-augmented); labels are
transformed and recounted, and the build fails if a count differs from the file name. Only a few raw photos label
people who have no PPE violation, so P >= 15 mosaics repeat the same crop. 5 MB boundary files are made at run time by
padding a real photo with JPEG COM segments (`paddedJpeg`).
