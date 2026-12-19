"""CPU integration test for the multipart FastAPI detection endpoint."""

from __future__ import annotations

import io
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

AI_ROOT = Path(__file__).resolve().parents[1]
SERVE_DIR = AI_ROOT / "serve"
if str(SERVE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVE_DIR))
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

import server  # noqa: E402
import modal_pipeline  # noqa: E402


class DetectEndpointTest(unittest.TestCase):
    def test_real_jpeg_reaches_model_stub_and_returns_contract(self) -> None:
        class ModelStub:
            names = {0: "Person"}

            def predict(self, *, source, **_kwargs):
                return [SimpleNamespace(boxes=[]) for _ in source]

        model = ModelStub()
        with tempfile.TemporaryDirectory(prefix="sitegate-detect-test-", dir=AI_ROOT) as temporary:
            checkpoint = Path(temporary) / "model.pt"
            checkpoint.write_bytes(b"CPU test stub checkpoint")
            fake_ultralytics = SimpleNamespace(YOLO=lambda _path: model)
            image_stream = io.BytesIO()
            Image.new("RGB", (48, 32), (210, 180, 130)).save(image_stream, format="JPEG")

            with patch.object(server, "MODEL_PATH", checkpoint), patch.dict(sys.modules, {"ultralytics": fake_ultralytics}):
                with TestClient(server.create_app()) as client:
                    response = client.post(
                        "/v1/detect",
                        files={"file": ("sitegate-real.jpg", image_stream.getvalue(), "image/jpeg")},
                    )

        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(set(payload["answer"]), {"P", "NH", "NM", "NV"})
        self.assertEqual(payload["answer"], {"P": 0, "NH": 0, "NM": 0, "NV": 0})
        self.assertEqual(payload["raw"]["boxes"], [])
        self.assertIn("conf_threshold", payload["raw"])
        self.assertIn("imgsz", payload["raw"])
        self.assertEqual(payload["server"], server.SERVER_NAME)
        self.assertEqual(payload["timing"]["batch_size"], 1)

    def test_quality_status_threshold_allows_five_percent_but_rejects_more(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-quality-status-test-", dir=AI_ROOT) as temporary:
            predictions = Path(temporary) / "predictions.jsonl"
            predictions.write_text(
                "".join('{"status":%d}\n' % (500 if index == 0 else 200) for index in range(20)),
                encoding="utf-8",
            )
            modal_pipeline._assert_quality_statuses(predictions)
            predictions.write_text(
                "".join('{"status":%d}\n' % (500 if index < 2 else 200) for index in range(20)),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(RuntimeError, "too many non-200"):
                modal_pipeline._assert_quality_statuses(predictions)


if __name__ == "__main__":
    unittest.main()
