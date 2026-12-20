#!/usr/bin/env python3
"""Run SiteGate setup through teardown in one Modal A10G:2 container.

Local dry run (no Modal SDK/GPU required):
    python app/ai/modal_pipeline.py --dry-run

GPU run:
    HIDDEN_EVAL_ZIP=/path/to/hidden_eval_p07_sitegate.zip modal run --detach app/ai/modal_pipeline.py

The local GPU scene driver starts that command, switches the web to AI_MODE=gpu,
and records the three browser GIFs while the single Modal function is running.
The hidden archive is only forwarded as a file to the Modal container; this
module never opens it on the laptop.
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Mapping
from urllib.error import URLError
from urllib.request import Request, urlopen

AI_ROOT = Path(__file__).resolve().parent
LOADGEN_ROOT = AI_ROOT / "loadgen"
PROJECT_ROOT = AI_ROOT.parents[1] if len(AI_ROOT.parents) > 1 else AI_ROOT
REPO_URL = "https://github.com/tumme/cwn-id15-track-a.git"
NONCE = "c3bv3nk7zkzm"
TAG = "hw-15a-c3bv3n"
EXAMINEE = "15a"
DEFAULT_HIDDEN_ZIP = "/Users/admin/Labs/05_Final_Homework/t0_kit/hidden_eval/hidden_eval_p07_sitegate.zip"
DEFAULT_RECORDER_PY = "/Users/admin/Documents/GitHub/05_Final_Homework_id15/team-workspace/inputs/shared/t0_kit/recorder.py"
NGINX_UPSTREAM_KEEPALIVE_TIMEOUT_SECONDS = 4
UVICORN_KEEPALIVE_TIMEOUT_SECONDS = 75


def recorder_path() -> Path:
    """Resolve the instructor's unmodified recorder from the caller's machine."""
    return Path(os.environ.get("RECORDER_PY", DEFAULT_RECORDER_PY)).expanduser()


def _is_local_dry_run() -> bool:
    return __name__ == "__main__" and "--dry-run" in sys.argv


def dry_run_plan() -> dict[str, Any]:
    """Return an inspectable plan without importing Modal or touching hidden data."""
    needed = [
        AI_ROOT / "train" / "train.py",
        AI_ROOT / "eval" / "evaluate.py",
        AI_ROOT / "serve" / "server.py",
        LOADGEN_ROOT / "loadgen.py",
        recorder_path(),
    ]
    missing = [str(path) for path in needed if not path.is_file()]
    return {
        "dry_run": True,
        "gpu": "A10G:2",
        "container_count": 1,
        "volumes": {"hw-data": "/data", "hw-results": "/vol/run15a"},
        "secrets": ["hw-api-key", "hw-gh-15a"],
        "recorder_first": True,
        "phases": ["setup", "train", "eval", "serve", "load", "failover", "teardown"],
        "serving_configs": {"c1": {"gpus": [0], "workers": 1, "max_batch": 1}, "c2": {"gpus": [0], "workers": 1, "max_batch": 32}, "c3": {"gpus": [0, 1], "workers_per_gpu": 4, "max_batch": 32}},
        "load_protocol": {"levels": [1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256], "warmup_s": 10, "measure_s": 60, "stop_after_consecutive_slo_failures": 2},
        "failover": {"users": "max(1, floor(c3.capacity * 0.5))", "stop_gpu": 1, "stop_at_s": 30, "duration_s": 90},
        "hidden_eval": "path forwarded to the Modal image; not opened by this local dry run",
        "local_scenes": ["gpu-e2e.gif", "gpu-load.gif", "gpu-failover.gif"],
        "local_file_preflight": {"ok": not missing, "missing": missing},
    }


if _is_local_dry_run():
    print(json.dumps(dry_run_plan(), indent=2))
    raise SystemExit(0)


try:
    import modal  # type: ignore[import-not-found]
except ImportError:
    modal = None  # type: ignore[assignment]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _run(command: list[str], *, env: Mapping[str, str] | None = None, cwd: Path | None = None, timeout: float | None = None) -> None:
    result = subprocess.run(command, env=dict(env) if env is not None else None, cwd=cwd, timeout=timeout, check=False)
    if result.returncode:
        safe_command = Path(command[0]).name if command else "command"
        raise RuntimeError(f"{safe_command} failed with exit code {result.returncode}")


def _write_json(path: Path, value: Mapping[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


class PipelineControl:
    """Tiny authenticated phase-control endpoint proxied by the Modal NGINX."""

    def __init__(self, root_volume: Path, state: dict[str, Any]):
        self.root_volume = root_volume
        self.state = state
        self.token = uuid.uuid4().hex + uuid.uuid4().hex
        self.acks: set[str] = set()
        self.lock = threading.Lock()
        (self.root_volume / ".sitegate-control-token").write_text(self.token, encoding="utf-8")
        self.publish()

        control = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, _format: str, *_args: Any) -> None:
                return

            def _respond(self, status: int, payload: Mapping[str, Any]) -> None:
                data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self) -> None:
                if self.path != "/_pipeline/status":
                    self._respond(404, {"error": "not_found"})
                    return
                with control.lock:
                    snapshot = dict(control.state)
                self._respond(200, snapshot)

            def do_POST(self) -> None:
                if self.path != "/_pipeline/ack" or self.headers.get("X-Control-Token") != control.token:
                    self._respond(403, {"error": "forbidden"})
                    return
                try:
                    size = min(int(self.headers.get("Content-Length", "0")), 4096)
                    payload = json.loads(self.rfile.read(size).decode("utf-8"))
                    event = str(payload.get("event", ""))
                except Exception:
                    self._respond(400, {"error": "bad_request"})
                    return
                if event not in {"serve_done", "client_done"}:
                    self._respond(400, {"error": "invalid_event"})
                    return
                with control.lock:
                    control.acks.add(event)
                self._respond(200, {"ok": True})

        self.server = ThreadingHTTPServer(("127.0.0.1", 18081), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, name="sitegate-pipeline-control", daemon=True)

    def start(self) -> None:
        self.thread.start()

    def publish(self, *, commit: bool = True) -> None:
        with self.lock:
            snapshot = dict(self.state)
        _write_json(self.root_volume / ".sitegate-status.json", snapshot)
        if commit:
            RESULTS_VOLUME.commit()

    def set_state(self, **changes: Any) -> None:
        with self.lock:
            self.state.update(changes)
            self.state["updated_utc"] = _utc_now()
        self.publish()

    def wait_ack(self, event: str, timeout_s: float) -> bool:
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            with self.lock:
                if event in self.acks:
                    return True
            time.sleep(0.25)
        return False

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def _phase(phase_file: Path, name: str, control: PipelineControl | None = None, **state: Any) -> None:
    temporary = phase_file.with_suffix(".tmp")
    temporary.write_text(name + "\n", encoding="utf-8")
    temporary.replace(phase_file)
    if control:
        changes = {"phase": name, "config": None, "phase_started_epoch": time.time(), "phase_started_utc": _utc_now()}
        changes.update(state)
        control.set_state(**changes)


def _clone_evidence_repo(repo_dir: Path) -> Path:
    token = os.environ.get("GH_EVIDENCE_TOKEN", "")
    if not token:
        raise RuntimeError("Modal secret hw-gh-15a must provide GH_EVIDENCE_TOKEN")
    if repo_dir.exists() and any(repo_dir.iterdir()):
        raise RuntimeError("evidence working directory is not empty")
    repo_dir.parent.mkdir(parents=True, exist_ok=True)
    askpass = Path(tempfile.gettempdir()) / f"sitegate-askpass-{uuid.uuid4().hex}.sh"
    askpass.write_text("#!/bin/sh\ncase \"$1\" in *Username*) printf '%s\\n' x-access-token ;; *) printf '%s' \"$GH_EVIDENCE_TOKEN\" ;; esac\n", encoding="utf-8")
    askpass.chmod(0o700)
    env = dict(os.environ)
    env.update({"GIT_ASKPASS": str(askpass), "GIT_TERMINAL_PROMPT": "0"})
    result = subprocess.run(["git", "clone", "--single-branch", "--branch", "evidence-live", REPO_URL, str(repo_dir)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    if result.returncode:
        try:
            askpass.unlink()
        except FileNotFoundError:
            pass
        raise RuntimeError("could not clone evidence-live branch")
    return askpass


def _smoke_check_detect(image_path: Path, api_key: str) -> None:
    """Fail before evaluation unless a real JPEG traverses NGINX and the API."""
    boundary = "----sitegate-preflight-" + uuid.uuid4().hex
    filename = image_path.name.replace('"', "_").replace("\r", "_").replace("\n", "_")
    payload = image_path.read_bytes()
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        "Content-Type: image/jpeg\r\n\r\n"
    ).encode("utf-8") + payload + f"\r\n--{boundary}--\r\n".encode("ascii")
    request = Request(
        "http://127.0.0.1:8080/v1/detect",
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urlopen(request, timeout=60) as response:
            status = int(response.status)
            response_body = response.read()
    except Exception as error:
        raise RuntimeError("NGINX pre-evaluation detect smoke request failed") from error
    if status != 200:
        raise RuntimeError(f"NGINX pre-evaluation detect smoke request returned HTTP {status}")
    try:
        result = json.loads(response_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError("NGINX pre-evaluation detect smoke response was not JSON") from error
    raw = result.get("raw") if isinstance(result, dict) else None
    answer = result.get("answer") if isinstance(result, dict) else None
    if (
        not isinstance(raw, dict)
        or not isinstance(raw.get("boxes"), list)
        or type(raw.get("conf_threshold")) not in {int, float}
        or type(raw.get("imgsz")) is not int
    ):
        raise RuntimeError("NGINX pre-evaluation detect response is missing the raw detection contract")
    if not isinstance(answer, dict) or set(answer) != {"P", "NH", "NM", "NV"}:
        raise RuntimeError("NGINX pre-evaluation detect response is missing the answer contract")
    if any(type(value) is not int or not 0 <= value <= 999 for value in answer.values()):
        raise RuntimeError("NGINX pre-evaluation detect response has an invalid answer value")
    timing = result.get("timing")
    if (
        not isinstance(result.get("server"), str)
        or not result["server"]
        or not isinstance(timing, dict)
        or type(timing.get("queue_ms")) not in {int, float}
        or type(timing.get("model_ms")) not in {int, float}
        or type(timing.get("batch_size")) is not int
    ):
        raise RuntimeError("NGINX pre-evaluation detect response is missing server timing fields")


def _assert_quality_statuses(predictions: Path, *, max_error_rate: float = 0.05) -> None:
    """Reject a quality pass whose HTTP status failures exceed the allowed rate."""
    total = 0
    failed = 0
    with predictions.open(encoding="utf-8") as stream:
        for line in stream:
            if not line.strip():
                continue
            total += 1
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                failed += 1
                continue
            if not isinstance(row, dict) or row.get("status") != 200:
                failed += 1
    if total == 0:
        raise RuntimeError("quality evaluation produced no prediction rows")
    if failed / total > max_error_rate:
        raise RuntimeError(f"quality evaluation had too many non-200 prediction statuses ({failed}/{total})")


def _render_nginx(mode: str, workers: list[int], *, output: Path, temp_conf: Path) -> None:
    api_key = os.environ.get("AI_API_KEY", "")
    if not api_key:
        raise RuntimeError("Modal secret hw-api-key must provide AI_API_KEY")
    upstream_lines = "\n".join(f"        server 127.0.0.1:{port} max_fails=1 fail_timeout=10s;" for port in workers)
    actual = f'''worker_processes auto;
pid /tmp/sitegate-nginx.pid;
error_log {output / "nginx_error.log"} info;
events {{ worker_connections 4096; }}
http {{
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    sendfile on;
    keepalive_timeout 65;
    server_tokens off;
    map $http_authorization $sitegate_authorized {{ default 0; "Bearer {api_key}" 1; }}
    map $upstream_addr $hw_proxied {{ "" 0; default 1; }}
    log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|{TAG}';
    access_log {output / "nginx_access.log"} hw if=$hw_proxied;
    upstream gpu_models {{ least_conn;\n{upstream_lines}\n        keepalive 64;
        keepalive_timeout {NGINX_UPSTREAM_KEEPALIVE_TIMEOUT_SECONDS}s; }}
    server {{
        listen 8080;
        client_max_body_size 6m;
        location = /lb/health {{ access_log off; default_type application/json; return 200 '{{"status":"ok"}}'; }}
        location ^~ /_pipeline/ {{ access_log off; proxy_pass http://127.0.0.1:18081; proxy_http_version 1.1; proxy_set_header Connection ""; proxy_connect_timeout 2s; proxy_read_timeout 10s; }}
        location = /v1/detect {{
            if ($sitegate_authorized = 0) {{ return 401; }}
            proxy_pass http://gpu_models/v1/detect;
            proxy_http_version 1.1; proxy_set_header Connection ""; proxy_set_header Host $host;
            proxy_set_header X-Request-Id $request_id; proxy_connect_timeout 2s;
            proxy_send_timeout 30s; proxy_read_timeout 60s;
            proxy_next_upstream error timeout non_idempotent; proxy_next_upstream_tries 8;
            add_header X-Request-Id $request_id always; add_header X-Upstream $upstream_addr always; add_header X-Upstream-Status $upstream_status always;
        }}
        location = /v1/health {{
            if ($sitegate_authorized = 0) {{ return 401; }}
            proxy_pass http://gpu_models/v1/health; proxy_http_version 1.1;
            proxy_set_header Connection ""; proxy_connect_timeout 2s; proxy_read_timeout 10s;
            add_header X-Request-Id $request_id always; add_header X-Upstream $upstream_addr always; add_header X-Upstream-Status $upstream_status always;
        }}
        location / {{ return 404; }}
    }}
}}
'''
    temp_conf.parent.mkdir(parents=True, exist_ok=True)
    temp_conf.write_text(actual, encoding="utf-8")
    # Keep reviewable config snapshots free of the API key.
    safe = actual.replace(f'"Bearer {api_key}"', '"Bearer YOUR_API_KEY"')
    (output / f"nginx_{mode}.conf" if mode in {"c1", "c2"} else output / "nginx.conf").write_text(safe, encoding="utf-8")


class GpuServices:
    def __init__(self, output: Path, train_config: Path):
        self.output = output
        self.train_config = train_config
        self.ai_root = Path("/root/sitegate/ai") if Path("/root/sitegate/ai").is_dir() else AI_ROOT
        self.workers: dict[int, list[subprocess.Popen[Any]]] = {0: [], 1: []}
        self.nginx: subprocess.Popen[Any] | None = None
        self.nginx_conf = Path("/tmp/sitegate-nginx.conf")
        self.nginx_log: Any = None

    def start_worker(self, gpu: int, port: int, max_batch: int) -> subprocess.Popen[Any]:
        env = dict(os.environ)
        env.update({"GPU_INDEX": str(gpu), "MODEL_PATH": str(self.train_config), "PORT": str(port), "SERVER_NAME": f"gpu{gpu}-{port}", "MAX_BATCH": str(max_batch), "MAX_WAIT_MS": "5", "HW_RESULTS": str(Path.home() / "hw" / "results")})
        env.pop("AI_API_KEY", None)
        env.pop("GH_EVIDENCE_TOKEN", None)
        log = (self.output / f"server_{port}.log").open("a", encoding="utf-8")
        proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", str(port), "--workers", "1", "--timeout-keep-alive", str(UVICORN_KEEPALIVE_TIMEOUT_SECONDS)], cwd=self.ai_root / "serve", env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        self.workers[gpu].append(proc)
        return proc

    def stop_gpu(self, gpu: int) -> None:
        for proc in self.workers[gpu]:
            if proc.poll() is None:
                try:
                    os.killpg(proc.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
        for proc in self.workers[gpu]:
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        self.workers[gpu].clear()

    def start(self, mode: str, model_name: str) -> None:
        self.stop()
        weights_dir = Path.home() / "hw" / "results" / "train" / "weights"
        self.train_config = weights_dir / ("baseline.pt" if model_name == "baseline" else "best.pt")
        if mode == "c1":
            workers = [8101]
            self.start_worker(0, 8101, 1)
        elif mode == "c2":
            workers = [8101]
            self.start_worker(0, 8101, 32)
        else:
            workers = list(range(8101, 8105)) + list(range(8201, 8205))
            for port in range(8101, 8105):
                self.start_worker(0, port, 32)
            for port in range(8201, 8205):
                self.start_worker(1, port, 32)
        for port in workers:
            self._wait_worker(port)
        self._start_nginx(mode, workers)

    def _wait_worker(self, port: int) -> None:
        deadline = time.monotonic() + 180
        while time.monotonic() < deadline:
            try:
                with urlopen(f"http://127.0.0.1:{port}/health", timeout=2):
                    return
            except (OSError, URLError):
                time.sleep(1)
        raise TimeoutError(f"worker on port {port} did not become healthy")

    def _start_nginx(self, mode: str, workers: list[int]) -> None:
        _render_nginx(mode, workers, output=self.output, temp_conf=self.nginx_conf)
        check = subprocess.run(["nginx", "-t", "-c", str(self.nginx_conf)], capture_output=True, text=True, check=False)
        if check.returncode:
            raise RuntimeError("NGINX config validation failed; credentials were omitted from the error output")
        self.nginx_log = (self.output / "nginx_stdout.log").open("a", encoding="utf-8")
        self.nginx = subprocess.Popen(["nginx", "-c", str(self.nginx_conf), "-g", "daemon off;"], stdout=self.nginx_log, stderr=subprocess.STDOUT, start_new_session=True)
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if self.nginx.poll() is not None:
                raise RuntimeError("NGINX exited during startup")
            try:
                with urlopen("http://127.0.0.1:8080/lb/health", timeout=2):
                    return
            except (OSError, URLError):
                time.sleep(0.5)
        raise TimeoutError("NGINX did not become healthy")

    def restart_gpu1(self) -> None:
        for port in range(8201, 8205):
            self.start_worker(1, port, 32)
        for port in range(8201, 8205):
            self._wait_worker(port)

    def stop(self) -> None:
        if self.nginx is not None and self.nginx.poll() is None:
            try:
                os.killpg(self.nginx.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            try:
                self.nginx.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.nginx.kill()
        self.nginx = None
        for gpu in (0, 1):
            self.stop_gpu(gpu)
        try:
            self.nginx_conf.unlink()
        except FileNotFoundError:
            pass


def _pipeline_body(run_id: str) -> None:
    if modal is None:
        raise RuntimeError("Modal SDK is not installed; use `modal run` in the Modal environment")
    import csv
    import math
    import shutil
    remote_ai_root = Path("/root/sitegate/ai")
    if not remote_ai_root.is_dir():
        raise RuntimeError("Modal image is missing the SiteGate AI source directory")
    if str(remote_ai_root) not in sys.path:
        sys.path.insert(0, str(remote_ai_root))
    from loadgen.loadgen import DEFAULT_LEVELS, RawWriter, _manifest_ids, _ordered_ids, run_config, run_level
    from loadgen.eval_archive import safe_extract_hidden

    work = Path.home() / "hw"
    result_root = Path("/vol/run15a")
    results = work / "results"
    work.mkdir(parents=True, exist_ok=True)
    if results.is_symlink() or results.exists():
        if results.is_symlink():
            results.unlink()
        elif results.is_dir() and not any(results.iterdir()):
            results.rmdir()
        else:
            raise RuntimeError("~/hw/results already exists; refusing to overwrite prior evidence")
    results.symlink_to(result_root, target_is_directory=True)
    if result_root.exists() and any(result_root.iterdir()):
        raise RuntimeError("hw-results/run15a already contains files; refusing to mix new evidence with an earlier run")
    result_root.mkdir(parents=True, exist_ok=True)
    serving = result_root / "serving"
    serving.mkdir(parents=True, exist_ok=True)
    raw_path = serving / "loadgen_raw.jsonl"
    if raw_path.exists():
        raise RuntimeError("loadgen_raw.jsonl already exists; refusing to mix different Modal runs")
    api_key = os.environ.get("AI_API_KEY", "")
    gh_token = os.environ.get("GH_EVIDENCE_TOKEN", "")
    if not api_key or not gh_token:
        raise RuntimeError("Modal secrets hw-api-key and hw-gh-15a must provide their documented environment variables")
    task_id = os.environ.get("MODAL_TASK_ID") or os.environ.get("MODAL_TASK") or f"modal-{uuid.uuid4().hex[:12]}"
    control: PipelineControl | None = None
    recorder: subprocess.Popen[Any] | None = None
    askpass: Path | None = None
    services: GpuServices | None = None
    recorder_log = (Path.home() / "recorder.log").open("a", encoding="utf-8")
    try:
        phase_file = work / "PHASE"
        _phase(phase_file, "setup")
        evidence = Path.home() / "evidence"
        askpass = _clone_evidence_repo(evidence)
        recorder_path = Path("/root/recorder.py")
        recorder_args = [sys.executable, str(recorder_path), "--nonce", NONCE, "--examinee", EXAMINEE, "--repo", str(evidence), "--watch", str(results), "--phase-file", str(phase_file), "--instance-id", task_id]
        recorder_env = dict(os.environ)
        recorder_env.pop("AI_API_KEY", None)
        recorder_env.update({"GIT_ASKPASS": str(askpass), "GIT_TERMINAL_PROMPT": "0"})
        recorder = subprocess.Popen(recorder_args, env=recorder_env, stdout=recorder_log, stderr=subprocess.STDOUT, start_new_session=True)
        heartbeat = evidence / "evidence" / "live" / "heartbeat.jsonl"
        heartbeat_deadline = time.monotonic() + 45
        while time.monotonic() < heartbeat_deadline and not heartbeat.is_file():
            if recorder.poll() is not None:
                raise RuntimeError("recorder exited before the first heartbeat")
            time.sleep(0.25)
        if not heartbeat.is_file():
            raise TimeoutError("recorder did not write its first heartbeat")
        control = PipelineControl(Path("/vol"), {"run_id": run_id, "phase": "setup", "config": None, "tunnel_url": "", "instance_id": task_id, "phase_started_epoch": time.time(), "updated_utc": _utc_now(), "pipeline": "running"})
        control.start()
        control.set_state(recorder="running")

        data_dir = Path("/root/data/sitegate")
        train = remote_ai_root / "train" / "train.py"
        train_env = dict(os.environ)
        train_env.pop("AI_API_KEY", None)
        train_env.pop("GH_EVIDENCE_TOKEN", None)
        train_env.update({"HW_DATA_DIR": str(data_dir), "HW_RESULTS": str(results), "HW_TAG": TAG, "HW_RUNS": "/root/runs"})
        _run([sys.executable, str(train), "setup", "--dataset", "/data/sitegate", "--data-dir", str(data_dir)], env=train_env)
        RESULTS_VOLUME.commit()

        _phase(phase_file, "train", control)
        _run([sys.executable, str(train), "train"], env=train_env)
        RESULTS_VOLUME.commit()
        # K5: the recorder beats every 60 s in train; wait for one more train beat so the last train-log rows fall inside the train window.
        time.sleep(65)

        _phase(phase_file, "eval", control)
        archive_path = Path("/root/sitegate/hidden_eval.zip")
        hidden_root = Path("/root/hw/hidden_eval")
        image_dir, manifest, order = safe_extract_hidden(archive_path, hidden_root)
        services = GpuServices(serving, Path.home() / "hw" / "results" / "train" / "weights" / "best.pt")
        services.start("c3", "baseline")
        validation_images = sorted((data_dir / "valid" / "images").rglob("*"))
        validation_images = [path for path in validation_images if path.is_file() and path.suffix.casefold() in {".jpg", ".jpeg", ".png"}]
        if not validation_images:
            raise RuntimeError("no validation image is available for the pre-evaluation API smoke check")
        _smoke_check_detect(validation_images[0], api_key)
        evaluate = remote_ai_root / "eval" / "evaluate.py"
        train_root = result_root / "train"
        eval_env = dict(train_env)
        eval_env.pop("AI_API_KEY", None)
        _run([sys.executable, str(evaluate), "val", "--data-root", str(data_dir), "--output", str(train_root / "val_predictions.jsonl")], env=eval_env)
        for model_name in ("baseline", "trained"):
            services.stop()
            services.start("c3", model_name)
            output = result_root / "quality" / ("baseline_predictions.jsonl" if model_name == "baseline" else "predictions.jsonl")
            quality_env = dict(train_env)
            quality_env.pop("GH_EVIDENCE_TOKEN", None)
            quality_env["AI_API_KEY"] = api_key
            _run([sys.executable, str(evaluate), "quality", "--input-dir", str(image_dir), "--manifest", str(manifest), *(["--order", str(order)] if order else []), "--model", model_name, "--base-url", "http://127.0.0.1:8080", "--output", str(output)], env=quality_env)
            _assert_quality_statuses(output)
            RESULTS_VOLUME.commit()
        services.stop()

        # Keep the public tunnel and GPU service alive while the local browser records C1.
        _phase(phase_file, "serve", control)
        services.start("c3", "trained")
        with modal.forward(8080) as tunnel:
            control.set_state(tunnel_url=tunnel.url, serving_config="c3")
            RESULTS_VOLUME.commit()
            control.wait_ack("serve_done", 1800)

            _phase(phase_file, "load", control)
            configs: dict[str, Any] = {}
            writer = RawWriter(raw_path)
            try:
                for config in ("c1", "c2", "c3"):
                    _phase(phase_file, "load", control, config=f"{config}_starting")
                    services.start(config, "trained")
                    control.set_state(config=config, config_started_epoch=time.time(), config_started_utc=_utc_now())
                    RESULTS_VOLUME.commit()
                    configs[config] = run_config(config, ids=_ordered_ids(order, _manifest_ids(manifest)), input_dir=image_dir, writer=writer, api_key=api_key, levels=DEFAULT_LEVELS)
                    RESULTS_VOLUME.commit()
                services.stop()

                _phase(phase_file, "failover", control, config="c3_starting")
                services.start("c3", "trained")
                control.set_state(config="c3", phase_started_epoch=time.time(), phase_started_utc=_utc_now())
                n_users = max(1, math.floor(configs["c3"]["capacity"] * 0.5))
                ids = _ordered_ids(order, _manifest_ids(manifest))
                stop_info: dict[str, Any] = {"stop_utc": None}

                def stop_gpu1() -> None:
                    stop_info["stop_utc"] = _utc_now()
                    services.stop_gpu(1)

                def restart_gpu1() -> None:
                    stop_info["restart_utc"] = _utc_now()
                    services.restart_gpu1()

                failover = run_level(config="failover", n=n_users, run=1, ids=ids, input_dir=image_dir, writer=writer, api_key=api_key, warmup_s=0, measure_s=90, total_s=90, stop_action=stop_gpu1, restart_action=restart_gpu1)
                _write_json(serving / "failover_timeline.json", {"tag": TAG, "t0_utc": failover["t0_utc"], "stop_utc": stop_info["stop_utc"], "restart_utc": stop_info["restart_utc"], "stopped_upstreams": [f"127.0.0.1:{port}" for port in range(8201, 8205)], "n_users": n_users})
                _write_json(serving / "summary.json", {"tag": TAG, "slo": {"p95_ms": 500.0, "error_rate_pct_lt": 1.0, "percentile": "nearest-rank xs[ceil(q*len)-1]", "warmup_s": 10.0, "measure_s": 60.0, "timeout_s": 60.0}, **configs, "failover": failover})
            finally:
                writer.close()

            _phase(phase_file, "teardown", control)
            RESULTS_VOLUME.commit()
            if recorder and recorder.poll() is None:
                recorder.send_signal(signal.SIGTERM)
                try:
                    recorder.wait(timeout=90)
                except subprocess.TimeoutExpired:
                    recorder.kill()
            control.set_state(phase="done", config=None, pipeline="complete", completed_utc=_utc_now())
            RESULTS_VOLUME.commit()
            control.wait_ack("client_done", 60)
            services.stop()
    except Exception as error:
        if services:
            services.stop()
        if control:
            control.set_state(phase="error", pipeline="failed", error_type=type(error).__name__, error_message=str(error)[:240])
            RESULTS_VOLUME.commit()
        raise
    finally:
        if recorder and recorder.poll() is None:
            recorder.send_signal(signal.SIGTERM)
            try:
                recorder.wait(timeout=90)
            except subprocess.TimeoutExpired:
                recorder.kill()
        recorder_log.close()
        if control:
            control.close()
        if askpass:
            try:
                askpass.unlink()
            except FileNotFoundError:
                pass


if modal is not None:
    app = modal.App("sitegate-p07-15a")
    data_volume = modal.Volume.from_name("hw-data")
    RESULTS_VOLUME = modal.Volume.from_name("hw-results")
    hidden_zip = os.environ.get("HIDDEN_EVAL_ZIP", DEFAULT_HIDDEN_ZIP)
    recorder_file = recorder_path()
    image = (
        modal.Image.from_registry("pytorch/pytorch:2.6.0-cuda12.4-cudnn9-runtime")
        .apt_install("nginx", "gettext-base", "git", "curl", "ffmpeg", "libgl1", "libglib2.0-0")
        .pip_install("modal>=1.0", "ultralytics==8.3.253", "fastapi>=0.115,<1", "uvicorn[standard]>=0.30,<1", "python-multipart>=0.0.9", "Pillow>=10,<13", "numpy>=1.26,<3", "PyYAML>=6,<7")
        .run_commands(
            "mkdir -p /opt/weights",
            "python -c \"import urllib.request; urllib.request.urlretrieve('https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11s.pt','/opt/weights/yolo11s.pt'); urllib.request.urlretrieve('https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt','/opt/weights/yolo11n.pt')\"",
        )
        .add_local_dir(str(AI_ROOT), remote_path="/root/sitegate/ai")
        .add_local_file(str(recorder_file), remote_path="/root/recorder.py")
        # The path is handed to Modal's file-forwarding API; local code never reads the archive.
        .add_local_file(hidden_zip, remote_path="/root/sitegate/hidden_eval.zip")
    )

    @app.function(
        image=image,
        gpu="A10G:2",
        cpu=16,
        memory=65536,
        timeout=5 * 60 * 60,
        volumes={"/data": data_volume, "/vol": RESULTS_VOLUME},
        secrets=[modal.Secret.from_name("hw-api-key"), modal.Secret.from_name("hw-gh-15a")],
        retries=0,
    )
    def run_pipeline(run_id: str) -> None:
        _pipeline_body(run_id)

    @app.local_entrypoint()
    def main() -> None:
        run_id = os.environ.get("SITEGATE_RUN_ID") or uuid.uuid4().hex
        run_pipeline.spawn(run_id)
        print("Started the single Modal A10G:2 pipeline call. Run the local gpu_scenes.py driver alongside it to capture the three GPU scenes.")


def main_cli() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="print the pipeline plan without Modal or GPU")
    args = parser.parse_args()
    if args.dry_run:
        print(json.dumps(dry_run_plan(), indent=2))
        return
    if modal is None:
        parser.error("Modal SDK is unavailable; dry run is still supported with --dry-run")
    parser.error("launch this file with `modal run --detach app/ai/modal_pipeline.py`")


if __name__ == "__main__":
    main_cli()
