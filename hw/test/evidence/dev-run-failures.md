# Failures seen while building the suite (before the recorded runs)

Each was classified, then fixed (script) or reported (web). The recorded runs in `acceptance/` and `bughunt/` are the source of truth for TEST-REPORT.md.

| Phase | TC | What failed | Class | Action |
|---|---|---|---|---|
| development (before acceptance run 1, 12:49Z) | TC-R1-2 | `POST /api/test/reset` answered 503 (`deadlock detected` in web log) | web | DEF-01; harness retries reset and records every retry; TC-FR13-01 measures the rate |
| development | TC-G5-03 | `docker run -p 3433` failed: port taken by the Track B stack on the same machine | script (environment) | temporary containers moved to 3491/3492 |
| development | TC-FR06-01 | batch 7 of 300 rows got HTTP 429 | script | loader ignored the G6 cap (correct web behaviour); now waits until pending <= 170 |
| development | TC-G9-05 | expected no `report-row` for an empty day | script | design returns one row per unit with total 0 / `NA`; assertion changed to that |
| development | TC-FR14-01 | "no `bug` text on the page" was true | script | the check read the test HUD overlay (it names BUG_MODE); now reads the page without the HUD |
| bug-hunt run 1, 13:05:38Z | TC-FR04-01 (BUG_MODE=1) | 9 access-log lines in the window instead of 5 | script | isolation: the failed TC-G6-03 before it left 200 queued items and the teardown resumed the dispatcher; their in-flight requests fell into FR04-01's log window. Teardown now resets after a failure and FR04-01 waits 2 s before opening the window. Run 1 kept in `bughunt-run1/` (log + JSON) |
| review between bug-hunt run 1 and run 2 (13:10Z–13:11Z) | TC-FO-01 | check passed on unrelated `buffered` warnings plus a separate 8201 line | script (too loose) | now requires one error-log line with `:8201` and a connect failure |
| B14 run 1, 13:37Z | 21 TCs (rows read back as 0, env switches without effect, failover `up`) | 47/68 | script | harness `BASE_URL=:4341` (project `sitegate-b14`) while `COMPOSE_ENV` / `sql()` / TC-BOOT-01 drove project `app` on 3431/3432 and NGINX `:8080` was hard-coded. `lib/env.ts` is now the single source (`WEB_PORT`, `WEB_PORT_COMPAT`, `NGINX_PORT`, `SIDE_PORT_A/B`; `BASE_URL` / `NGINX_URL` derived; mismatching `BASE_URL` aborts) |
