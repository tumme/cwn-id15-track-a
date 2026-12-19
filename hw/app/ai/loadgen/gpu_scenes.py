#!/usr/bin/env python3
"""Local companion for the Modal run: switch the web to GPU mode and capture scenes.

The C1 scene reads the archive locally into a temporary directory and uploads
the first ten nonce-ORDER images through the web. Telemetry scenes use local
synthetic fixtures. The Modal pipeline receives the archive path separately;
the local browser sends only selected image files through the web.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[3]
COMPOSE = ROOT / "app" / "docker-compose.yml"
MODAL_PIPELINE = ROOT / "app" / "ai" / "modal_pipeline.py"
AI_ROOT = ROOT / "app" / "ai"
DEFAULT_OUTPUT = ROOT / "evidence" / "gif"
E2E_WEB_JSON = ROOT / "results" / "deploy" / "web_observations.json"
NONCE = "c3bv3nk7zkzm"
TAG = "hw-15a-c3bv3n"


def _compose_env() -> dict[str, str]:
    env = dict(os.environ)
    env_file = ROOT / "app" / ".env"
    if env_file.is_file():
        for raw in env_file.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            value = value.strip().strip("'\"")
            if key.strip() not in env:
                env[key.strip()] = value
    return env


def _request_json(url: str, *, method: str = "GET", body: Mapping[str, Any] | None = None, token: str | None = None, timeout: float = 5.0) -> dict[str, Any]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    if token:
        headers["X-Control-Token"] = token
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        result = json.loads(response.read().decode("utf-8"))
    if not isinstance(result, dict):
        raise ValueError("pipeline control response is not a JSON object")
    return result


@contextmanager
def _hidden_e2e_items(zip_path: Path):
    """Yield the first ten nonce-ORDER images from a temporary archive extract."""
    if not zip_path.is_file():
        raise FileNotFoundError("provide the instructor archive with --hidden-eval-zip or HIDDEN_EVAL_ZIP")
    if str(AI_ROOT) not in sys.path:
        sys.path.insert(0, str(AI_ROOT))
    from common import ordered_ids
    from loadgen.eval_archive import safe_extract_hidden
    from loadgen.loadgen import _find_image, _manifest_ids

    with tempfile.TemporaryDirectory(prefix="sitegate-e2e-hidden-") as temporary:
        image_dir, manifest, order_file = safe_extract_hidden(zip_path, Path(temporary) / "unpacked")
        ids = ordered_ids(_manifest_ids(manifest), order_file)
        if len(ids) < 10:
            raise ValueError("hidden-eval set must contain at least ten ORDER items")
        selected = ids[:10]
        paths = [_find_image(image_dir, item_id) for item_id in selected]
        for item_id, path in zip(selected, paths):
            if _image_id(path.name) != item_id:
                raise ValueError("hidden-eval image filename does not match its manifest id")
        yield selected, paths


def _image_id(filename: str) -> str:
    suffix = Path(filename).suffix.casefold()
    if suffix not in {".jpg", ".jpeg", ".png"}:
        raise ValueError("hidden-eval item must be a JPG or PNG")
    return filename[:-len(suffix)]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _download_modal_control(output: Path, timeout: float) -> tuple[str, str]:
    """Start the detached job and retrieve only tiny control metadata files."""
    if shutil.which("modal") is None:
        raise RuntimeError("Modal CLI is required for --launch-modal")
    archive = os.environ.get("HIDDEN_EVAL_ZIP")
    if not archive:
        raise RuntimeError("set HIDDEN_EVAL_ZIP to the instructor-provided archive path; this driver will pass the path to Modal and will not open it")
    env = dict(os.environ)
    env["HIDDEN_EVAL_ZIP"] = archive
    run_id = uuid.uuid4().hex
    env["SITEGATE_RUN_ID"] = run_id
    launched = subprocess.run(["modal", "run", "--detach", str(MODAL_PIPELINE)], cwd=ROOT, env=env, capture_output=True, text=True, check=False)
    if launched.returncode:
        raise RuntimeError(f"modal run failed (exit {launched.returncode}); inspect Modal CLI output locally")
    output.mkdir(parents=True, exist_ok=True)
    status_file = output / ".sitegate-status.json"
    token_file = output / ".sitegate-control-token"
    deadline = time.monotonic() + timeout
    connected = False
    try:
        while time.monotonic() < deadline:
            status_result = subprocess.run(["modal", "volume", "get", "hw-results", ".sitegate-status.json", str(status_file), "--force"], cwd=ROOT, capture_output=True, text=True, check=False)
            token_result = subprocess.run(["modal", "volume", "get", "hw-results", ".sitegate-control-token", str(token_file), "--force"], cwd=ROOT, capture_output=True, text=True, check=False)
            if status_result.returncode == 0 and token_result.returncode == 0 and status_file.is_file() and token_file.is_file():
                try:
                    state = json.loads(status_file.read_text(encoding="utf-8"))
                    url = str(state.get("tunnel_url", "")).rstrip("/")
                    token = token_file.read_text(encoding="utf-8").strip()
                    if state.get("run_id") == run_id and url and token:
                        connected = True
                        return url, token
                except (OSError, json.JSONDecodeError):
                    pass
            time.sleep(3)
        raise TimeoutError("Modal did not publish its control URL before the wait deadline")
    finally:
        if not connected:
            status_file.unlink(missing_ok=True)
            token_file.unlink(missing_ok=True)


def _make_fixtures(directory: Path) -> list[Path]:
    try:
        from PIL import Image, ImageDraw
    except ImportError as error:
        raise RuntimeError("Pillow is required for local scene fixtures") from error
    directory.mkdir(parents=True, exist_ok=True)
    paths: list[Path] = []
    for index in range(10):
        image = Image.new("RGB", (640, 480), (223 + index, 231 - index, 235))
        draw = ImageDraw.Draw(image)
        draw.rectangle((0, 365, 639, 479), fill=(184, 169, 142))
        draw.rectangle((70 + index * 9, 175, 260 + index * 4, 365), fill=(240, 165, 54), outline=(35, 45, 55), width=5)
        draw.ellipse((105 + index * 9, 205, 225 + index * 4, 325), fill=(246, 201, 164), outline=(35, 45, 55), width=4)
        draw.arc((110 + index * 9, 180, 220 + index * 4, 260), 180, 360, fill=(250, 215, 35), width=18)
        draw.text((20, 20), f"LOCAL DEMO {index + 1:02d}", fill=(25, 35, 45))
        path = directory / f"gpu-demo-{index + 1:02d}.jpg"
        image.save(path, format="JPEG", quality=82)
        paths.append(path)
    return paths


def _install_web_gpu_mode(*, api_url: str, api_key: str, account_password: str, instance_id: str, compose_env: dict[str, str]) -> str:
    compose_env.update({
        "AI_MODE": "gpu", "AI_BASE_URL": api_url.rstrip("/"), "AI_API_KEY": api_key,
        "ACCOUNT_PASSWORD": account_password, "INSTANCE_ID": instance_id,
        "WEB_PORT_COMPAT": compose_env.get("WEB_PORT_COMPAT", "3430"),
        "WEB_PORT": compose_env.get("WEB_PORT", "3431"),
    })
    commit = compose_env.get("GIT_COMMIT") or compose_env.get("GITHUB_SHA")
    if not commit and shutil.which("git"):
        result = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, env=compose_env, capture_output=True, text=True, check=False)
        if result.returncode == 0:
            commit = result.stdout.strip()
    if commit:
        compose_env["GIT_COMMIT"] = commit
    stopped = subprocess.run(["docker", "compose", "-f", str(COMPOSE), "stop", "web"], cwd=ROOT, env=compose_env, capture_output=True, text=True, check=False)
    if stopped.returncode:
        raise RuntimeError("docker compose could not stop the existing web service")
    container_name = f"sitegate-gpu-web-{os.getpid()}"
    command = [
        "docker", "compose", "-f", str(COMPOSE), "run", "-d", "--no-deps", "--service-ports",
        "--name", container_name,
        "-e", "ACCOUNT_PASSWORD",
        "-e", "INSTANCE_ID",
        "-e", "GIT_COMMIT",
        "web",
    ]
    result = subprocess.run(command, cwd=ROOT, env=compose_env, capture_output=True, text=True, check=False)
    if result.returncode:
        raise RuntimeError("docker compose could not start the GPU-mode web; credentials were omitted from output")
    return container_name


def _wait_http(url: str, timeout: float = 600) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3):
                return
        except Exception:
            time.sleep(2)
    raise TimeoutError(f"web did not become healthy at {url}")


def _login(page: Any, base_url: str, username: str, password: str) -> None:
    page.goto(base_url.rstrip("/") + "/login", wait_until="domcontentloaded")
    page.get_by_test_id("login-username").fill(username)
    page.get_by_test_id("login-password").fill(password)
    page.get_by_test_id("login-submit").click()
    page.wait_for_url(lambda current: not current.endswith("/login"), timeout=30_000)


def _save_gif(
    frames: list[Any], target: Path, *, duration_ms: int = 100,
    min_frames: int = 1, max_frames: int | None = None, max_bytes: int | None = None,
) -> None:
    from PIL import Image

    if not frames:
        raise RuntimeError("no browser frames were captured")
    if len(frames) < min_frames:
        raise RuntimeError(f"GIF needs at least {min_frames} captured frames")
    if max_frames is not None and len(frames) > max_frames:
        indices = [round(index * (len(frames) - 1) / (max_frames - 1)) for index in range(max_frames)]
        frames = [frames[index] for index in indices]
    target.parent.mkdir(parents=True, exist_ok=True)
    for width, colors in ((960, 96), (800, 64), (640, 48)):
        resized = []
        for frame in frames:
            image = frame.convert("RGB")
            if image.width > width:
                height = round(image.height * width / image.width)
                image = image.resize((width, height), Image.Resampling.LANCZOS)
            resized.append(image.convert("P", palette=Image.Palette.ADAPTIVE, colors=colors))
        resized[0].save(target, save_all=True, append_images=resized[1:], duration=duration_ms, loop=0, optimize=True)
        if max_bytes is None or target.stat().st_size <= max_bytes:
            break
    if max_bytes is not None and target.stat().st_size > max_bytes:
        raise RuntimeError(f"GIF exceeds the {max_bytes}-byte size limit")
    if min_frames > 1:
        with Image.open(target) as gif:
            actual_duration_ms = 0
            for index in range(gif.n_frames):
                gif.seek(index)
                actual_duration_ms += int(gif.info.get("duration", 0))
            if gif.n_frames < min_frames or actual_duration_ms < 10_000:
                raise RuntimeError("E2E GIF needs at least ten distinct frames and ten seconds of playback")


def _warn_evidence_error(label: str, error: Exception, target: Path | None = None) -> None:
    retained = f"; retained partial file at {target}" if target is not None and target.is_file() else ""
    print(
        f"WARNING: {label} evidence capture failed ({type(error).__name__}); continuing to the next scene{retained}",
        file=sys.stderr,
    )


def _capture_evidence(label: str, capture: Callable[[], Any], target: Path | None = None) -> bool:
    """Keep scene-capture problems from blocking later Modal phases and acks."""
    try:
        capture()
        return True
    except Exception as error:
        _warn_evidence_error(label, error, target)
        return False


def _screenshot(page: Any, *, full_page: bool = True, scroll_to_stamp: bool = True) -> Any:
    from PIL import Image
    from io import BytesIO

    if scroll_to_stamp:
        stamp = page.locator('[data-testid="build-stamp"]')
        if stamp.count():
            stamp.scroll_into_view_if_needed(timeout=5000)
    return Image.open(BytesIO(page.screenshot(full_page=full_page))).copy()


def _submit_batch(page: Any, base_url: str, files: list[Path]) -> None:
    page.goto(base_url.rstrip("/") + "/submit", wait_until="domcontentloaded")
    page.get_by_test_id("submit-files").set_input_files([str(path) for path in files])
    page.get_by_test_id("submit-send").click()
    page.get_by_text("รับชุดภาพ", exact=False).wait_for(timeout=30_000)


def _displayed_target_rows(page: Any, expected_ids: list[str]) -> dict[str, dict[str, str | None]]:
    expected = set(expected_ids)
    found: dict[str, dict[str, str | None]] = {}
    rows = page.get_by_test_id("result-row")
    for index in range(rows.count()):
        row = rows.nth(index)
        filename = row.get_attribute("data-item") or ""
        try:
            item_id = _image_id(filename)
        except ValueError:
            continue
        if item_id not in expected or item_id in found:
            continue
        found[item_id] = {
            "id": item_id,
            "status": row.get_attribute("data-status"),
            "request_id": row.get_attribute("data-request-id"),
        }
    return found


def _capture_e2e(
    browser: Any, base_url: str, images: list[Path], order_ids: list[str], password: str,
    target: Path, web_json: Path, instance_id: str,
) -> None:
    context = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
    page = context.new_page()
    frames = []
    page.goto(base_url.rstrip("/") + "/login", wait_until="domcontentloaded")
    frames.append(_screenshot(page))
    _login(page, base_url, "staff1", password)
    frames.append(_screenshot(page))
    page.goto(base_url.rstrip("/") + "/submit", wait_until="domcontentloaded")
    page.get_by_test_id("submit-files").set_input_files([str(path) for path in images])
    frames.append(_screenshot(page))
    page.get_by_test_id("submit-send").click()
    page.get_by_text("รับชุดภาพ", exact=False).wait_for(timeout=30_000)
    frames.append(_screenshot(page))
    page.goto(base_url.rstrip("/") + "/results", wait_until="domcontentloaded")
    deadline = time.monotonic() + 120
    next_frame = time.monotonic()
    observations: list[dict[str, Any]] = []
    last_observed: dict[str, tuple[str | None, str | None]] = {}
    latest: dict[str, dict[str, str | None]] = {}
    last_signature: tuple[tuple[str, str | None], ...] | None = None
    while time.monotonic() < deadline:
        latest = _displayed_target_rows(page, order_ids)
        observed_utc = _utc_now()
        for item_id in order_ids:
            row = latest.get(item_id)
            if not row:
                continue
            row["time_utc"] = observed_utc
            pair = (row.get("status"), row.get("request_id"))
            if last_observed.get(item_id) != pair:
                observations.append(dict(row))
                last_observed[item_id] = pair
        signature = tuple((item_id, (latest.get(item_id) or {}).get("status")) for item_id in order_ids)
        now = time.monotonic()
        if signature != last_signature and now >= next_frame and len(frames) < 8:
            frames.append(_screenshot(page))
            last_signature = signature
            next_frame = now + 0.35
        terminal = len(latest) == 10 and all(
            latest[item_id].get("status") not in {None, "QUEUED", "PROCESSING"}
            for item_id in order_ids
        )
        if terminal:
            break
        time.sleep(0.2)
    if len(latest) != 10 or any(latest[item_id].get("status") in {None, "QUEUED", "PROCESSING"} for item_id in order_ids):
        context.close()
        raise TimeoutError("the ten ORDER items did not all reach a final web status")
    # Capture each requested item in the actual results UI. These distinct
    # frames make the full ten-item result sequence visible even when inference
    # finishes before a long animation can be recorded.
    rows = page.get_by_test_id("result-row")
    row_by_id: dict[str, Any] = {}
    for index in range(rows.count()):
        row = rows.nth(index)
        try:
            item_id = _image_id(row.get_attribute("data-item") or "")
        except ValueError:
            continue
        if item_id in order_ids and item_id not in row_by_id:
            row_by_id[item_id] = row
    for item_id in order_ids:
        row = row_by_id.get(item_id)
        if row is None:
            continue
        row.scroll_into_view_if_needed(timeout=5000)
        frames.append(_screenshot(page, full_page=False, scroll_to_stamp=False))
    frames.append(_screenshot(page))
    if len(row_by_id) != 10:
        context.close()
        raise RuntimeError("results page did not render all ten ORDER rows")
    final_items = [dict(latest[item_id]) for item_id in order_ids]
    payload = {
        "schema_version": 1,
        "nonce": NONCE,
        "tag": TAG,
        "instance_id": instance_id,
        "order_ids": order_ids,
        "items": final_items,
        "observations": observations,
    }
    web_json.parent.mkdir(parents=True, exist_ok=True)
    web_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    _save_gif(frames, target, duration_ms=700, min_frames=10, max_frames=22, max_bytes=3 * 1024 * 1024)
    context.close()


def _capture_telemetry(browser: Any, base_url: str, password: str, target: Path, seconds: float, *, submit: bool, start_epoch: float | None = None) -> None:
    context = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
    page = context.new_page()
    _login(page, base_url, "admin1", password)
    submit_context = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1) if submit else None
    submit_page = submit_context.new_page() if submit_context else None
    if submit_page:
        _login(submit_page, base_url, "staff1", password)
    frames = []
    fixture_dir = target.parent / ".scene-fixtures"
    fixtures = _make_fixtures(fixture_dir)
    page.goto(base_url.rstrip("/") + "/telemetry", wait_until="domcontentloaded")
    page.get_by_test_id("upstream-row").first.wait_for(timeout=30_000)
    while start_epoch is not None and time.time() < start_epoch:
        time.sleep(0.05)
    end = time.monotonic() + seconds
    next_submit = time.monotonic()
    next_frame = time.monotonic()
    while time.monotonic() < end:
        if submit and time.monotonic() >= next_submit:
            assert submit_page is not None
            _submit_batch(submit_page, base_url, [fixtures[int(time.time()) % len(fixtures)]])
            next_submit = time.monotonic() + 2.0
        now = time.monotonic()
        if now >= next_frame:
            frames.append(_screenshot(page))
            next_frame = now + 0.1
        time.sleep(0.02)
    frames.append(_screenshot(page))
    _save_gif(frames, target)
    if submit_context:
        submit_context.close()
    context.close()


def _control_status(base_url: str) -> dict[str, Any]:
    return _request_json(urljoin(base_url.rstrip("/") + "/", "_pipeline/status"), timeout=5)


def _ack(base_url: str, token: str, event: str) -> None:
    _request_json(urljoin(base_url.rstrip("/") + "/", "_pipeline/ack"), method="POST", body={"event": event}, token=token, timeout=5)


def _wait_phase(base_url: str, phase: str, *, config: str | None = None, deadline: float) -> dict[str, Any]:
    while time.monotonic() < deadline:
        try:
            status = _control_status(base_url)
            if status.get("phase") == "error":
                raise RuntimeError("Modal pipeline reported an error")
            if status.get("phase") == phase and (config is None or status.get("config") == config):
                return status
            if status.get("phase") == "done":
                return status
        except (OSError, urllib.error.URLError, json.JSONDecodeError):
            pass
        time.sleep(1)
    raise TimeoutError(f"pipeline did not reach phase {phase}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--launch-modal", action="store_true", help="start `modal run --detach` and read its control URL from hw-results")
    parser.add_argument("--gpu-url", help="existing Modal tunnel URL (skip launching and volume polling)")
    parser.add_argument("--hidden-eval-zip", help="local instructor archive path used to select the first ten ORDER images")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--wait-minutes", type=float, default=240)
    args = parser.parse_args()

    output = args.output_dir.resolve()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sync_playwright = None
    compose_env = _compose_env()
    api_key = compose_env.get("AI_API_KEY", "")
    account_password = compose_env.get("ACCOUNT_PASSWORD", "")
    hidden_zip = Path(args.hidden_eval_zip or compose_env.get("HIDDEN_EVAL_ZIP", "")).expanduser()
    if not api_key or not account_password:
        raise SystemExit("app/.env must provide AI_API_KEY and ACCOUNT_PASSWORD; values are never printed")
    if not str(hidden_zip) or not hidden_zip.is_file():
        raise SystemExit("provide the instructor archive with --hidden-eval-zip or HIDDEN_EVAL_ZIP; the driver does not print its contents")
    if shutil.which("docker") is None:
        raise SystemExit("Docker is required to switch the local web to AI_MODE=gpu")
    try:
        output.relative_to(ROOT)
    except ValueError as error:
        raise SystemExit("--output-dir must stay under the plan app folder") from error
    output.mkdir(parents=True, exist_ok=True)
    token: str | None = None
    if args.launch_modal:
        os.environ["HIDDEN_EVAL_ZIP"] = str(hidden_zip)
        gpu_url, token = _download_modal_control(output, args.wait_minutes * 60)
    elif args.gpu_url:
        gpu_url = args.gpu_url.rstrip("/")
    else:
        parser.error("provide --launch-modal or --gpu-url")

    gpu_web_container: str | None = None
    browser = None
    playwright = None
    try:
        if token:
            status = _wait_phase(gpu_url, "serve", deadline=time.monotonic() + args.wait_minutes * 60)
        else:
            status = {"phase": "serve", "instance_id": "gpu"}
        local_url = f"http://127.0.0.1:{compose_env.get('WEB_PORT', '3431')}"
        local_ready = False
        try:
            gpu_web_container = _install_web_gpu_mode(api_url=gpu_url, api_key=api_key, account_password=account_password, instance_id=str(status.get("instance_id") or "gpu"), compose_env=compose_env)
            _wait_http(local_url + "/api/health")
            local_ready = True
        except Exception as error:
            _warn_evidence_error("GPU-mode web startup", error)

        if local_ready and sync_playwright is not None:
            try:
                playwright = sync_playwright().start()
                browser = playwright.chromium.launch(headless=True)
            except Exception as error:
                _warn_evidence_error("Playwright startup", error)
        elif local_ready:
            print("WARNING: Playwright is unavailable; continuing Modal phases without browser GIFs", file=sys.stderr)
        else:
            print("WARNING: local web is unavailable; continuing Modal phases without browser GIFs", file=sys.stderr)

        if browser is not None:
            def capture_e2e() -> None:
                with _hidden_e2e_items(hidden_zip) as (order_ids, images):
                    _capture_e2e(
                        browser, local_url, images, order_ids, account_password,
                        output / "gpu-e2e.gif", E2E_WEB_JSON,
                        str(status.get("instance_id") or "gpu"),
                    )

            _capture_evidence("gpu-e2e", capture_e2e, output / "gpu-e2e.gif")
        if token:
            _ack(gpu_url, token, "serve_done")
            _wait_phase(gpu_url, "load", config="c3", deadline=time.monotonic() + args.wait_minutes * 60)
        if browser is not None:
            _capture_evidence(
                "gpu-load",
                lambda: _capture_telemetry(browser, local_url, account_password, output / "gpu-load.gif", 18.0, submit=True),
                output / "gpu-load.gif",
            )
        if token:
            _wait_phase(gpu_url, "failover", deadline=time.monotonic() + args.wait_minutes * 60)
            # The GPU-side event defines t=0; capture the required 25–45 s interval.
            phase_status = _control_status(gpu_url)
            phase_started = float(phase_status.get("phase_started_epoch", time.time()))
            capture_start = phase_started + 25.0
        else:
            capture_start = None
        if browser is not None:
            _capture_evidence(
                "gpu-failover",
                lambda: _capture_telemetry(browser, local_url, account_password, output / "gpu-failover.gif", 20.0, submit=True, start_epoch=capture_start),
                output / "gpu-failover.gif",
            )
        if token:
            _wait_phase(gpu_url, "done", deadline=time.monotonic() + args.wait_minutes * 60)
            _ack(gpu_url, token, "client_done")
    except Exception:
        if token:
            with contextlib.suppress(Exception):
                _ack(gpu_url, token, "serve_done")
        raise
    finally:
        if browser is not None:
            with contextlib.suppress(Exception):
                browser.close()
        if playwright is not None:
            with contextlib.suppress(Exception):
                playwright.stop()
        # Leave the local web ready for the mock-mode browser test suite.
        restore_env = _compose_env()
        restore_env["AI_MODE"] = "mock"
        restore_env["AI_BASE_URL"] = "http://nginx:8080"
        if shutil.which("docker"):
            if gpu_web_container:
                subprocess.run(["docker", "rm", "-f", gpu_web_container], cwd=ROOT, env=restore_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
            subprocess.run(["docker", "compose", "-f", str(COMPOSE), "up", "-d", "--no-deps", "--force-recreate", "web"], cwd=ROOT, env=restore_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        for private in (output / ".sitegate-status.json", output / ".sitegate-control-token"):
            try:
                private.unlink()
            except FileNotFoundError:
                pass
        shutil.rmtree(output / ".scene-fixtures", ignore_errors=True)
    print(json.dumps({"recorded": [str(output / name) for name in ("gpu-e2e.gif", "gpu-load.gif", "gpu-failover.gif")] + [str(E2E_WEB_JSON)]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
