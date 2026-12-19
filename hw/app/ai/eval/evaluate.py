#!/usr/bin/env python3
"""Validation-only checkpoint selection and NGINX-routed quality evaluation."""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Mapping, Sequence

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from common import (  # noqa: E402
    IMAGE_SIZE,
    MIN_RAW_CONFIDENCE,
    class_ids,
    class_names,
    dataset_images,
    label_for_image,
    ordered_ids,
    prediction_payload,
    result_to_boxes,
    result_root,
    tag,
    train_root,
    truth_from_yolo_label,
    utc_now,
    validate_prediction_row,
    write_json,
    write_jsonl_row,
)


def _yolo_predict(weights: Path, images: Sequence[Path], conf: float) -> tuple[list[list[dict[str, Any]]], list[str]]:
    try:
        from ultralytics import YOLO
    except ImportError as error:
        raise RuntimeError("inference requires ultralytics in the Modal image") from error
    model = YOLO(str(weights))
    names = class_names(model.names)
    results = model.predict(
        source=[str(path) for path in images],
        imgsz=IMAGE_SIZE,
        conf=conf,
        iou=0.7,
        max_det=300,
        device="0",
        verbose=False,
        stream=False,
    )
    boxes = [result_to_boxes(result, model.names) for result in results]
    del results, model
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except ImportError:
        pass
    return boxes, names


def _validation_truth(valid_images: Path, data_root: Path) -> tuple[list[Path], list[dict[str, int]], dict[str, int]]:
    try:
        import yaml
    except ImportError as error:
        raise RuntimeError("PyYAML is required for validation") from error
    config = yaml.safe_load((data_root / "data.yaml").read_text(encoding="utf-8"))
    names = class_names(config.get("names"))
    ids = class_ids(names)
    labels_dir = data_root / "valid" / "labels"
    images = dataset_images(valid_images)
    truths = [truth_from_yolo_label(label_for_image(image, valid_images, labels_dir), ids) for image in images]
    return images, truths, ids


def _score(boxes_per_image: Sequence[Sequence[Mapping[str, Any]]], truths: Sequence[Mapping[str, int]], threshold: float) -> dict[str, Any]:
    tp = fp = fn = 0
    for boxes, truth in zip(boxes_per_image, truths):
        actual_positive = int(int(truth.get("NH", 0)) > 0)
        predicted_positive = int(any(str(box.get("cls")) == "NO-Hardhat" and round(float(box.get("conf", 0.0)), 4) >= threshold for box in boxes))
        tp += int(actual_positive and predicted_positive)
        fp += int(not actual_positive and predicted_positive)
        fn += int(actual_positive and not predicted_positive)
    f1 = 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    precision = tp / (tp + fp) if tp + fp else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "f1": f1, "recall": recall, "precision": precision}


def select_validation_checkpoint(
    *,
    best_path: Path,
    last_path: Path,
    valid_images: Path,
    data_root: Path,
    output_config: Path,
    base_weights: Path,
    train_started: float,
) -> dict[str, Any]:
    """Select only from best/last and the fixed threshold grid on public validation."""
    images, truths, _ids = _validation_truth(valid_images, data_root)
    if len(images) != 114:
        raise ValueError(f"validation has {len(images)} images, expected 114")
    candidates: list[dict[str, Any]] = []
    sweep: list[dict[str, Any]] = []
    thresholds = [round(0.10 + 0.05 * index, 2) for index in range(15)]
    for model_name, checkpoint in (("best.pt", best_path), ("last.pt", last_path)):
        boxes, _ = _yolo_predict(checkpoint, images, MIN_RAW_CONFIDENCE)
        for threshold in thresholds:
            score = _score(boxes, truths, threshold)
            row = {"checkpoint": model_name, "threshold": threshold, "tp": score["tp"], "fp": score["fp"], "fn": score["fn"], "f1_no_hardhat": round(score["f1"], 3), "recall_no_hardhat": round(score["recall"], 3), "precision_no_hardhat": round(score["precision"], 3)}
            sweep.append(row)
            candidates.append({**score, "checkpoint": model_name, "threshold": threshold})
    # Deterministic recipe tie-breaks: F1, recall, last.pt, then lower threshold.
    selected = sorted(candidates, key=lambda row: (row["f1"], row["recall"], row["checkpoint"] == "last.pt", -row["threshold"]), reverse=True)[0]
    n_positive = sum(int(truth["NH"] > 0) for truth in truths)
    config = {
        "tag": tag(),
        "base_model": "yolo11s.pt",
        "base_model_sha256": __import__("common").sha256_file(base_weights),
        "method": "finetune",
        "seed": __import__("common").SEED,
        "seed_formula": "int(sha256('c3bv3nk7zkzm')[:8], 16)",
        "epochs": 0,
        "epochs_planned": 80,
        "batch_size": 64,
        "batch_per_gpu": 32,
        "learning_rate": 0.01,
        "optimizer": "SGD",
        "lr_schedule": "linear, lrf=0.01, warmup_epochs=3",
        "image_size": IMAGE_SIZE,
        "gpus": 2,
        "ddp": True,
        "device": "2 x NVIDIA A10G 24GB (Modal A10G:2)",
        "conf_threshold": selected["threshold"],
        "selected_checkpoint": "best.pt",
        "selected_from": selected["checkpoint"],
        "baseline_checkpoint": "baseline.pt (end of epoch 3)",
        "baseline_epoch": 3,
        "close_mosaic": 10,
        "deterministic": True,
        "time_guard_min": 52,
        "train_seconds": round(max(0.0, __import__("time").time() - train_started), 3),
        "total_optimizer_steps": 0,
        "ultralytics_version": "8.3.253",
        "splits_used": {"train": "train (2,605)", "val": "valid (114)", "test": "not used"},
        "val_selection": {
            "metric": "f1_no_hardhat (image level) on validation",
            "n_val": len(images),
            "n_pos_val": n_positive,
            "candidates": ["best.pt", "last.pt"],
            "grid": "0.10..0.80 step 0.05",
            "sweep": sweep,
        },
    }
    write_json(output_config, config)
    return {"selected_from": selected["checkpoint"], "conf_threshold": selected["threshold"], "f1_no_hardhat": round(selected["f1"], 3), "n_pos_val": n_positive}


def write_validation_predictions(data_root: Path, output: Path, baseline: Path, trained: Path) -> int:
    valid_images, truths, _ids = _validation_truth(data_root / "valid" / "images", data_root)
    rows: list[dict[str, Any]] = []
    config = json.loads((train_root() / "train-config.json").read_text(encoding="utf-8"))
    threshold = float(config["conf_threshold"])
    for model_name, checkpoint in (("baseline", baseline), ("trained", trained)):
        boxes_per_image, _ = _yolo_predict(checkpoint, valid_images, MIN_RAW_CONFIDENCE)
        for image, boxes, truth in zip(valid_images, boxes_per_image, truths):
            raw, answer = prediction_payload(boxes, threshold)
            row = {
                "tag": tag(),
                "id": image.stem,
                "model": model_name,
                "request_id": uuid.uuid4().hex,
                "x_upstream": "local-validation",
                "t_send": utc_now(),
                "t_recv": utc_now(),
                "status": 200,
                "raw": raw,
                "answer": answer,
                "truth": truth,
                "error": None,
            }
            validate_prediction_row(row, include_truth=True)
            rows.append(row)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8") as stream:
        for row in rows:
            write_jsonl_row(stream, row)
    return len(rows)


def _manifest_ids(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    if not rows or "id" not in rows[0] or "sha256" not in rows[0]:
        raise ValueError("manifest.csv must have id and sha256 columns")
    ids = [str(row["id"]).strip() for row in rows]
    if any(not value for value in ids) or len(ids) != len(set(ids)):
        raise ValueError("manifest ids must be non-empty and unique")
    return [{"id": str(row["id"]).strip(), "sha256": str(row["sha256"]).strip()} for row in rows]


def _order_ids(path: Path | None, manifest_rows: Sequence[Mapping[str, str]]) -> list[str]:
    return ordered_ids([row["id"] for row in manifest_rows], path)


def _find_input(input_dir: Path, image_id: str) -> Path:
    exact = [path for path in input_dir.rglob("*") if path.is_file() and path.stem == image_id and path.suffix.casefold() in {".jpg", ".jpeg", ".png"}]
    if len(exact) != 1:
        raise FileNotFoundError(f"expected one JPG/PNG for manifest id {image_id}, found {len(exact)}")
    return exact[0]


def _multipart(field: str, filename: str, payload: bytes) -> tuple[bytes, str]:
    boundary = "----sitegate" + uuid.uuid4().hex
    safe_filename = filename.replace('"', "")
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{safe_filename}\"\r\n"
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode("ascii") + payload + f"\r\n--{boundary}--\r\n".encode("ascii")
    return body, boundary


def _quality_request(
    item: Mapping[str, str], image_path: Path, *, base_url: str, api_key: str, model_name: str, timeout: float
) -> dict[str, Any]:
    t_send = utc_now()
    status = 0
    request_id = None
    upstream = None
    raw: Any = {}
    answer: Any = None
    error: str | None = None
    try:
        content = image_path.read_bytes()
        actual_hash = __import__("hashlib").sha256(content).hexdigest()
        hash_mismatch = bool(item["sha256"] and actual_hash.casefold() != item["sha256"].casefold())
        body, boundary = _multipart("file", image_path.name, content)
        request = urllib.request.Request(
            base_url.rstrip("/") + "/v1/detect",
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "X-Attempt": "1",
                "X-Item-Id": item["id"],
            },
        )
        t_send = utc_now()
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = int(response.status)
            request_id = response.headers.get("X-Request-Id")
            upstream = response.headers.get("X-Upstream")
            payload = json.loads(response.read().decode("utf-8"))
        raw = payload.get("raw")
        answer = payload.get("answer")
        if hash_mismatch:
            error = "input sha256 does not match manifest.csv"
            answer = None
        elif status != 200:
            error = f"HTTP {status}"
        elif not isinstance(raw, Mapping) or not isinstance(answer, Mapping) or set(answer) != {"P", "NH", "NM", "NV"} or any(type(v) is not int or not 0 <= v <= 999 for v in answer.values()):
            error = "invalid response schema"
            answer = None
    except urllib.error.HTTPError as exception:
        status = int(exception.code)
        request_id = exception.headers.get("X-Request-Id") if exception.headers else None
        upstream = exception.headers.get("X-Upstream") if exception.headers else None
        error = f"HTTP {status}"
    except Exception as exception:
        error = f"{type(exception).__name__}: {exception}"
    row = {
        "tag": tag(),
        "id": item["id"],
        "model": model_name,
        "request_id": request_id,
        "x_upstream": upstream,
        "t_send": t_send,
        "t_recv": utc_now(),
        "status": status,
        "raw": raw if isinstance(raw, Mapping) else {},
        "answer": answer,
        "error": error,
    }
    validate_prediction_row(row)
    return row


def run_quality(
    *, input_dir: Path, manifest: Path, order: Path | None, output: Path, model_name: str,
    base_url: str, api_key: str, workers: int = 4, timeout: float = 60.0,
) -> int:
    # Hidden evaluation must only run after the train config locks the selected
    # checkpoint and threshold. The setup/training commands never receive these paths.
    config_path = train_root() / "train-config.json"
    if not config_path.is_file():
        raise RuntimeError("quality evaluation is blocked until train-config.json records the validation-only selection")
    config = json.loads(config_path.read_text(encoding="utf-8"))
    if not config.get("selected_checkpoint") or not 0.10 <= float(config.get("conf_threshold", 0)) <= 0.90:
        raise RuntimeError("train-config.json does not contain a locked checkpoint and threshold")
    manifest_rows = _manifest_ids(manifest)
    ordered_ids = _order_ids(order, manifest_rows)
    manifest_by_id = {row["id"]: row for row in manifest_rows}
    if len(ordered_ids) != len(manifest_rows) or set(ordered_ids) != set(manifest_by_id) or len(ordered_ids) != len(set(ordered_ids)):
        raise ValueError("ORDER must contain every manifest id exactly once")
    items = [(manifest_by_id[image_id], _find_input(input_dir, image_id)) for image_id in ordered_ids]
    output.parent.mkdir(parents=True, exist_ok=True)
    completed: dict[int, dict[str, Any]] = {}
    next_to_write = 0
    with output.open("w", encoding="utf-8") as stream:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(_quality_request, item, image, base_url=base_url, api_key=api_key, model_name=model_name, timeout=timeout): index
                for index, (item, image) in enumerate(items)
            }
            for future in as_completed(futures):
                completed[futures[future]] = future.result()
                # Preserve ORDER in the artifact while flushing completed
                # prefixes so the live dashboard can show eval progress.
                while next_to_write in completed:
                    write_jsonl_row(stream, completed.pop(next_to_write))
                    stream.flush()
                    next_to_write += 1
    return len(items)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("val", "quality"))
    parser.add_argument("--data-root", type=Path, default=Path(os.environ.get("HW_DATA_DIR", "/root/data/sitegate")))
    parser.add_argument("--input-dir", type=Path)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--order", type=Path)
    parser.add_argument("--model", choices=("baseline", "trained"))
    parser.add_argument("--base-url", default=os.environ.get("HW_AI_URL", "http://127.0.0.1:8080"))
    parser.add_argument("--output", type=Path)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--timeout", type=float, default=60.0)
    args = parser.parse_args()
    if args.mode == "val":
        count = write_validation_predictions(
            args.data_root,
            args.output or train_root() / "val_predictions.jsonl",
            train_root() / "weights" / "baseline.pt",
            train_root() / "weights" / "best.pt",
        )
    else:
        if not args.model:
            parser.error("quality mode requires --model baseline|trained; run the matching model behind NGINX")
        if not args.input_dir or not args.manifest:
            parser.error("quality mode requires --input-dir and --manifest")
        api_key = os.environ.get("AI_API_KEY")
        if not api_key:
            parser.error("quality mode requires the AI_API_KEY environment secret")
        output = args.output or result_root() / "quality" / ("baseline_predictions.jsonl" if args.model == "baseline" else "predictions.jsonl")
        count = run_quality(
            input_dir=args.input_dir,
            manifest=args.manifest,
            order=args.order,
            output=output,
            model_name=args.model,
            base_url=args.base_url,
            api_key=api_key,
            workers=args.workers,
            timeout=args.timeout,
        )
    print(json.dumps({"rows": count, "output": str(args.output or (train_root() / "val_predictions.jsonl" if args.mode == "val" else result_root() / "quality"))}, indent=2))


if __name__ == "__main__":
    main()

