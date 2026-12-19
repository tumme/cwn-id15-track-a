"""Shared, dependency-light SiteGate model and file-format helpers."""

from __future__ import annotations

import hashlib
import json
import os
import csv
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

NONCE = "c3bv3nk7zkzm"
TAG = "hw-15a-c3bv3n"
SEED = int(hashlib.sha256(NONCE.encode("utf-8")).hexdigest()[:8], 16)
assert SEED == 2404432068

TARGET_CLASSES = ("Person", "NO-Hardhat", "NO-Mask", "NO-Safety Vest")
ANSWER_KEYS = {"Person": "P", "NO-Hardhat": "NH", "NO-Mask": "NM", "NO-Safety Vest": "NV"}
MIN_RAW_CONFIDENCE = 0.10
IMAGE_SIZE = 640


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def tag() -> str:
    return os.environ.get("HW_TAG", TAG)


def ordered_ids(ids: Sequence[str], order_path: Path | None = None) -> list[str]:
    """Return nonce ORDER, validating an optional ORDER file against its formula."""
    values = [str(item).strip() for item in ids]
    if not values or any(not item for item in values) or len(values) != len(set(values)):
        raise ValueError("manifest ids must be non-empty and unique")
    expected = sorted(values, key=lambda item: hashlib.sha256(f"{NONCE}:{item}".encode("utf-8")).hexdigest())
    if order_path is None or not order_path.is_file():
        return expected

    text = order_path.read_text(encoding="utf-8-sig")
    rows = [[cell.strip() for cell in row] for row in csv.reader(text.splitlines()) if row and any(cell.strip() for cell in row)]
    if not rows:
        raise ValueError("ORDER file is empty")
    header = [cell.casefold() for cell in rows[0]]
    if "id" in header:
        id_column = header.index("id")
        selected = [row[id_column] for row in rows[1:] if len(row) > id_column and row[id_column]]
    elif len(rows) == 1 and len(rows[0]) > 1:
        selected = rows[0]
    else:
        selected = [row[0] for row in rows if row and row[0]]
    if len(selected) != len(values) or len(set(selected)) != len(selected) or set(selected) != set(values):
        raise ValueError("ORDER must contain every manifest id exactly once")
    if selected != expected:
        raise ValueError("ORDER file does not match nonce-derived ORDER")
    return expected


def result_root() -> Path:
    return Path(os.environ.get("HW_RESULTS", str(Path.home() / "hw" / "results"))).expanduser()


def train_root() -> Path:
    return result_root() / "train"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(path)


def class_names(names: Any) -> list[str]:
    if isinstance(names, Mapping):
        try:
            return [str(names[key]) for key in sorted(names, key=lambda value: int(value))]
        except (TypeError, ValueError):
            return [str(value) for _, value in sorted(names.items(), key=lambda item: str(item[0]))]
    if isinstance(names, Sequence) and not isinstance(names, (str, bytes)):
        return [str(value) for value in names]
    raise ValueError("data.yaml must contain a names list or mapping")


def class_ids(names: Sequence[str]) -> dict[str, int]:
    by_lower = {name.strip().casefold(): index for index, name in enumerate(names)}
    missing = [name for name in TARGET_CLASSES if name.casefold() not in by_lower]
    if missing:
        raise ValueError(f"data.yaml is missing required classes: {', '.join(missing)}")
    return {name: by_lower[name.casefold()] for name in TARGET_CLASSES}


def answer_from_boxes(boxes: Iterable[Mapping[str, Any]], threshold: float) -> dict[str, int]:
    counts = {key: 0 for key in ("P", "NH", "NM", "NV")}
    for box in boxes:
        try:
            confidence = float(box["conf"])
        except (KeyError, TypeError, ValueError):
            continue
        key = ANSWER_KEYS.get(str(box.get("cls", "")))
        if key and confidence >= threshold:
            counts[key] = min(999, counts[key] + 1)
    return counts


def truth_from_yolo_label(label_path: Path, ids: Mapping[str, int]) -> dict[str, int]:
    inverse = {value: ANSWER_KEYS[name] for name, value in ids.items()}
    counts = {key: 0 for key in ("P", "NH", "NM", "NV")}
    if not label_path.exists():
        return counts
    with label_path.open(encoding="utf-8") as stream:
        for line_no, line in enumerate(stream, 1):
            parts = line.split()
            if not parts:
                continue
            try:
                class_id = int(float(parts[0]))
            except ValueError as error:
                raise ValueError(f"invalid class id in {label_path}:{line_no}") from error
            answer_key = inverse.get(class_id)
            if answer_key:
                counts[answer_key] = min(999, counts[answer_key] + 1)
    return counts


def status_from_answer(answer: Mapping[str, int]) -> str:
    people, hardhat, mask, vest = (int(answer.get(key, 0)) for key in ("P", "NH", "NM", "NV"))
    if people == 0 or people >= 16:
        return "INVALID"
    if hardhat >= 1 or mask >= 2 or (vest >= 1 and vest * 100 > 50 * people):
        return "ALERT"
    if mask == 1 or vest >= 1:
        return "WARN"
    return "OK"


def prediction_payload(
    boxes: Iterable[Mapping[str, Any]],
    threshold: float,
    imgsz: int = IMAGE_SIZE,
) -> tuple[dict[str, Any], dict[str, int]]:
    filtered = []
    for box in boxes:
        try:
            confidence = float(box["conf"])
            coords = [round(float(value), 2) for value in box["xyxy"]]
        except (KeyError, TypeError, ValueError):
            continue
        if confidence < MIN_RAW_CONFIDENCE:
            continue
        filtered.append({"cls": str(box["cls"]), "conf": round(confidence, 4), "xyxy": coords})
    return ({"boxes": filtered, "conf_threshold": float(threshold), "imgsz": int(imgsz)}, answer_from_boxes(filtered, threshold))


def result_to_boxes(result: Any, names: Any) -> list[dict[str, Any]]:
    """Convert an Ultralytics Results object to source-image pixel boxes."""
    if result is None or getattr(result, "boxes", None) is None:
        return []
    class_map = names if isinstance(names, Mapping) else {i: value for i, value in enumerate(names)}
    found: list[dict[str, Any]] = []
    for item in result.boxes:
        confidence = float(item.conf.item() if hasattr(item.conf, "item") else item.conf)
        if confidence < MIN_RAW_CONFIDENCE:
            continue
        class_value = item.cls.item() if hasattr(item.cls, "item") else item.cls
        class_name = class_map.get(int(class_value), str(class_value))
        coordinates = item.xyxy[0].tolist() if hasattr(item.xyxy[0], "tolist") else list(item.xyxy[0])
        found.append({"cls": str(class_name), "conf": confidence, "xyxy": coordinates})
    return found


def dataset_images(images_dir: Path) -> list[Path]:
    paths = [path for path in images_dir.rglob("*") if path.is_file() and path.suffix.casefold() in {".jpg", ".jpeg", ".png"}]
    return sorted(paths, key=lambda path: path.relative_to(images_dir).as_posix())


def label_for_image(image: Path, images_dir: Path, labels_dir: Path) -> Path:
    relative = image.relative_to(images_dir)
    return (labels_dir / relative).with_suffix(".txt")


def split_entries(images_dir: Path) -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    seen: set[str] = set()
    for image in dataset_images(images_dir):
        image_id = image.stem
        if image_id in seen:
            raise ValueError(f"duplicate image id in {images_dir}: {image_id}")
        seen.add(image_id)
        entries.append({"id": image_id, "sha256": sha256_file(image)})
    return entries


def write_jsonl_row(stream: Any, row: Mapping[str, Any]) -> None:
    stream.write(json.dumps(row, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n")


def validate_prediction_row(row: Mapping[str, Any], include_truth: bool = False) -> None:
    required = {"tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw", "answer", "error"}
    if include_truth:
        required.add("truth")
    missing = required - set(row)
    if missing:
        raise ValueError(f"prediction row missing fields: {sorted(missing)}")
    if row["model"] not in {"baseline", "trained"}:
        raise ValueError("model must be baseline or trained")
    if row["answer"] is not None:
        answer = row["answer"]
        if set(answer) != {"P", "NH", "NM", "NV"} or any(type(value) is not int or not 0 <= value <= 999 for value in answer.values()):
            raise ValueError("answer must have integer P/NH/NM/NV values in 0..999")
    if include_truth and not isinstance(row.get("truth"), Mapping):
        raise ValueError("validation truth must be an answer object")

