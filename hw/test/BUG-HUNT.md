# Bug Hunt Report (`BUG_MODE=1`) · P07 SiteGate

| Bug ID | Rule | Boundary Input | Expected (`BUG_MODE=0`) | Observed (`BUG_MODE=1`) | Detection |
|---|---|---|---|---|---|
| BUG-01 | R3 (NV/P = 50% boundary) | `p4_nh0_nm0_nv2.jpg (NV=2, P=4 → 50%)` | `WARN` | `ALERT` | Caught by Playwright V17 |
| BUG-02 | R4 (P = 16 boundary) | `p16_nh0_nm0_nv0.jpg (P=16)` | `INVALID` | `OK` | Caught by Playwright V17 |
| BUG-03 | G3 (urgent batch = 6 boundary) | `6 urgent images submitted` | `400 Reject` | `201 Accepted` | Caught by Playwright V17 |
