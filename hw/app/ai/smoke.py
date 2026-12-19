#!/usr/bin/env python3
"""Dependency-light CPU smoke test for training helpers and eval HTTP protocol."""

from __future__ import annotations

import csv
import hashlib
import json
import os
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

AI_ROOT = Path(__file__).resolve().parent
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))
if str(AI_ROOT / "eval") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "eval"))
if str(AI_ROOT / "train") not in sys.path:
    sys.path.insert(0, str(AI_ROOT / "train"))

from common import prediction_payload, status_from_answer, validate_prediction_row  # noqa: E402
import evaluate  # noqa: E402
from train import prepare_dataset  # noqa: E402


def run() -> None:
    boxes = [
        {"cls": "Person", "conf": 0.99, "xyxy": [1, 2, 50, 80]},
        {"cls": "NO-Hardhat", "conf": 0.35, "xyxy": [5, 6, 25, 30]},
        {"cls": "NO-Mask", "conf": 0.09, "xyxy": [8, 9, 19, 22]},
    ]
    raw, answer = prediction_payload(boxes, 0.35)
    assert answer == {"P": 1, "NH": 1, "NM": 0, "NV": 0}
    assert len(raw["boxes"]) == 2 and status_from_answer(answer) == "ALERT"
    validate_prediction_row(
        {
            "tag": "hw-15a-c3bv3n", "id": "cpu", "model": "trained", "request_id": "1" * 32,
            "x_upstream": "local-validation", "t_send": "now", "t_recv": "now", "status": 200,
            "raw": raw, "answer": answer, "truth": answer, "error": None,
        },
        include_truth=True,
    )

    counts: dict[str, int] = {}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, _format: str, *_args) -> None:
            return

        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            item_id = self.headers.get("X-Item-Id", "")
            counts[item_id] = counts.get(item_id, 0) + 1
            assert self.path == "/v1/detect"
            assert self.headers.get("Authorization") == "Bearer smoke-key"
            assert self.headers.get("X-Attempt") == "1"
            assert b'name="file"' in body
            self.send_response(500 if item_id == "image-b" else 200)
            self.send_header("Content-Type", "application/json")
            self.send_header("X-Request-Id", hashlib.md5(item_id.encode()).hexdigest())
            self.send_header("X-Upstream", "127.0.0.1:8101")
            self.end_headers()
            response = {"error": "smoke failure"} if item_id == "image-b" else {"raw": raw, "answer": answer}
            self.wfile.write(json.dumps(response).encode("utf-8"))

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    try:
        with tempfile.TemporaryDirectory(prefix="sitegate-cpu-smoke-", dir=AI_ROOT) as temporary:
            root = Path(temporary)
            result_dir = root / "results"
            (result_dir / "train").mkdir(parents=True)
            os.environ["HW_RESULTS"] = str(result_dir)

            # Exercise setup with the required public split sizes, using tiny
            # synthetic files rather than reading any real or hidden dataset.
            dataset = root / "dataset"
            names = ["Hardhat", "Mask", "NO-Hardhat", "NO-Mask", "NO-Safety Vest", "Person", "Safety Cone", "Safety Vest", "machinery", "vehicle"]
            import yaml

            (dataset / "data.yaml").parent.mkdir(parents=True)
            (dataset / "data.yaml").write_text(
                yaml.safe_dump({"path": str(dataset), "train": "train/images", "val": "valid/images", "test": "test/images", "names": names}, sort_keys=False),
                encoding="utf-8",
            )
            for split, count in (("train", 2605), ("valid", 114)):
                images = dataset / split / "images"
                labels = dataset / split / "labels"
                images.mkdir(parents=True)
                labels.mkdir(parents=True)
                for index in range(count):
                    image_id = f"{split}-{index:04d}"
                    (images / f"{image_id}.jpg").write_bytes(b"synthetic-image-data")
                    (labels / f"{image_id}.txt").write_text("5 0.5 0.5 0.3 0.6\n2 0.5 0.2 0.1 0.1\n", encoding="utf-8")
            copied_data = root / "copied-sitegate"
            setup_summary = prepare_dataset(dataset, copied_data)
            assert setup_summary["train"] == 2605 and setup_summary["valid"] == 114
            assert "test" not in yaml.safe_load((copied_data / "data.yaml").read_text(encoding="utf-8"))
            split_data = json.loads((result_dir / "train" / "split.json").read_text(encoding="utf-8"))
            assert len(split_data["train"]) == 2605 and len(split_data["val"]) == 114
            assert "| valid | NO-Hardhat | 114 | 114 |" in (result_dir / "train" / "DATA-CARD.md").read_text(encoding="utf-8")
            best_checkpoint, last_checkpoint, base_weights = root / "best.pt", root / "last.pt", root / "yolo11s.pt"
            best_checkpoint.write_bytes(b"best")
            last_checkpoint.write_bytes(b"last")
            base_weights.write_bytes(b"base")
            original_predict = evaluate._yolo_predict
            evaluate._yolo_predict = lambda _weights, images, _conf: ([[{"cls": "NO-Hardhat", "conf": 0.15456, "xyxy": [1, 2, 3, 4]}] for _ in images], names)
            try:
                selection = evaluate.select_validation_checkpoint(
                    best_path=best_checkpoint,
                    last_path=last_checkpoint,
                    valid_images=copied_data / "valid" / "images",
                    data_root=copied_data,
                    output_config=result_dir / "train" / "train-config.json",
                    base_weights=base_weights,
                    train_started=time.time(),
                )
            finally:
                evaluate._yolo_predict = original_predict
            config = json.loads((result_dir / "train" / "train-config.json").read_text(encoding="utf-8"))
            assert selection["selected_from"] == "last.pt" and selection["conf_threshold"] == 0.1
            assert len(config["val_selection"]["sweep"]) == 30 and config["val_selection"]["n_pos_val"] == 114

            input_dir = root / "input"
            input_dir.mkdir()
            image_ids = ["image-a", "image-b", "image-c"]
            manifest_path = root / "manifest.csv"
            with manifest_path.open("w", newline="", encoding="utf-8") as stream:
                writer = csv.writer(stream)
                writer.writerow(["id", "sha256"])
                for image_id in image_ids:
                    payload = f"synthetic-{image_id}".encode("ascii")
                    (input_dir / f"{image_id}.jpg").write_bytes(payload)
                    writer.writerow([image_id, hashlib.sha256(payload).hexdigest()])
            order_path = root / "ORDER"
            order_path.write_text("image-c\nimage-b\nimage-a\n", encoding="utf-8")
            output_path = root / "quality.jsonl"
            count = evaluate.run_quality(
                input_dir=input_dir,
                manifest=manifest_path,
                order=order_path,
                output=output_path,
                model_name="trained",
                base_url=f"http://127.0.0.1:{server.server_port}",
                api_key="smoke-key",
                workers=3,
            )
            rows = [json.loads(line) for line in output_path.read_text(encoding="utf-8").splitlines()]
            assert count == 3 and [row["id"] for row in rows] == ["image-c", "image-b", "image-a"]
            assert all(row["model"] == "trained" and "truth" not in row for row in rows)
            assert rows[0]["request_id"] and rows[0]["x_upstream"] == "127.0.0.1:8101"
            assert rows[1]["status"] == 500 and rows[1]["answer"] is None and rows[1]["error"]
            assert counts == {"image-a": 1, "image-b": 1, "image-c": 1}
    finally:
        server.shutdown()
        server.server_close()
        server_thread.join(timeout=3)
    print("CPU smoke test passed: answer/rule/schema helpers and ordered NGINX-quality request protocol")


if __name__ == "__main__":
    run()

