"""Local driver path tests; these do not launch Docker or Modal."""

import hashlib
import io
import json
import os
import sys
import tempfile
import zipfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch

AI_ROOT = Path(__file__).resolve().parents[1]
LOADGEN_DIR = AI_ROOT / "loadgen"
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))
if str(LOADGEN_DIR) not in sys.path:
    sys.path.append(str(LOADGEN_DIR))

import gpu_scenes  # noqa: E402
from common import NONCE, ordered_ids  # noqa: E402
from eval.evaluate import _order_ids as _eval_order_ids  # noqa: E402
from e2e_report import build_report  # noqa: E402
from loadgen.loadgen import _ordered_ids as _loadgen_ordered_ids  # noqa: E402


class GpuScenesPathsTest(unittest.TestCase):
    def test_environment_file_is_read_from_app_and_process_values_win(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-scenes-") as temporary:
            root = Path(temporary)
            app_dir = root / "app"
            app_dir.mkdir()
            (app_dir / ".env").write_text("AI_MODE=mock\nWEB_PORT=3431\n", encoding="utf-8")
            with patch.object(gpu_scenes, "ROOT", root), patch.dict(os.environ, {"WEB_PORT": "4341"}, clear=True):
                env = gpu_scenes._compose_env()

        self.assertEqual(env["AI_MODE"], "mock")
        self.assertEqual(env["WEB_PORT"], "4341")

    def test_default_gif_directory_is_under_hw_root(self) -> None:
        self.assertEqual(gpu_scenes.DEFAULT_OUTPUT, gpu_scenes.ROOT / "evidence" / "gif")

    def test_fake_hidden_zip_selects_first_ten_nonce_order_items_and_cleans_temp(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-test-") as temporary:
            root = Path(temporary)
            archive_path = root / "fake-hidden.zip"
            ids = [f"fake-{index:02d}" for index in range(12)]
            expected = sorted(ids, key=lambda item_id: hashlib.sha256(f"{NONCE}:{item_id}".encode()).hexdigest())
            with zipfile.ZipFile(archive_path, "w") as archive:
                archive.writestr("eval/manifest.csv", "id,sha256\n" + "".join(f"{item_id},{'0' * 64}\n" for item_id in ids))
                archive.writestr("eval/ORDER.txt", "\n".join(expected) + "\n")
                for item_id in ids:
                    archive.writestr(f"eval/images/{item_id}.jpg", b"fake-image-bytes")

            with gpu_scenes._hidden_e2e_items(archive_path) as (selected, images):
                extracted_paths = list(images)
                self.assertEqual(selected, expected[:10])
                self.assertEqual([path.stem for path in images], selected)
                self.assertTrue(all(path.is_file() for path in images))
            self.assertTrue(all(not path.exists() for path in extracted_paths))

    def test_order_formula_is_shared_by_eval_loadgen_and_optional_order_file(self) -> None:
        ids = ["gamma", "alpha", "beta"]
        expected = ordered_ids(ids)
        with tempfile.TemporaryDirectory(prefix="sitegate-order-") as temporary:
            order = Path(temporary) / "ORDER"
            order.write_text("rank,id\n" + "".join(f"{index},{item_id}\n" for index, item_id in enumerate(expected, 1)), encoding="utf-8")
            self.assertEqual(_loadgen_ordered_ids(order, ids), expected)
            manifest_rows = [{"id": item_id, "sha256": "0" * 64} for item_id in ids]
            self.assertEqual(_eval_order_ids(order, manifest_rows), expected)
            order.write_text("\n".join(reversed(expected)) + "\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "nonce-derived"):
                _eval_order_ids(order, manifest_rows)

    def test_e2e_report_joins_web_request_ids_to_nginx_completion_fields(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-e2e-report-") as temporary:
            root = Path(temporary)
            ids = [f"item-{index:02d}" for index in range(10)]
            web_json = root / "web.json"
            nginx = root / "nginx_access.log"
            output = root / "E2E.md"
            web_json.write_text(json.dumps({
                "nonce": NONCE,
                "tag": "hw-15a-c3bv3n",
                "instance_id": "modal-test-1",
                "order_ids": ids,
                "items": [
                    {"id": item_id, "status": "OK", "request_id": f"req-{index}", "time_utc": "2026-12-20T00:00:00.000Z"}
                    for index, item_id in enumerate(ids)
                ],
            }), encoding="utf-8")
            nginx.write_text("req-0|1797724800.250|127.0.0.1:8101|0.021|0.023|200|POST|/v1/detect|hw-15a-c3bv3n\n", encoding="utf-8")
            result = build_report(web_json, nginx, output)
            report = output.read_text(encoding="utf-8")
            self.assertEqual(result["nginx_matches"], 1)
            self.assertIn("modal-test-1", report)
            self.assertIn("item-00", report)
            self.assertIn("127.0.0.1:8101", report)
            self.assertIn("2026-12-20T00:00:00.250Z", report)

    def test_e2e_gif_accepts_eleven_distinct_frames_with_merged_duplicate_durations(self) -> None:
        from PIL import Image

        with tempfile.TemporaryDirectory(prefix="sitegate-gif-") as temporary:
            target = Path(temporary) / "gpu-e2e.gif"
            distinct = [Image.new("RGB", (80, 50), (index * 19, 100, 180)) for index in range(11)]
            # Pillow merges adjacent duplicate frames into longer playback durations.
            frames = distinct + [distinct[-1].copy() for _ in range(3)]
            gpu_scenes._save_gif(frames, target, duration_ms=850, min_frames=10, max_frames=22, max_bytes=3 * 1024 * 1024)
            with Image.open(target) as result:
                self.assertEqual(result.n_frames, 11)
                duration = 0
                for index in range(result.n_frames):
                    result.seek(index)
                    duration += int(result.info.get("duration", 0))
            self.assertGreaterEqual(duration, 10_000)
            self.assertEqual(duration, 11_900)
            self.assertLessEqual(target.stat().st_size, 3 * 1024 * 1024)

    def test_failed_gif_evidence_warns_keeps_partial_file_and_next_scene_runs(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-scene-warning-") as temporary:
            target = Path(temporary) / "gpu-load.gif"
            target.write_bytes(b"partial gif evidence")
            ran_next_scene: list[bool] = []
            warning = io.StringIO()
            with patch.object(gpu_scenes, "_save_gif", side_effect=RuntimeError("oversized GIF")):
                with redirect_stderr(warning):
                    captured = gpu_scenes._capture_evidence(
                        "gpu-load", lambda: gpu_scenes._save_gif([], target), target
                    )
                    next_captured = gpu_scenes._capture_evidence(
                        "gpu-failover", lambda: ran_next_scene.append(True)
                    )

            self.assertFalse(captured)
            self.assertTrue(next_captured)
            self.assertEqual(target.read_bytes(), b"partial gif evidence")
            self.assertEqual(ran_next_scene, [True])
            self.assertIn("WARNING: gpu-load evidence capture failed", warning.getvalue())
            self.assertIn("retained partial file", warning.getvalue())


if __name__ == "__main__":
    unittest.main()
