#!/usr/bin/env python3
"""Summarise a recorded run for TEST-REPORT.md / BUG-HUNT.md (standard library only).

  python3 tools/summarize.py acceptance   -> test/evidence/acceptance/summary.md
  python3 tools/summarize.py bughunt      -> test/evidence/bughunt/summary.md (+ diff against acceptance)

Reads test/evidence/<run>/tc/TC-*.json written by lib/tc.ts and the TC ids in test/TEST-PLAN.md,
so a Test Case in the plan without a result is reported as missing.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEST = os.path.normpath(os.path.join(HERE, '..', '..'))
HW = os.path.dirname(TEST)
run = sys.argv[1] if len(sys.argv) > 1 else 'acceptance'
rdir = os.path.join(TEST, 'evidence', run)


def load(name):
    d = os.path.join(TEST, 'evidence', name, 'tc')
    out = {}
    if os.path.isdir(d):
        for f in os.listdir(d):
            if f.endswith('.json'):
                with open(os.path.join(d, f), encoding='utf-8') as fh:
                    rec = json.load(fh)
                out[rec['id']] = rec
    return out


def plan_ids():
    ids = []
    with open(os.path.join(TEST, 'TEST-PLAN.md'), encoding='utf-8') as fh:
        for line in fh:
            m = re.match(r'^\| (TC-[A-Z0-9-]+) \|', line)
            if m and m.group(1) not in ids:
                ids.append(m.group(1))
    return ids


def plan_priority():
    pri = {}
    with open(os.path.join(TEST, 'TEST-PLAN.md'), encoding='utf-8') as fh:
        for line in fh:
            m = re.match(r'^\| (TC-[A-Z0-9-]+) \| (P[0-2])', line)
            if m:
                pri.setdefault(m.group(1), m.group(2))
    return pri


def first_failed_check(rec):
    for c in rec.get('checks', []):
        if not c['ok']:
            return f"{c['label']}: got `{json.dumps(c['actual'], ensure_ascii=False)}` want `{json.dumps(c['expected'], ensure_ascii=False)}`"
    err = (rec.get('error') or '').split('\n')[0]
    return err[:200]


recs = load(run)
ids = plan_ids()
cls_path = os.path.join(TEST, 'evidence', 'classification.json')
CLASS = json.load(open(cls_path, encoding='utf-8')) if run == 'acceptance' and os.path.exists(cls_path) else {}
lines = []
passed = sum(1 for r in recs.values() if r['status'] == 'passed')
failed = sum(1 for r in recs.values() if r['status'] == 'failed')
blocked = sum(1 for r in recs.values() if r['status'] == 'blocked')
missing = [i for i in ids if i not in recs]
extra = [i for i in recs if i not in ids]
lines.append(f'# Run summary · {run}\n')
lines.append(f'TEST-PLAN TCs: {len(ids)} · recorded: {len(recs)} · passed: {passed} · failed: {failed} · blocked: {blocked} · missing: {len(missing)}' + (f' ({", ".join(missing)})' if missing else ''))
if extra:
    lines.append(f'\nRecorded but not in TEST-PLAN: {", ".join(extra)}')
PRI = plan_priority()


def table(prefix):
    """Per-TC table; prefix = path from the markdown file to hw/ (GIF paths in tc JSON are relative to hw/)."""
    out = ['| TC | Pri | Title | Result | Checks | Run s | GIF (KB · frames · GIF s · real s · speed-up) | Class | First failed check |',
           '|---|---|---|---|---:|---:|---|---|---|']
    for i in ids + extra:
        r = recs.get(i)
        if not r:
            out.append(f'| {i} | {PRI.get(i, "")} | — | **not run** | | | | | |')
            continue
        g = r.get('gif') or {}
        if 'file' in g:
            gif = f"[{os.path.basename(g['file'])}]({prefix}{g['file']}) · {g['bytes'] // 1024} · {g['frames']} · {g['gif_seconds']} · {g['real_seconds']} · x{g['speedup']}"
        else:
            gif = g.get('error', '—')
        ok = sum(1 for c in r['checks'] if c['ok'])
        res = {'passed': 'PASS', 'blocked': 'BLOCKED'}.get(r['status'], '**FAIL**')
        fail = '' if r['status'] == 'passed' else (r.get('blocked_reason') or first_failed_check(r)).replace('|', '\\|')
        klass = '' if r['status'] == 'passed' else ('gpu-run' if r['status'] == 'blocked' else CLASS.get(i, ['unclassified'])[0])
        out.append(f"| {i} | {PRI.get(i, '')} | {r['title'].replace('|', '/')} | {res} | {ok}/{len(r['checks'])} | {r['duration_s']} | {gif} | {klass} | {fail} |")
    return out


lines.append('')
lines += table('../../../')

if run == 'bughunt':
    base = load('acceptance')
    lines.append('\n## Difference against the acceptance run (BUG_MODE=0)\n')
    lines.append('| TC | acceptance | BUG_MODE=1 | First failed check in BUG_MODE=1 |')
    lines.append('|---|---|---|---|')
    for i in ids:
        a, b = base.get(i), recs.get(i)
        if not a or not b or a['status'] == b['status']:
            continue
        lines.append(f"| {i} | {a['status']} | {b['status']} | {first_failed_check(b).replace('|', '/')} |")

os.makedirs(rdir, exist_ok=True)
with open(os.path.join(rdir, 'summary.md'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(lines) + '\n')
# Same table with links relative to test/ (pasted into test/TEST-REPORT.md).
with open(os.path.join(rdir, 'report-table.md'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(table('../')) + '\n')
print('\n'.join(lines))
