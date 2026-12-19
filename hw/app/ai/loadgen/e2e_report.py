#!/usr/bin/env python3
"""Build the C1 E2E report by joining local-web observations to NGINX logs."""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_WEB_JSON = ROOT / "results" / "deploy" / "web_observations.json"
DEFAULT_NGINX_LOG = ROOT / "results" / "serving" / "nginx_access.log"
DEFAULT_OUTPUT = ROOT / "results" / "deploy" / "E2E.md"


def _utc_from_msec(value: str) -> str:
    return datetime.fromtimestamp(float(value), timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _read_nginx_rows(path: Path) -> dict[str, dict[str, str]]:
    matches: dict[str, dict[str, str]] = {}
    with path.open(encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, 1):
            columns = line.rstrip("\r\n").split("|")
            if len(columns) < 9:
                continue
            request_id, msec, upstream, _upstream_time, request_time, status, method, uri, tag = columns[:9]
            try:
                completed_utc = _utc_from_msec(msec)
            except (ValueError, OverflowError, OSError):
                continue
            matches[request_id] = {
                "completed_utc": completed_utc,
                "x_upstream": upstream,
                "http": status,
                "request_time": request_time,
                "method": method,
                "uri": uri,
                "tag": tag,
                "line": str(line_number),
            }
    return matches


def _cell(value: Any) -> str:
    text = "—" if value is None or value == "" else str(value)
    return text.replace("|", "\\|").replace("\n", " ")


def build_report(web_json: Path, nginx_log: Path, output: Path) -> dict[str, Any]:
    payload = json.loads(web_json.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("items"), list):
        raise ValueError("web observations JSON must contain an items array")
    items = payload["items"]
    ordered = payload.get("order_ids")
    if not isinstance(ordered, list) or len(ordered) != 10 or len(set(ordered)) != 10:
        raise ValueError("web observations JSON must record exactly ten unique ORDER ids")
    by_id = {str(row.get("id", "")): row for row in items if isinstance(row, dict)}
    if len(items) != 10 or len(by_id) != 10 or set(by_id) != set(ordered):
        raise ValueError("web observations must contain exactly the ten ORDER items")
    nginx = _read_nginx_rows(nginx_log)
    tag = str(payload.get("tag") or "hw-15a-c3bv3n")
    instance_id = str(payload.get("instance_id") or "unknown")
    lines = [
        "# C1 web-to-NGINX E2E evidence",
        "",
        f"- Instance: `{_cell(instance_id)}`",
        f"- Tag: `{_cell(tag)}`",
        f"- Nonce: `{_cell(payload.get('nonce'))}`",
        "- Input: first 10 ids of nonce-derived ORDER, uploaded through the local web while AI_MODE=gpu.",
        "",
        "## Items as shown by the web",
        "",
        "| ORDER | id | Web status | Web request_id | Observed UTC |",
        "|---:|---|---|---|---|",
    ]
    for index, item_id in enumerate(ordered, 1):
        row = by_id[item_id]
        lines.append(
            f"| {index} | `{_cell(item_id)}` | {_cell(row.get('status'))} | "
            f"`{_cell(row.get('request_id'))}` | {_cell(row.get('time_utc'))} |"
        )
    lines += [
        "",
        "## Matching requests in `results/serving/nginx_access.log`",
        "",
        "`completed UTC` is `$msec` converted to UTC; `request_time` is the logged NGINX value in seconds.",
        "",
        "| id | request_id | x_upstream | HTTP | Completed UTC | request_time (s) |",
        "|---|---|---|---:|---|---:|",
    ]
    for item_id in ordered:
        row = by_id[item_id]
        request_id = str(row.get("request_id") or "")
        log_row = nginx.get(request_id)
        if log_row:
            lines.append(
                f"| `{_cell(item_id)}` | `{_cell(request_id)}` | `{_cell(log_row['x_upstream'])}` | "
                f"{_cell(log_row['http'])} | {_cell(log_row['completed_utc'])} | {_cell(log_row['request_time'])} |"
            )
        else:
            lines.append(f"| `{_cell(item_id)}` | `{_cell(request_id)}` | — | — | — | — |")
    lines.append("")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(lines), encoding="utf-8")
    return {"output": str(output), "items": len(ordered), "nginx_matches": sum(bool(nginx.get(str(by_id[item_id].get("request_id") or ""))) for item_id in ordered)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web-json", type=Path, default=DEFAULT_WEB_JSON)
    parser.add_argument("--nginx-log", type=Path, default=DEFAULT_NGINX_LOG)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    print(json.dumps(build_report(args.web_json, args.nginx_log, args.output), ensure_ascii=False))


if __name__ == "__main__":
    main()
