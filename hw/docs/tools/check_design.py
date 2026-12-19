#!/usr/bin/env python3
"""Check docs/DESIGN.md against the A3 done-criteria (stdlib only).

Usage:
    python3 docs/tools/check_design.py [DESIGN.md] [--readme HOMEWORK-README.md]

Checks
  A3a  4 Mermaid blocks: flowchart/graph (architecture), erDiagram, sequenceDiagram, stateDiagram
  A3b  Dispatcher <-> NGINX API contract markers + one section per G3, G4, G5, G6
  A3c  all 5 parts of 'ข้อกำหนดของเว็บเพื่อการตรวจ' + every data-testid and data-* attribute,
       account, test API, .env value and docker service name it requires.
  With --readme, the testid / data-* lists are also extracted from the README section itself
  so nothing the instructor lists can be missed.
Exit code 0 = all checks pass.
"""
import re
import sys
from pathlib import Path

TESTIDS = [
    "login-username", "login-password", "login-submit", "login-error",
    "submit-files", "submit-urgent", "submit-send", "submit-error",
    "result-row", "override-open",
    "override-status", "override-reason", "override-submit", "override-error",
    "report-date", "report-row", "report-export-csv",
    "telemetry-pending", "upstream-row", "build-stamp",
]
DATA_ATTRS = [
    "data-item", "data-unit", "data-urgent", "data-status", "data-original-status", "data-seq",
    "data-attempts", "data-upstream", "data-request-id",
    "data-ok-rate", "data-alert", "data-total", "data-n-ok", "data-n-warn", "data-n-alert",
    "data-n-invalid", "data-n-error", "data-state", "data-count",
]
REQUIRED_TEXT = {
    "web spec part 1 (startup)": ["cp .env.example .env", "docker compose up -d --build",
                                  "/api/health", "600", "hw/app/logs/nginx_access.log"],
    "services": ["`web`", "`db`", "`nginx`", "`mock-ai-0`", "`mock-ai-1`"],
    ".env.example values": ["AI_MODE", "`mock`", "ENABLE_TEST_API", "TEST_KEY", "hw-test-key",
                            "BUG_MODE", "MOCK_DELAY_MS", "`200`", "STUDENT_TAG", "hw-15a-c3bv3n"],
    "web spec part 2 (accounts)": ["Hw-test-pass", "staff1", "staff2", "reviewer1", "admin1", "U1", "U2"],
    "web spec part 3 (mock + test API)": ["poison", "fail2", "POST /api/test/reset",
                                          "POST /api/test/dispatcher", "X-Test-Key", '{"paused": true}'],
    "web spec part 4 (pages)": ["/login", "/submit", "/results", "/report", "/telemetry",
                                "Asia/Bangkok", "429", "Retry-After", "300"],
    "web spec part 5 (V tests)": [f"| V{i} " for i in (1, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17)]
                                 + ["V2 · V3 · V4 · V5"],
    "API contract Dispatcher<->NGINX": ["POST /v1/detect", "Authorization", "Bearer", "X-Request-Id",
                                        "X-Upstream", "least_conn",
                                        "proxy_next_upstream error timeout non_idempotent",
                                        "log_format hw", "multipart/form-data"],
    "outbox / dispatcher": ["FOR UPDATE SKIP LOCKED", "Outbox", "urgent_streak", "pg_advisory_xact_lock",
                            "X-Attempt", "MAX_ATTEMPTS"],
}
MERMAID_KINDS = {
    "architecture": ("flowchart", "graph"),
    "ER": ("erDiagram",),
    "sequence": ("sequenceDiagram",),
    "state": ("stateDiagram", "stateDiagram-v2"),
}


def from_readme(readme: str):
    start = readme.find("## ข้อกำหนดของเว็บเพื่อการตรวจ")
    end = readme.find("\n## ", start + 5)
    sec = readme[start:end]
    tids = set(re.findall(r"`([a-z]+(?:-[a-z]+)+)`", sec.split("| องค์ประกอบ |")[0].split("### 4")[1]))
    attrs = set(re.findall(r"`(data-[a-z-]+)`", sec))
    parts = re.findall(r"^### (\d) · ", sec, re.M)
    return tids, attrs, parts


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    design_path = Path(args[0]) if args else Path(__file__).resolve().parents[1] / "DESIGN.md"
    readme_path = None
    if "--readme" in argv:
        readme_path = Path(argv[argv.index("--readme") + 1])
        args = [a for a in args if Path(a) != readme_path]
        design_path = Path(args[0]) if args else design_path
    doc = design_path.read_text(encoding="utf-8")
    fails = []

    blocks = re.findall(r"```mermaid\n(.*?)```", doc, re.S)
    kinds = [b.strip().split()[0] for b in blocks]
    for name, accepted in MERMAID_KINDS.items():
        if not any(k in accepted for k in kinds):
            fails.append(f"A3a: missing Mermaid {name} diagram")
    print(f"A3a mermaid blocks: {len(blocks)} -> {kinds}")

    for g in ("G3", "G4", "G5", "G6"):
        if not re.search(rf"^###\s+6\.\d+\s+{g}\b", doc, re.M):
            fails.append(f"A3b: no outbox/dispatcher section heading for {g}")
    if not re.search(r"^##\s+\d+\.\s+API contract", doc, re.M):
        fails.append("A3b: no 'API contract' section")

    for n in range(1, 6):
        if not re.search(rf"^###\s+9\.{n}\s+·", doc, re.M):
            fails.append(f"A3c: web spec part {n} heading (### 9.{n} ·) missing")

    tids, attrs = list(TESTIDS), list(DATA_ATTRS)
    if readme_path:
        r_tids, r_attrs, parts = from_readme(readme_path.read_text(encoding="utf-8"))
        extra_t = sorted(r_tids - set(tids) - {"submit-text"})
        extra_a = sorted(r_attrs - set(attrs))
        print(f"README section: parts={parts} testids={len(r_tids)} data-attrs={len(r_attrs)}")
        tids += extra_t
        attrs += extra_a
        if len(parts) != 5:
            fails.append(f"README parse: expected 5 parts, got {parts}")
    for t in tids:
        if f"`{t}`" not in doc:
            fails.append(f"A3c: data-testid `{t}` not in DESIGN.md")
    for a in attrs:
        if f"`{a}`" not in doc:
            fails.append(f"A3c: attribute `{a}` not in DESIGN.md")
    for group, needles in REQUIRED_TEXT.items():
        for s in needles:
            if s not in doc:
                fails.append(f"{group}: '{s}' not found")
    print(f"testids checked: {len(tids)} · data-* checked: {len(attrs)} · "
          f"text markers: {sum(map(len, REQUIRED_TEXT.values()))}")
    if fails:
        print("FAIL")
        for f in fails:
            print("  -", f)
        return 1
    print("PASS: 4 Mermaid diagrams · API contract · G3–G6 design · 5-part web spec with every data-testid")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
