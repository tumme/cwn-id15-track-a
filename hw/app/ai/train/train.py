#!/usr/bin/env python3
"""SiteGate setup and training entry point (Ultralytics 8.3.253)."""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import random
import shutil
import struct
import sys
import time
import zlib
from pathlib import Path
from typing import Any, Mapping, Sequence

AI_ROOT = Path(__file__).resolve().parents[1]
TRAIN_DIR = Path(__file__).resolve().parent
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))
if str(TRAIN_DIR) not in sys.path:
    sys.path.insert(0, str(TRAIN_DIR))

from common import (  # noqa: E402
    IMAGE_SIZE,
    SEED,
    TAG,
    class_ids,
    class_names,
    dataset_images,
    label_for_image,
    sha256_file,
    split_entries,
    tag,
    train_root,
    utc_now,
    write_json,
)

TRAIN_CSV_HEADER = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_CSV_HEADER = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]
EXPECTED_TRAIN = 2605
EXPECTED_VALID = 114
BASE_WEIGHTS = Path(os.environ.get("HW_BASE_WEIGHTS", "/opt/weights/yolo11s.pt")).expanduser()
AMP_WEIGHTS = Path(os.environ.get("HW_AMP_WEIGHTS", "/opt/weights/yolo11n.pt")).expanduser()


def _write_csv_header(path: Path, header: Sequence[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as stream:
        csv.writer(stream).writerow(header)


def _distribution(images_dir: Path, labels_dir: Path, ids: Mapping[str, str]) -> dict[str, dict[str, int]]:
    distribution = {name: {"images": 0, "instances": 0} for name in ids.values()}
    for image in dataset_images(images_dir):
        label = label_for_image(image, images_dir, labels_dir)
        if not label.exists():
            continue
        with label.open(encoding="utf-8") as stream:
            for line_no, line in enumerate(stream, 1):
                parts = line.split()
                if not parts:
                    continue
                try:
                    class_id = int(float(parts[0]))
                except ValueError as error:
                    raise ValueError(f"invalid class id in {label}:{line_no}") from error
                name = ids.get(str(class_id))
                if name is not None:
                    distribution[name]["instances"] += 1
                    distribution[name]["images"] += 1
    # Box counts were accumulated above; convert the per-box image count into
    # a true per-class image count with a second pass over the small label set.
    for name in distribution:
        distribution[name]["images"] = 0
    for image in dataset_images(images_dir):
        label = label_for_image(image, images_dir, labels_dir)
        if not label.exists():
            continue
        present: set[str] = set()
        with label.open(encoding="utf-8") as stream:
            for line in stream:
                parts = line.split()
                if parts:
                    class_name = ids.get(str(int(float(parts[0]))))
                    if class_name is not None:
                        present.add(class_name)
        for name in present:
            distribution[name]["images"] += 1
    return distribution


def prepare_dataset(source: Path, destination: Path) -> dict[str, Any]:
    """Copy only train/valid, remove `test` from the training YAML, and audit splits."""
    source = source.expanduser().resolve()
    destination = destination.expanduser().resolve()
    original_yaml = source / "data.yaml"
    if not original_yaml.is_file():
        raise FileNotFoundError(f"dataset YAML not found: {original_yaml}")
    try:
        import yaml
    except ImportError as error:
        raise RuntimeError("PyYAML is required for dataset setup") from error
    source_config = yaml.safe_load(original_yaml.read_text(encoding="utf-8"))
    if not isinstance(source_config, dict):
        raise ValueError("data.yaml must contain a YAML mapping")
    names = class_names(source_config.get("names"))
    class_ids(names)
    all_ids = {str(index): name for index, name in enumerate(names)}
    for split in ("train", "valid"):
        split_dir = source / split
        if not (split_dir / "images").is_dir() or not (split_dir / "labels").is_dir():
            raise FileNotFoundError(f"dataset split requires images/ and labels/: {split_dir}")
        target = destination / split
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(split_dir, target)

    train_images = destination / "train" / "images"
    valid_images = destination / "valid" / "images"
    train_count, valid_count = len(dataset_images(train_images)), len(dataset_images(valid_images))
    if (train_count, valid_count) != (EXPECTED_TRAIN, EXPECTED_VALID):
        raise ValueError(f"dataset count mismatch: train={train_count} valid={valid_count}; expected 2605 and 114")

    train_yaml = dict(source_config)
    train_yaml.pop("test", None)
    train_yaml["path"] = str(destination)
    train_yaml["train"] = "train/images"
    train_yaml["val"] = "valid/images"
    train_yaml_path = destination / "data.yaml"
    train_yaml_path.write_text(yaml.safe_dump(train_yaml, sort_keys=False, allow_unicode=True), encoding="utf-8")

    root = train_root()
    root.mkdir(parents=True, exist_ok=True)
    shutil.copy2(original_yaml, root / "data.yaml")
    split = {
        "tag": tag(),
        "dataset": "Roboflow construction-site-safety v28 (CC BY 4.0)",
        "seed": SEED,
        "train": split_entries(train_images),
        "val": split_entries(valid_images),
    }
    write_json(root / "split.json", split)

    train_distribution = _distribution(train_images, destination / "train" / "labels", all_ids)
    val_distribution = _distribution(valid_images, destination / "valid" / "labels", all_ids)
    lines = [
        "# DATA-CARD · SiteGate",
        "",
        "- Source: Roboflow `construction-site-safety` version 28, CC BY 4.0.",
        "- Training: 2,605 images from the `train` split.",
        "- Validation: 114 images from the `valid` split.",
        "- Test split: excluded from the copied training data and from `data.yaml` used by Ultralytics.",
        "- Classes are kept in the original `data.yaml` order; required SiteGate classes were verified by name.",
        "",
        "| Split | Class | Image count | Box count |",
        "|---|---|---:|---:|",
    ]
    for split_name, distribution in (("train", train_distribution), ("valid", val_distribution)):
        for name in names:
            item = distribution.get(name, {"images": 0, "instances": 0})
            lines.append(f"| {split_name} | {name} | {item['images']} | {item['instances']} |")
    (root / "DATA-CARD.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {"train": train_count, "valid": valid_count, "data_yaml": str(train_yaml_path), "names": names}


def _png_chunk(kind: bytes, data: bytes) -> bytes:
    payload = kind + data
    return struct.pack(">I", len(data)) + payload + struct.pack(">I", zlib.crc32(payload) & 0xFFFFFFFF)


def _draw_line(pixels: bytearray, width: int, height: int, a: tuple[int, int], b: tuple[int, int], color: tuple[int, int, int]) -> None:
    x0, y0 = a
    x1, y1 = b
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    error = dx + dy
    while True:
        if 0 <= x0 < width and 0 <= y0 < height:
            offset = (y0 * width + x0) * 3
            pixels[offset : offset + 3] = bytes(color)
        if x0 == x1 and y0 == y1:
            break
        twice = 2 * error
        if twice >= dy:
            error += dy
            x0 += sx
        if twice <= dx:
            error += dx
            y0 += sy


def _read_series(path: Path, field: str) -> list[float]:
    if not path.exists():
        return []
    values: list[float] = []
    with path.open(newline="", encoding="utf-8") as stream:
        for row in csv.DictReader(stream):
            try:
                value = float(row[field])
                if math.isfinite(value):
                    values.append(value)
            except (KeyError, TypeError, ValueError):
                pass
    return values


def create_curves_png(path: Path, train_log: Path | None = None, val_log: Path | None = None) -> None:
    """Render a small dependency-free PNG from the two CSV logs."""
    train_log = train_log or train_root() / "train-log.csv"
    val_log = val_log or train_root() / "val-log.csv"
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        def csv_rows(csv_path: Path) -> list[dict[str, str]]:
            if not csv_path.exists():
                return []
            with csv_path.open(newline="", encoding="utf-8") as stream:
                return list(csv.DictReader(stream))

        train_rows = csv_rows(train_log)
        validation_rows = csv_rows(val_log)
        figure, axes = plt.subplots(3, 1, figsize=(10, 7), sharex=False)
        if train_rows:
            axes[0].plot([int(row["step"]) for row in train_rows], [float(row["train_loss"]) for row in train_rows], color="#2563eb", linewidth=0.9)
        axes[0].set_title("Train loss per optimizer step")
        axes[0].set_ylabel("loss")
        axes[0].grid(alpha=0.25)
        if validation_rows:
            epochs = [int(row["epoch"]) for row in validation_rows]
            axes[1].plot(epochs, [float(row["val_loss"]) for row in validation_rows], color="#dc2626", marker="o", label="validation loss")
            axes[2].plot(epochs, [float(row["val_metric"]) for row in validation_rows], color="#16a34a", marker="o", label="mAP50")
        axes[1].set_title("Validation loss per epoch")
        axes[1].set_ylabel("loss")
        axes[2].set_title("Validation mAP50 per epoch")
        axes[2].set_ylabel("mAP50")
        axes[2].set_xlabel("epoch")
        for axis in axes[1:]:
            axis.grid(alpha=0.25)
        figure.tight_layout()
        path.parent.mkdir(parents=True, exist_ok=True)
        figure.savefig(path, dpi=120)
        plt.close(figure)
        return
    except ImportError:
        pass

    width, height = 1000, 600
    pixels = bytearray([250, 251, 253] * width * height)
    colors = ((36, 99, 235), (220, 38, 38), (22, 163, 74))
    series = [
        _read_series(train_log, "train_loss"),
        _read_series(val_log, "val_loss"),
        _read_series(val_log, "val_metric"),
    ]
    panel_top = [25, 220, 415]
    for panel, values, color in zip(panel_top, series, colors):
        top, bottom, left, right = panel, panel + 150, 70, 970
        for x in range(left, right + 1, 100):
            _draw_line(pixels, width, height, (x, top), (x, bottom), (230, 234, 240))
        for y in range(top, bottom + 1, 30):
            _draw_line(pixels, width, height, (left, y), (right, y), (230, 234, 240))
        _draw_line(pixels, width, height, (left, top), (left, bottom), (100, 116, 139))
        _draw_line(pixels, width, height, (left, bottom), (right, bottom), (100, 116, 139))
        if values:
            lo, hi = min(values), max(values)
            if hi - lo < 1e-12:
                hi = lo + 1.0
            points = []
            for index, value in enumerate(values):
                x = left + round(index * (right - left) / max(1, len(values) - 1))
                y = bottom - round((value - lo) * (bottom - top) / (hi - lo))
                points.append((x, y))
            for first, second in zip(points, points[1:]):
                _draw_line(pixels, width, height, first, second, color)

    raw = b"".join(b"\0" + bytes(pixels[y * width * 3 : (y + 1) * width * 3]) for y in range(height))
    png = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0))
    png += _png_chunk(b"IDAT", zlib.compress(raw, 7)) + _png_chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def _count_completed_epochs(path: Path) -> int:
    if not path.exists():
        return 0
    with path.open(newline="", encoding="utf-8") as stream:
        return sum(1 for _ in csv.DictReader(stream))


def _seed_everything() -> None:
    os.environ["PYTHONHASHSEED"] = str(SEED)
    random.seed(SEED)
    try:
        import numpy as np
        import torch

        np.random.seed(SEED)
        torch.manual_seed(SEED)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(SEED)
    except ImportError as error:
        raise RuntimeError("training requires NumPy and PyTorch from the Modal image") from error


def _stage_initial_weights() -> Path:
    base_candidates = [BASE_WEIGHTS, Path.cwd() / "yolo11s.pt", Path("/opt/weights/yolo11s.pt")]
    amp_candidates = [AMP_WEIGHTS, Path.cwd() / "yolo11n.pt", Path("/opt/weights/yolo11n.pt")]
    base = next((candidate.resolve() for candidate in base_candidates if candidate.is_file()), None)
    amp = next((candidate.resolve() for candidate in amp_candidates if candidate.is_file()), None)
    if base is None:
        raise FileNotFoundError("yolo11s.pt must be present at /opt/weights/yolo11s.pt before the train phase")
    if amp is None:
        raise FileNotFoundError("yolo11n.pt must be present at /opt/weights/yolo11n.pt for Ultralytics AMP checks")
    # Ultralytics' AMP check opens yolo11n.pt by its relative filename. Stage
    # both prebuilt assets into cwd so the training phase never downloads weights.
    for name, source in (("yolo11s.pt", base), ("yolo11n.pt", amp)):
        target = Path.cwd() / name
        if source != target.resolve():
            shutil.copy2(source, target)
    return (Path.cwd() / "yolo11s.pt").resolve()


def _run_ultralytics(data_yaml: Path, base_weights: Path, device: str, batch: int, epochs: int, img_size: int) -> None:
    from ultralytics import YOLO
    from sitegate_trainer import SiteGateTrainer

    run_root = Path(os.environ.get("HW_RUNS", "/root/runs"))
    os.environ["PYTHONPATH"] = os.pathsep.join([str(TRAIN_DIR), str(AI_ROOT), os.environ.get("PYTHONPATH", "")]).rstrip(os.pathsep)
    YOLO(str(base_weights)).train(
        trainer=SiteGateTrainer,
        data=str(data_yaml),
        epochs=epochs,
        imgsz=img_size,
        batch=batch,
        device=device,
        optimizer="SGD",
        lr0=0.01,
        lrf=0.01,
        momentum=0.937,
        weight_decay=0.0005,
        warmup_epochs=3,
        cos_lr=False,
        close_mosaic=10,
        patience=80,
        seed=SEED,
        deterministic=True,
        amp=True,
        workers=6,
        cache=False,
        plots=False,
        val=True,
        save=True,
        save_period=-1,
        project=str(run_root),
        name="sitegate",
        exist_ok=True,
        nbs=64,
    )


def train_model(data_yaml: Path, valid_images: Path) -> dict[str, Any]:
    try:
        import torch
        from ultralytics import __version__ as ultralytics_version
    except ImportError as error:
        raise RuntimeError("training requires torch and ultralytics==8.3.253") from error
    if ultralytics_version != "8.3.253":
        raise RuntimeError(f"expected ultralytics==8.3.253, found {ultralytics_version}")
    if not torch.cuda.is_available():
        raise RuntimeError("GPU training requires CUDA; use --smoke-test for the CPU smoke path")

    _seed_everything()
    base_weights = _stage_initial_weights()
    root = train_root()
    (root / "weights").mkdir(parents=True, exist_ok=True)
    for name in ("best.pt", "last.pt", "baseline.pt"):
        stale_weight = root / "weights" / name
        if stale_weight.exists():
            stale_weight.unlink()
    for name in ("train-config.json", "model-card.json", "curves.png"):
        stale_artifact = root / name
        if stale_artifact.exists():
            stale_artifact.unlink()
    os.environ.pop("HW_DDP_FALLBACK", None)
    run_root = Path(os.environ.get("HW_RUNS", "/root/runs"))
    run_dir = run_root / "sitegate"
    if run_dir.exists():
        shutil.rmtree(run_dir)
    _write_csv_header(root / "train-log.csv", TRAIN_CSV_HEADER)
    _write_csv_header(root / "val-log.csv", VAL_CSV_HEADER)
    start = time.time()
    os.environ["HW_TRAIN_T0"] = str(start)
    os.environ["HW_ACCUMULATE"] = "1"
    output_yaml = data_yaml.resolve()

    try:
        _run_ultralytics(output_yaml, base_weights, "0,1", 64, 80, IMAGE_SIZE)
    except Exception as ddp_error:
        # The approved recipe only permits one retry when DDP fails before the
        # first completed epoch. The same container and original phase timer stay active.
        completed = _count_completed_epochs(root / "val-log.csv")
        if completed >= 1:
            raise RuntimeError("DDP failed after the first completed epoch; refusing to restart training") from ddp_error
        if torch.cuda.device_count() < 2:
            raise RuntimeError("DDP failed before epoch 1 and the one-GPU fallback is unavailable") from ddp_error
        if run_dir.exists():
            shutil.rmtree(run_dir)
        _write_csv_header(root / "train-log.csv", TRAIN_CSV_HEADER)
        _write_csv_header(root / "val-log.csv", VAL_CSV_HEADER)
        os.environ["HW_ACCUMULATE"] = "2"
        os.environ["HW_DDP_FALLBACK"] = f"ddp_failed: {type(ddp_error).__name__}: {ddp_error}"
        _run_ultralytics(output_yaml, base_weights, "0", 32, 40, IMAGE_SIZE)

    run_weights = Path(os.environ.get("HW_RUNS", "/root/runs")) / "sitegate" / "weights"
    for name in ("best.pt", "last.pt"):
        if not (run_weights / name).is_file():
            raise FileNotFoundError(f"training did not produce {run_weights / name}")
    baseline_path = root / "weights" / "baseline.pt"
    if not baseline_path.is_file():
        raise FileNotFoundError("baseline.pt was not captured at the end of epoch 3")

    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    eval_dir = AI_ROOT / "eval"
    if str(eval_dir) not in sys.path:
        sys.path.insert(0, str(eval_dir))
    import evaluate

    selection = evaluate.select_validation_checkpoint(
        best_path=run_weights / "best.pt",
        last_path=run_weights / "last.pt",
        valid_images=valid_images,
        data_root=valid_images.parent.parent,
        output_config=root / "train-config.json",
        base_weights=base_weights,
        train_started=start,
    )
    selected_from = selection["selected_from"]
    shutil.copy2(run_weights / f"{selected_from}", root / "weights" / "best.pt")
    shutil.copy2(run_weights / "last.pt", root / "weights" / "last.pt")

    elapsed = time.time() - start
    with (root / "train-log.csv").open(newline="", encoding="utf-8") as stream:
        train_rows = list(csv.DictReader(stream))
    epochs_done = _count_completed_epochs(root / "val-log.csv")
    create_curves_png(root / "curves.png")
    files = []
    for name in ("best.pt", "baseline.pt"):
        path = root / "weights" / name
        files.append({"name": name, "sha256": sha256_file(path), "bytes": path.stat().st_size})
    best_epoch = 0
    with (root / "val-log.csv").open(newline="", encoding="utf-8") as stream:
        val_rows = list(csv.DictReader(stream))
    if val_rows:
        best_epoch = int(max(val_rows, key=lambda row: float(row["val_metric"] or 0))["epoch"])
    config_path = root / "train-config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config.update(
        {
            "tag": tag(),
            "base_model": "yolo11s.pt",
            "base_model_sha256": sha256_file(base_weights),
            "method": "finetune",
            "seed": SEED,
            "seed_formula": "int(sha256('c3bv3nk7zkzm')[:8], 16)",
            "epochs": epochs_done,
            "epochs_planned": 40 if os.environ.get("HW_DDP_FALLBACK") else 80,
            "batch_size": 32 if os.environ.get("HW_DDP_FALLBACK") else 64,
            "batch_per_gpu": 32,
            "learning_rate": 0.01,
            "optimizer": "SGD",
            "lr_schedule": "linear, lrf=0.01, warmup_epochs=3",
            "image_size": IMAGE_SIZE,
            "gpus": 1 if os.environ.get("HW_DDP_FALLBACK") else 2,
            "ddp": not bool(os.environ.get("HW_DDP_FALLBACK")),
            "device": "1 x NVIDIA A10G 24GB (DDP fallback)" if os.environ.get("HW_DDP_FALLBACK") else "2 x NVIDIA A10G 24GB (Modal A10G:2)",
            "baseline_checkpoint": "baseline.pt (end of epoch 3)",
            "baseline_epoch": 3,
            "close_mosaic": 10,
            "deterministic": True,
            "time_guard_min": 52,
            "train_seconds": round(elapsed, 3),
            "total_optimizer_steps": len(train_rows),
            "ultralytics_version": ultralytics_version,
            "splits_used": {"train": "train (2,605)", "val": "valid (114)", "test": "not used"},
        }
    )
    if os.environ.get("HW_DDP_FALLBACK"):
        config["fallback"] = os.environ["HW_DDP_FALLBACK"]
    write_json(config_path, config)
    write_json(root / "model-card.json", {"tag": tag(), "base_model": "yolo11s.pt", "train_seconds": round(elapsed, 3), "best_epoch": best_epoch, "files": files})
    return {"epochs": epochs_done, "optimizer_steps": len(train_rows), "train_seconds": round(elapsed, 3), "selected_from": selected_from, "conf_threshold": selection["conf_threshold"]}


def cpu_smoke_test() -> None:
    """Exercise the CPU-only data, prediction schema, and PNG code paths."""
    from common import answer_from_boxes, prediction_payload, status_from_answer, validate_prediction_row

    boxes = [
        {"cls": "Person", "conf": 0.99, "xyxy": [1, 2, 50, 80]},
        {"cls": "NO-Hardhat", "conf": 0.35, "xyxy": [5, 6, 25, 30]},
        {"cls": "NO-Mask", "conf": 0.09, "xyxy": [8, 9, 19, 22]},
    ]
    raw, answer = prediction_payload(boxes, 0.35)
    assert answer == {"P": 1, "NH": 1, "NM": 0, "NV": 0}
    assert len(raw["boxes"]) == 2 and raw["imgsz"] == IMAGE_SIZE
    assert status_from_answer(answer) == "ALERT"
    assert answer_from_boxes(raw["boxes"], 0.10) == {"P": 1, "NH": 1, "NM": 0, "NV": 0}
    row = {"tag": TAG, "id": "smoke", "model": "trained", "request_id": "0" * 32, "x_upstream": "local-validation", "t_send": utc_now(), "t_recv": utc_now(), "status": 200, "raw": raw, "answer": answer, "truth": {"P": 1, "NH": 1, "NM": 0, "NV": 0}, "error": None}
    validate_prediction_row(row, include_truth=True)
    smoke_dir = Path(__file__).resolve().parent / ".cpu-smoke"
    smoke_dir.mkdir(exist_ok=True)
    try:
        source = smoke_dir / "train-log.csv"
        with source.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.writer(stream)
            writer.writerow(TRAIN_CSV_HEADER)
            writer.writerow([TAG, utc_now(), 1, 1, 1.0, 0.01, 0])
        val = smoke_dir / "val-log.csv"
        with val.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.writer(stream)
            writer.writerow(VAL_CSV_HEADER)
            writer.writerow([TAG, utc_now(), 1, 1, 0.8, 0.5])
        curves = smoke_dir / "curves.png"
        create_curves_png(curves, source, val)
        assert curves.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    finally:
        shutil.rmtree(smoke_dir)
    print("CPU smoke test passed: answer conversion, rules, prediction schema, and curves PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("setup", "train"), nargs="?", default="train")
    parser.add_argument("--dataset", type=Path, default=Path(os.environ.get("HW_DATASET", "/data/sitegate")))
    parser.add_argument("--data-dir", type=Path, default=Path(os.environ.get("HW_DATA_DIR", "/root/data/sitegate")))
    parser.add_argument("--smoke-test", action="store_true", help="run dependency-free CPU smoke checks")
    args = parser.parse_args()
    if args.smoke_test:
        cpu_smoke_test()
        return
    if args.command == "setup":
        print(json.dumps(prepare_dataset(args.dataset, args.data_dir), indent=2))
        return
    train_yaml = args.data_dir / "data.yaml"
    if not train_yaml.is_file():
        raise SystemExit(f"training dataset is not prepared; run setup first: {train_yaml}")
    summary = train_model(train_yaml, args.data_dir / "valid" / "images")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()

