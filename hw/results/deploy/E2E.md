# C1 web-to-NGINX E2E evidence

- Instance: `ta-01MA8Z50S9F6WJK9ZNXG7E3YMR`
- Tag: `hw-15a-c3bv3n`
- Nonce: `c3bv3nk7zkzm`
- Input: first 10 ids of nonce-derived ORDER, uploaded through the local web while AI_MODE=gpu.

## Items as shown by the web

| ORDER | id | Web status | Web request_id | Observed UTC |
|---:|---|---|---|---|
| 1 | `61a0a599` | ALERT | `3cc8b6e7b7b33f1b4e84987e0618c7e5` | 2026-12-20T05:53:42.542Z |
| 2 | `e66cbb7e` | OK | `4fc5a76be130c6b658cce28fdd67be3d` | 2026-12-20T05:53:42.542Z |
| 3 | `d2e238ba` | OK | `fbf9b2af2bb8b63bc0af5cbb665af8df` | 2026-12-20T05:53:42.542Z |
| 4 | `9f631a82` | INVALID | `ba3e38bd0f6df30425d7ba8b452dbe11` | 2026-12-20T05:53:42.542Z |
| 5 | `efba7e46` | ALERT | `a4037bd38f547ef7ff07d125fe6eeb00` | 2026-12-20T05:53:42.542Z |
| 6 | `1997798e` | ALERT | `60d241749585eb216b332d9abe6da32b` | 2026-12-20T05:53:42.542Z |
| 7 | `77e8d8d4` | INVALID | `2f339593a64d591c1b2af2554b034afd` | 2026-12-20T05:53:42.542Z |
| 8 | `e570548c` | ALERT | `f79da4af975e51c5099b87f294f7a1e9` | 2026-12-20T05:53:42.542Z |
| 9 | `d23923aa` | INVALID | `c58d62102f61b95042e35e6c45e12bc7` | 2026-12-20T05:53:42.542Z |
| 10 | `6e3356a9` | OK | `36ca335afb9822e297467bba49e475a0` | 2026-12-20T05:53:42.542Z |

## Matching requests in `results/serving/nginx_access.log`

`completed UTC` is `$msec` converted to UTC; `request_time` is the logged NGINX value in seconds.

| id | request_id | x_upstream | HTTP | Completed UTC | request_time (s) |
|---|---|---|---:|---|---:|
| `61a0a599` | `3cc8b6e7b7b33f1b4e84987e0618c7e5` | `127.0.0.1:8101` | 200 | 2026-12-20T05:53:39.043Z | 1.275 |
| `e66cbb7e` | `4fc5a76be130c6b658cce28fdd67be3d` | `127.0.0.1:8101` | 200 | 2026-12-20T05:53:38.944Z | 1.170 |
| `d2e238ba` | `fbf9b2af2bb8b63bc0af5cbb665af8df` | `127.0.0.1:8101` | 200 | 2026-12-20T05:53:39.042Z | 1.272 |
| `9f631a82` | `ba3e38bd0f6df30425d7ba8b452dbe11` | `127.0.0.1:8101` | 200 | 2026-12-20T05:53:39.043Z | 1.257 |
| `efba7e46` | `a4037bd38f547ef7ff07d125fe6eeb00` | `127.0.0.1:8102` | 200 | 2026-12-20T05:53:40.284Z | 1.059 |
| `1997798e` | `60d241749585eb216b332d9abe6da32b` | `127.0.0.1:8102` | 200 | 2026-12-20T05:53:40.284Z | 1.049 |
| `77e8d8d4` | `2f339593a64d591c1b2af2554b034afd` | `127.0.0.1:8102` | 200 | 2026-12-20T05:53:40.264Z | 1.029 |
| `e570548c` | `f79da4af975e51c5099b87f294f7a1e9` | `127.0.0.1:8102` | 200 | 2026-12-20T05:53:40.264Z | 1.025 |
| `d23923aa` | `c58d62102f61b95042e35e6c45e12bc7` | `127.0.0.1:8103` | 200 | 2026-12-20T05:53:41.506Z | 1.048 |
| `6e3356a9` | `36ca335afb9822e297467bba49e475a0` | `127.0.0.1:8103` | 200 | 2026-12-20T05:53:41.507Z | 1.045 |
