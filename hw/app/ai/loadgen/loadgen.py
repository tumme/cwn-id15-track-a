#!/usr/bin/env python3
"""Track A closed-loop serving load generator and failover recorder.

Run inside the GPU container. The default protocol is fixed to the homework
specification: NGINX on 127.0.0.1:8080, 10 s warm-up, 60 s measurement, and
the published user levels. Hidden evaluation inputs are only opened here, in
the GPU container.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Iterable, Mapping, Sequence

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))
from common import ordered_ids

TAG = os.environ.get("HW_TAG", "hw-15a-c3bv3n")
BASE_URL = "http://127.0.0.1:8080"
API_PATH = "/v1/detect"
API_KEY = os.environ.get("AI_API_KEY", "")
DEFAULT_LEVELS = (1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256)
TIMEOUT_S = 60.0
WARMUP_S = 10.0
MEASURE_S = 60.0


def utc_from_epoch(value: float) -> str:
    return datetime.fromtimestamp(value, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def nearest_rank(values: Sequence[float], quantile: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    return ordered[max(0, math.ceil(quantile * len(ordered)) - 1)]


def _manifest_ids(manifest: Path) -> list[str]:
    with manifest.open(newline="", encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    ids = [str(row.get("id", "")).strip() for row in rows]
    if not ids or any(not item_id for item_id in ids) or len(ids) != len(set(ids)):
        raise ValueError("manifest.csv must contain unique non-empty id values")
    return ids


def _ordered_ids(order: Path | None, ids: Sequence[str]) -> list[str]:
    return ordered_ids(ids, order)


def _find_image(input_dir: Path, item_id: str) -> Path:
    for suffix in (".jpg", ".jpeg", ".png", ".JPG", ".JPEG", ".PNG"):
        candidate = input_dir / f"{item_id}{suffix}"
        if candidate.is_file():
            return candidate
    matches = [path for path in input_dir.rglob("*") if path.is_file() and path.stem == item_id and path.suffix.casefold() in {".jpg", ".jpeg", ".png"}]
    if len(matches) == 1:
        return matches[0]
    raise FileNotFoundError(f"input image missing for manifest item {item_id}")


@dataclass
class LevelResult:
    config: str
    n: int
    run: int
    level_start: str
    level_start_epoch: float
    requests: int = 0
    errors: int = 0
    latencies_ms: list[float] = field(default_factory=list)
    rows: int = 0
    lock: threading.Lock = field(default_factory=threading.Lock)


class RawWriter:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.stream = path.open("a", encoding="utf-8", buffering=1)
        self.lock = threading.Lock()

    def write(self, row: Mapping[str, Any]) -> None:
        with self.lock:
            self.stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")

    def close(self) -> None:
        self.stream.close()


def _post_one(
    *,
    user: int,
    image: Path,
    item_id: str,
    config: str,
    n: int,
    run: int,
    level_start: str,
    start_epoch: float,
    start_mono: float,
    warmup_s: float,
    measure_s: float,
    failover_s: float,
    writer: RawWriter,
    api_key: str,
    timeout_s: float,
) -> tuple[bool, float | None, float]:
    t_start_epoch: float | None = None
    t_start_mono: float | None = None
    request_id: str | None = None
    upstream: str | None = None
    status = 0
    error: str | None = None
    t_first: str | None = None
    t_end: str | None = None
    latency_ms: float | None = None
    try:
        payload = image.read_bytes()
        boundary = "----sitegate-" + uuid.uuid4().hex
        filename = image.name.replace('"', "_").replace("\r", "_").replace("\n", "_")
        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            "Content-Type: application/octet-stream\r\n\r\n"
        ).encode("utf-8") + payload + f"\r\n--{boundary}--\r\n".encode("ascii")
        request = urllib.request.Request(
            BASE_URL + API_PATH,
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "X-Item-Id": item_id,
                "X-Attempt": "1",
            },
        )
        t_start_epoch = time.time()
        t_start_mono = time.monotonic()
        with urllib.request.urlopen(request, timeout=timeout_s) as response:
            status = int(response.status)
            request_id = response.headers.get("X-Request-Id")
            upstream = response.headers.get("X-Upstream")
            first = response.read(1)
            if first:
                t_first = utc_from_epoch(time.time())
            rest = response.read()
            t_end_epoch = time.time()
            t_end = utc_from_epoch(t_end_epoch)
            latency_ms = max(0.0, (time.monotonic() - t_start_mono) * 1000.0)
            if status != 200:
                error = f"HTTP {status}"
            else:
                # Consume and validate JSON to count malformed 200s as errors.
                response_json = json.loads((first + rest).decode("utf-8"))
                answer = response_json.get("answer") if isinstance(response_json, dict) else None
                if not isinstance(answer, dict) or set(answer) != {"P", "NH", "NM", "NV"} or any(type(value) is not int or not 0 <= value <= 999 for value in answer.values()):
                    error = "invalid answer schema"
    except urllib.error.HTTPError as exc:
        status = int(exc.code)
        request_id = exc.headers.get("X-Request-Id") if exc.headers else None
        upstream = exc.headers.get("X-Upstream") if exc.headers else None
        error = f"HTTP {status}"
        t_end = utc_from_epoch(time.time())
        try:
            exc.close()
        except Exception:
            pass
    except TimeoutError:
        error = "timeout"
        t_end = utc_from_epoch(time.time())
    except urllib.error.URLError as exc:
        error = "connection_error" if isinstance(exc.reason, OSError) else f"request_error:{type(exc.reason).__name__}"
        t_end = utc_from_epoch(time.time())
    except Exception as exc:
        error = f"{type(exc).__name__}"
        t_end = utc_from_epoch(time.time())

    if t_start_epoch is None or t_start_mono is None:
        # File-read/form errors are rare, but still become visible failed attempts.
        t_start_epoch = time.time()
        t_start_mono = time.monotonic()
    row = {
        "tag": TAG,
        "request_id": request_id,
        "x_upstream": upstream,
        "status": status,
        "error": error,
        "config": config,
        "n": n,
        "run": run,
        "user": user,
        "item_id": item_id,
        "level_start": level_start,
        "t_start": utc_from_epoch(t_start_epoch),
        "t_first": t_first,
        "t_end": t_end,
    }
    writer.write(row)
    measured_start = start_mono + warmup_s
    measured_end = start_mono + warmup_s + measure_s
    measured = (config == "failover" and start_mono <= t_start_mono < start_mono + failover_s) or (config != "failover" and measured_start <= t_start_mono < measured_end)
    return error is None and status == 200, latency_ms, (t_start_mono - start_mono if measured else -1.0)


def run_level(
    *,
    config: str,
    n: int,
    run: int,
    ids: Sequence[str],
    input_dir: Path,
    writer: RawWriter,
    api_key: str,
    warmup_s: float = WARMUP_S,
    measure_s: float = MEASURE_S,
    total_s: float | None = None,
    stop_action: Callable[[], None] | None = None,
    restart_action: Callable[[], None] | None = None,
    phase_callback: Callable[[float], None] | None = None,
) -> dict[str, Any]:
    if n < 1 or not ids:
        raise ValueError("load level requires users and at least one input image")
    duration = total_s if total_s is not None else warmup_s + measure_s
    start_epoch = time.time()
    start_mono = time.monotonic()
    level = LevelResult(config=config, n=n, run=run, level_start=utc_from_epoch(start_epoch), level_start_epoch=start_epoch)
    cursor_lock = threading.Lock()
    cursors = [0] * n
    stop_at = start_mono + duration
    stop_event = threading.Event()
    failover_errors = [0, 0, 0]
    failover_total = [0, 0, 0]
    failover_lock = threading.Lock()

    def next_item(user: int) -> str:
        with cursor_lock:
            selected = ids[cursors[user] % len(ids)]
            cursors[user] += 1
            return selected

    stop_thread: threading.Thread | None = None
    restart_thread: threading.Thread | None = None
    callback_errors: list[BaseException] = []
    callback_error_lock = threading.Lock()
    if config == "failover":
        if stop_action is None:
            raise ValueError("failover requires a callback that stops GPU 1")

        def do_stop() -> None:
            remaining = start_mono + 30.0 - time.monotonic()
            if remaining > 0:
                stop_event.wait(remaining)
            if not stop_event.is_set():
                try:
                    stop_action()
                except BaseException as error:
                    with callback_error_lock:
                        callback_errors.append(error)

        stop_thread = threading.Thread(target=do_stop, name="sitegate-stop-gpu1", daemon=True)
        stop_thread.start()
        if restart_action is not None:
            def do_restart() -> None:
                remaining = start_mono + 90.0 - time.monotonic()
                if remaining > 0:
                    time.sleep(remaining)
                try:
                    restart_action()
                except BaseException as error:
                    with callback_error_lock:
                        callback_errors.append(error)

            restart_thread = threading.Thread(target=do_restart, name="sitegate-restart-gpu1", daemon=True)
            restart_thread.start()

    def one_user(user: int) -> None:
        while not stop_event.is_set():
            now = time.monotonic()
            if now >= stop_at:
                break
            if phase_callback:
                phase_callback(now - start_mono)
            item_id = next_item(user)
            image = _find_image(input_dir, item_id)
            ok, latency, offset = _post_one(
                user=user,
                image=image,
                item_id=item_id,
                config=config,
                n=n,
                run=run,
                level_start=level.level_start,
                start_epoch=start_epoch,
                start_mono=start_mono,
                warmup_s=warmup_s,
                measure_s=measure_s,
                failover_s=duration,
                writer=writer,
                api_key=api_key,
                timeout_s=TIMEOUT_S,
            )
            if offset >= 0:
                with level.lock:
                    level.requests += 1
                    level.errors += int(not ok)
                    if ok and latency is not None:
                        level.latencies_ms.append(latency)
                if config == "failover":
                    period = 0 if offset < 30 else 1 if offset < 40 else 2
                    with failover_lock:
                        failover_total[period] += 1
                        failover_errors[period] += int(not ok)

    try:
        with ThreadPoolExecutor(max_workers=n, thread_name_prefix="sitegate-load") as pool:
            futures = [pool.submit(one_user, user) for user in range(n)]
            while time.monotonic() < stop_at:
                elapsed = time.monotonic() - start_mono
                if config == "failover" and elapsed >= 90.0:
                    break
                time.sleep(min(0.05, max(0.0, stop_at - time.monotonic())))
            stop_event.set()
            for future in futures:
                future.result()
    finally:
        stop_event.set()
        if stop_thread is not None:
            stop_thread.join(timeout=3)
        if restart_thread is not None:
            restart_thread.join(timeout=120)
            if restart_thread.is_alive():
                raise TimeoutError("GPU 1 restart callback did not finish")
        if callback_errors:
            raise RuntimeError("failover GPU stop/restart callback failed") from callback_errors[0]

    error_rate = (100.0 * level.errors / level.requests) if level.requests else 100.0
    if config == "failover":
        return {
            "tag": TAG,
            "t0_utc": level.level_start,
            "n_users": n,
            "errors_0_30": failover_errors[0],
            "errors_30_40": failover_errors[1],
            "errors_40_90": failover_errors[2],
            "requests_0_30": failover_total[0],
            "requests_30_40": failover_total[1],
            "requests_40_90": failover_total[2],
            "error_rate_pct": round(error_rate, 4),
            "pass": failover_errors[2] == 0,
        }

    p95 = nearest_rank(level.latencies_ms, 0.95)
    passed = p95 is not None and p95 <= 500.0 and error_rate < 1.0
    return {
        "n": n,
        "run": run,
        "level_start": level.level_start,
        "requests": level.requests,
        "errors": level.errors,
        "error_rate_pct": round(error_rate, 4),
        "throughput_rps": round((level.requests - level.errors) / measure_s, 4),
        "p95_ms": round(p95, 3) if p95 is not None else None,
        "pass": bool(passed),
    }


def run_config(
    config: str,
    *,
    ids: Sequence[str],
    input_dir: Path,
    writer: RawWriter,
    api_key: str,
    levels: Iterable[int] = DEFAULT_LEVELS,
) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    consecutive_failures = 0
    capacity = 0
    for n in levels:
        row = run_level(config=config, n=n, run=1, ids=ids, input_dir=input_dir, writer=writer, api_key=api_key)
        results.append(row)
        if row["pass"]:
            capacity = n
            consecutive_failures = 0
        else:
            consecutive_failures += 1
            if consecutive_failures >= 2:
                break
    return {"capacity": capacity, "levels": results}


def _write_summary(path: Path, configs: Mapping[str, Any], failover: Mapping[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"tag": TAG, "slo": {"p95_ms": 500.0, "error_rate_pct_lt": 1.0, "percentile": "nearest-rank xs[ceil(q*len)-1]", "warmup_s": 10.0, "measure_s": 60.0, "timeout_s": 60.0}, **configs, "failover": dict(failover)}, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", choices=("c1", "c2", "c3"), required=True)
    parser.add_argument("--input-dir", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--order", type=Path)
    parser.add_argument("--raw", type=Path, default=Path.home() / "hw/results/serving/loadgen_raw.jsonl")
    parser.add_argument("--api-key-env", default="AI_API_KEY")
    args = parser.parse_args()
    api_key = os.environ.get(args.api_key_env)
    if not api_key:
        parser.error(f"environment variable {args.api_key_env} is required")
    ids = _ordered_ids(args.order, _manifest_ids(args.manifest))
    writer = RawWriter(args.raw)
    try:
        result = run_config(args.config, ids=ids, input_dir=args.input_dir, writer=writer, api_key=api_key)
    finally:
        writer.close()
    print(json.dumps({args.config: {"capacity": result["capacity"], "levels": len(result["levels"])}}, separators=(",", ":")))


if __name__ == "__main__":
    main()
