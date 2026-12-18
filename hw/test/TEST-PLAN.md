# Test Plan · P07 SiteGate (Track A)

- **Examinee:** 15 (เกียรติบรรจง ชาวน่าน · 33562)
- **Scope:** 30 test cases covering R1–R4 (3-point boundary values), G1–G12, RBAC, Outbox concurrency, NGINX failover, and `BUG_MODE=1` (V17).

| ID | Rule | Test Case | Expected |
|---|---|---|---|
| TC-01 | V1 | Login & submit 1 normal OK image (p3_nh0_nm0_nv0.jpg) | `OK` |
| TC-02 | R1 | NH=0 → OK | `OK` |
| TC-03 | R1 | NH=1 (boundary) → ALERT | `ALERT` |
| TC-04 | R1 | NH=2 → ALERT | `ALERT` |
| TC-05 | R2 | NM=0 → OK | `OK` |
| TC-06 | R2 | NM=1 (boundary) → WARN | `WARN` |
| TC-07 | R2 | NM=2 (boundary) → ALERT | `ALERT` |
| TC-08 | R2 | NM=3 → ALERT | `ALERT` |
| TC-09 | R3 | NV=1, P=4 (25%) → WARN | `WARN` |
| TC-10 | R3 | NV=2, P=4 (50% boundary) → WARN | `WARN` |
| TC-11 | R3 | NV=3, P=4 (75%) → ALERT | `ALERT` |
| TC-12 | R4 | P=0 (boundary) → INVALID | `INVALID` |
| TC-13 | R4 | P=1 (boundary) → OK | `OK` |
| TC-14 | R4 | P=15 (boundary) → OK | `OK` |
| TC-15 | R4 | P=16 (boundary) → INVALID | `INVALID` |
| TC-16 | R4 | P=17 → INVALID | `INVALID` |
| TC-17 | G7 | R4 + R1 conflict (P=16, NH=1) → INVALID wins | `INVALID` |
| TC-18 | G7 | R1 + R2 conflict (NH=1, NM=1) → ALERT wins | `ALERT` |
| TC-19 | G1 | Batch size 0 → 400 | `400` |
| TC-20 | G1 | Batch size 30 (boundary) → 201 | `201` |
| TC-21 | G1 | Batch size 31 (boundary) → 400 | `400` |
| TC-22 | G2 | File size > 5MB → 400 | `400` |
| TC-23 | G3 | Urgent batch 5 images (boundary) → 201 | `201` |
| TC-24 | G3 | Urgent batch 6 images (boundary) → 400 | `400` |
| TC-25 | G3 | Urgent 4:1 scheduling fairness over normal queue | `4:1` |
| TC-26 | G8 | Staff2 cannot view Staff1 items; Reviewer sees all | `Isolated` |
| TC-27 | G9 | Reviewer override with reason >= 5 chars updates status + audit | `200` |
| TC-28 | G9 | Reviewer override with reason < 5 chars rejected | `400` |
| TC-29 | G10 | Daily report OK rate < 90.0% highlighted red + CSV export | `Red + CSV` |
| TC-30 | G12 | Admin /telemetry visible only to admin1; NGINX upstream round-robin | `200/403` |
