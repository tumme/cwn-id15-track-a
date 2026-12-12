# Exploratory Test Charters — RoadCount (P01 · Track A)

## Charter 1 · Auth & RBAC (G12)
Verify 4 roles (staff1/U1, staff2/U2, reviewer1, admin1), wrong password rejected, cross-unit isolation.

## Charter 2 · Boundary Rules (R1–R4 & G7)
Verify exact 3-point boundaries and strict precedence INVALID > ALERT > WARN > OK.

## Charter 3 · Queue, Priority & Retry (G1–G6)
Verify 30-item batch cap, 5-item urgent cap, 4:1 priority, 3x retry, 200 cap + 429 Retry-After.

## Charter 4 · Override, Report CSV & Failover (G8–G11, V15–V16)
Verify 10-char override reason, red OK-rate threshold, CSV parity, NGINX least_conn & failover.
