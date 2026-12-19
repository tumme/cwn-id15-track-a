#!/usr/bin/env python3
"""Check docs/TEST-DATA.md, docs/REQUIREMENTS.md and docs/USER-STORIES.md (block B02) and build test fixtures.

    python3 docs/tools/verify_test_data.py                       # check the docs, exit 1 on any mismatch
    python3 docs/tools/verify_test_data.py --make-fixtures DIR   # also write every test image into DIR

Standard library only. The rule code here is a reference copy of R1-R4 / G7 / G6 / G9 / G10 from the problem
file; the web app has its own implementation, and this script only proves the documented expectations are right.
"""
from __future__ import annotations

import argparse
import math
import re
import struct
import sys
import zlib
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent
MOCK_RE = re.compile(r"^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?:_.*)?$")
MOCK_DEFAULT = (3, 0, 0, 0)
RANK = {"OK": 0, "WARN": 1, "ALERT": 2, "INVALID": 3}
FIVE_MB = 5 * 1024 * 1024


# ---------------------------------------------------------------- reference rules
def parse_mock(filename: str) -> tuple[int, int, int, int]:
    stem = Path(filename).name.rsplit(".", 1)[0]
    m = MOCK_RE.match(stem)
    if not m:
        return MOCK_DEFAULT
    vals = tuple(int(x) for x in m.groups())
    return vals if all(0 <= v <= 999 for v in vals) else MOCK_DEFAULT


def status(p: int, nh: int, nm: int, nv: int) -> str:
    found = ["OK"]
    if nh >= 1:                                   # R1
        found.append("ALERT")
    if nm == 1:                                   # R2
        found.append("WARN")
    elif nm >= 2:
        found.append("ALERT")
    if nv >= 1:                                   # R3 (integer compare)
        found.append("WARN" if nv * 100 <= 50 * p else "ALERT")
    if p == 0 or p >= 16:                         # R4
        found.append("INVALID")
    return max(found, key=RANK.__getitem__)      # G7


def retry_after(pn: int) -> int | None:            # G6: None = accepted
    return None if pn <= 200 else max(60, math.ceil((pn - 200) / 8) * 60)


def rate10(ok: int, d: int) -> int | None:          # G9 half-up to 0.1 %, integer only
    return None if d == 0 else (2000 * ok + d) // (2 * d)


def show_rate(r10: int | None) -> str:
    return "NA" if r10 is None else f"{r10 // 10}.{r10 % 10}"


def color(r10: int | None) -> str:                  # G10: red below 90.0
    return "red" if r10 is not None and r10 < 900 else "none"


# ---------------------------------------------------------------- doc checks
class Checker:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.count = 0

    def eq(self, what: str, got, want) -> None:
        self.count += 1
        if got != want:
            self.errors.append(f"{what}: got {got!r}, want {want!r}")


def cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def strip_ticks(s: str) -> str:
    return s.replace("`", "").replace("**", "").strip()


def check_test_data(ck: Checker) -> list[str]:
    text = (DOCS / "TEST-DATA.md").read_text(encoding="utf-8")
    rule_files: list[str] = []
    ids: set[str] = set()
    for line in text.splitlines():
        if not line.startswith("| **TC-"):
            continue
        c = cells(line)
        tc = strip_ticks(c[0])
        ids.add(tc)
        if len(c) == 9 and c[3].startswith("`"):                    # section 2 rows
            fname = strip_ticks(c[3])
            got_vals = parse_mock(fname)
            doc_vals = tuple(int(x) for x in c[4:8])
            ck.eq(f"{tc} mock values of {fname}", got_vals, doc_vals)
            ck.eq(f"{tc} status of {fname}", status(*got_vals), strip_ticks(c[8]))
            rule_files.append(fname)
    must = [f"TC-R1-{i}" for i in range(1, 4)] + [f"TC-R2-{i}" for i in range(1, 5)] + \
           [f"TC-R3-{i}" for i in range(1, 4)] + [f"TC-R4-{i}" for i in range(1, 7)] + ["TC-PRI-1", "TC-MOCK-1"]
    for tc in must:
        ck.eq(f"minimum test case {tc} present", tc in ids, True)

    # G9/G10 table: | OK | D | real | rate10 | `show` | `color` |
    for m in re.finditer(r"^\| (\d+) \| (\d+) \| [^|]+ \| (\d+|—) \| `([^`]+)` \| `(red|none)` \|$", text, re.M):
        ok, d = int(m.group(1)), int(m.group(2))
        r = rate10(ok, d)
        ck.eq(f"G9 rate10 {ok}/{d}", str(r) if r is not None else "—", m.group(3))
        ck.eq(f"G9 display {ok}/{d}", show_rate(r), m.group(4))
        ck.eq(f"G10 color {ok}/{d}", color(r), m.group(5))
    # G8 table: | `text` | n |
    for m in re.finditer(r'^\| `"?(.+?)"?` \| (\d+) \|$', text, re.M):
        ck.eq(f"G8 length of {m.group(1)!r}", len(m.group(1).strip()), int(m.group(2)))
    # G6 table: | P+n | รับ / 429 · `Retry-After: x` |
    for m in re.finditer(r"^\| (\d{3}) \| (?:รับ|429 · `Retry-After: (\d+)`) \|$", text, re.M):
        want = int(m.group(2)) if m.group(2) else None
        ck.eq(f"G6 Retry-After at P+n={m.group(1)}", retry_after(int(m.group(1))), want)
    # report rows quoted in TC-G9/G10 rows: "62 OK · 7 WARN" -> "89.9" and color
    for m in re.finditer(r"\| (\d+) OK · (\d+) WARN[^|]*\| `([\d.]+)` · `(red|none)`", text):
        ok, warn = int(m.group(1)), int(m.group(2))
        r = rate10(ok, ok + warn)
        ck.eq(f"report case {ok} OK {warn} WARN", (show_rate(r), color(r)), (m.group(3), m.group(4)))
    return rule_files


def check_requirements(ck: Checker) -> None:
    text = (DOCS / "REQUIREMENTS.md").read_text(encoding="utf-8")
    pairs = re.findall(r"`(p\d+_nh\d+_nm\d+_nv\d+[^`]*)`(?: \([^)]*\))? → `(OK|WARN|ALERT|INVALID)`", text)
    ck.eq("REQUIREMENTS has boundary file examples", len(pairs) >= 24, True)
    for fname, want in pairs:
        ck.eq(f"REQUIREMENTS {fname}", status(*parse_mock(fname)), want)
    for code in [f"G{i}" for i in range(1, 13)] + [f"R{i}" for i in range(1, 5)]:
        ck.eq(f"BR row {code}", bool(re.search(rf"^\| \*\*{code}\*\* \|", text, re.M)), True)
    nfr = set(re.findall(r"^\| \*\*(NFR-\d+)\*\* \|", text, re.M))
    ck.eq("NFR count >= 6", len(nfr) >= 6, True)
    for needle in ("≤ 500 ms", "< 1%", "≥ 0.800", "≥ 0.050", "150 ภาพ", "[40, 90) = 0"):
        ck.eq(f"NFR states {needle}", needle in text, True)
    # boundary numbers that must match the problem file / central rules
    for needle in ("5,242,879 → รับ · 5,242,880 → รับ · 5,242,881 → ปฏิเสธ", "29 → รับ · 30 → รับ · 31 → ปฏิเสธ",
                   "4 → รับ · 5 → รับ · 6 → ปฏิเสธ", "P + n = 199 → รับ · 200 → รับ · 201 → 429 `Retry-After: 60`",
                   "89.9 (62 OK / 69) → `red` · 90.0 (9 OK / 10) → `none` · 90.1 (64 OK / 71) → `none`"):
        ck.eq(f"BR boundary text {needle[:30]}…", needle in text, True)

    # traceability: every Must story has at least one FR
    stories = (DOCS / "USER-STORIES.md").read_text(encoding="utf-8")
    heads = re.findall(r"^### (US-\d+) ·", stories, re.M)
    prios = re.findall(r"^- \*\*ลำดับความสำคัญ:\*\* (Must|Should|Could)$", stories, re.M)
    quotes = re.findall(r"^- \*\*อ้างบทพูด:\*\* .*\(L\d+", stories, re.M)
    ck.eq("USER-STORIES >= 15 stories", len(heads) >= 15, True)
    ck.eq("every story has a priority", len(prios), len(heads))
    ck.eq("every story quotes the interview", len(quotes), len(heads))
    trace = {}
    for m in re.finditer(r"^\| (US-\d+) [^|]*\| (Must|Should|Could) \| ([^|]*) \|", text, re.M):
        trace[m.group(1)] = (m.group(2), m.group(3))
    for us, prio in zip(heads, prios):
        ck.eq(f"{us} in traceability table", us in trace, True)
        if us in trace:
            ck.eq(f"{us} priority matches", trace[us][0], prio)
            if prio == "Must":
                ck.eq(f"{us} (Must) has FR", "FR-" in trace[us][1], True)


# ---------------------------------------------------------------- fixture builders
def jpeg_gray(width: int = 640, height: int = 640, pad_to: int | None = None) -> bytes:
    """Baseline JPEG, one gray (128) channel. Every 8x8 block is DC diff 0 + EOB, coded as '0' '0'."""
    def seg(marker: int, payload: bytes) -> bytes:
        return struct.pack(">HH", marker, len(payload) + 2) + payload

    app0 = seg(0xFFE0, b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00")
    dqt = seg(0xFFDB, b"\x00" + b"\x01" * 64)
    sof = seg(0xFFC0, struct.pack(">BHHB", 8, height, width, 1) + b"\x01\x11\x00")
    one_code = bytes([1] + [0] * 15) + b"\x00"         # one symbol (0x00) with code length 1
    dht = seg(0xFFC4, b"\x00" + one_code + b"\x10" + one_code)
    sos = seg(0xFFDA, b"\x01\x01\x00\x00\x3f\x00")
    blocks = math.ceil(width / 8) * math.ceil(height / 8)
    nbits = blocks * 2
    data = b"\x00" * (nbits // 8) + (bytes([(1 << (8 - nbits % 8)) - 1]) if nbits % 8 else b"")
    head, tail = b"\xff\xd8" + app0, dqt + sof + dht + sos + data + b"\xff\xd9"
    if pad_to is None:
        return head + tail
    need = pad_to - len(head) - len(tail)
    if need < 0 or 0 < need < 4:
        raise ValueError(f"cannot pad JPEG to {pad_to} bytes")
    coms = []
    while need:
        take = min(need, 65535 + 2)                    # one COM segment = 4..65537 bytes
        if 0 < need - take < 4:
            take = need - 4
        coms.append(seg(0xFFFE, b" " * (take - 4)))
        need -= take
    out = head + b"".join(coms) + tail
    assert len(out) == pad_to
    return out


def png_gray(width: int = 640, height: int = 640) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    raw = (b"\x00" + b"\x80" * width) * height
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


GIF_1X1 = (b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00"
           b",\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;")


def make_fixtures(root: Path, rule_files: list[str]) -> int:
    jpg = jpeg_gray()
    png = png_gray()
    written = 0

    def put(rel: str, data: bytes) -> None:
        nonlocal written
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        written += 1

    for f in rule_files:
        put(f"r-rules/{f}", png if f.endswith(".png") else jpg)
    base = "p3_nh0_nm0_nv0"
    for case, n in (("g1b", 2), ("g1c", 29), ("g1d", 30), ("g1e", 31), ("g1a", 1)):
        for i in range(1, n + 1):
            put(f"g1/{case}/{base}_{case}{i:02d}.jpg", jpg)
    put(f"g2/minus1/{base}_5mb_minus1.jpg", jpeg_gray(pad_to=FIVE_MB - 1))
    put(f"g2/exact/{base}_5mb_exact.jpg", jpeg_gray(pad_to=FIVE_MB))
    put(f"g2/plus1/{base}_ok.jpg", jpg)
    put(f"g2/plus1/{base}_5mb_plus1.jpg", jpeg_gray(pad_to=FIVE_MB + 1))
    put(f"g2/png/{base}_png.png", png)
    put(f"g2/fake/{base}_ok2.jpg", jpg)
    put(f"g2/fake/{base}_fake.jpg", b"not an image\n")
    put(f"g2/gif/{base}_ok3.jpg", jpg)
    put(f"g2/gif/{base}_anim.gif", GIF_1X1)
    for case, n in (("g3a", 4), ("g3b", 5), ("g3c", 6)):
        for i in range(1, n + 1):
            put(f"g3/{case}/{base}_{case}{i:02d}.jpg", jpg)
    for i in range(1, 11):
        put(f"g4/normal/{base}_n{i:02d}.jpg", jpg)
        put(f"g4/urgent{1 if i <= 5 else 2}/{base}_u{i:02d}.jpg", jpg)
    put(f"g5/{base}_ok.jpg", jpg)
    put("g5/p5_nh1_nm0_nv0_fail2.jpg", jpg)
    put(f"g5/{base}_poison.jpg", jpg)
    for i in range(1, 218):
        put(f"g6/{base}_q{i:03d}.jpg", jpg)
    for i in range(1, 6):
        put(f"g6/urgent/{base}_qu{i:02d}.jpg", jpg)
    put("g8/p5_nh0_nm1_nv0_g8.jpg", jpg)
    for i in range(1, 189):
        put(f"report/ok/{base}_rp{i:03d}.jpg", jpg)
    for i in range(1, 22):
        put(f"report/warn/p5_nh0_nm1_nv0_rw{i:03d}.jpg", jpg)
    for i in range(1, 31):
        put(f"lb/{base}_lb{i:02d}.jpg", jpg)
    for i in range(1, 21):
        put(f"fo/{base}_fo{i:02d}.jpg", jpg)
    return written


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--make-fixtures", metavar="DIR", type=Path)
    args = ap.parse_args()
    ck = Checker()
    rule_files = check_test_data(ck)
    check_requirements(ck)
    # self-test of the reference rules against the boundary table printed in the problem file
    problem_table = {"p5_nh0_nm0_nv0": "OK", "p5_nh1_nm0_nv0": "ALERT", "p5_nh2_nm0_nv0": "ALERT",
                     "p5_nh0_nm1_nv0": "WARN", "p5_nh0_nm2_nv0": "ALERT", "p5_nh0_nm3_nv0": "ALERT",
                     "p4_nh0_nm0_nv1": "WARN", "p4_nh0_nm0_nv2": "WARN", "p4_nh0_nm0_nv3": "ALERT",
                     "p0_nh0_nm0_nv0": "INVALID", "p1_nh0_nm0_nv0": "OK", "p2_nh0_nm0_nv0": "OK",
                     "p15_nh0_nm0_nv0": "OK", "p16_nh0_nm0_nv0": "INVALID", "p17_nh0_nm0_nv0": "INVALID",
                     "p16_nh1_nm0_nv0": "INVALID", "p5_nh0_nm1_nv3": "ALERT", "gate": "OK"}
    for name, want in problem_table.items():
        ck.eq(f"reference rule {name}", status(*parse_mock(name + ".jpg")), want)
    print(f"checked {ck.count} expectations from TEST-DATA.md / REQUIREMENTS.md / USER-STORIES.md")
    if args.make_fixtures:
        n = make_fixtures(args.make_fixtures, rule_files)
        print(f"wrote {n} fixture files under {args.make_fixtures}")
    if ck.errors:
        print(f"FAIL: {len(ck.errors)} mismatch(es)")
        for e in ck.errors:
            print("  -", e)
        return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
