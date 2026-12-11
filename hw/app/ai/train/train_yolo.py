#!/usr/bin/env python3
"""
Track A: YOLO11s Fine-tuning script (hw_checker K2 & K5 compliant).
- Uses SEED derived from NONCE (sha256[:8]).
- Hard wall-clock cap at MAX_TRAIN_MINUTES (default 55m < 60m K5 limit).
- Streams every step to train-log.csv and every epoch to val-log.csv in real time.
- Copies best.pt to ~/hw/results/train/weights/best.pt and writes train-config.json,
  model-card.json, and curves.png.
"""
import argparse
import csv
import hashlib
import json
import os
import random
import shutil
import subprocess
import time
from datetime import datetime, timezone

import numpy as np
import torch
from ultralytics import YOLO


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def gpu_mem_mb() -> int:
    try:
        out = subprocess.check_output(
            ["/usr/bin/nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
            text=True,
        )
        return int(float(out.strip().splitlines()[0]))
    except Exception:
        return 0


def compute_seed(nonce: str) -> int:
    return int(hashlib.sha256(nonce.encode()).hexdigest()[:8], 16)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nonce", required=True)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--data", required=True, help="Path to YOLO data.yaml")
    ap.add_argument("--out-dir", default=os.path.expanduser("~/hw/results/train"))
    ap.add_argument("--epochs", type=int, default=80)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--lr0", type=float, default=0.01)
    ap.add_argument("--conf-threshold", type=float, default=0.25)
    ap.add_argument("--device", default="0")
    ap.add_argument("--max-minutes", type=float, default=55.0)
    args = ap.parse_args()

    seed = compute_seed(args.nonce)
    random.seed(seed)
    np.random.seed(seed % (2**32 - 1))
    torch.manual_seed(seed % (2**31 - 1))
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed % (2**31 - 1))

    os.makedirs(args.out_dir, exist_ok=True)
    weights_dir = os.path.join(args.out_dir, "weights")
    os.makedirs(weights_dir, exist_ok=True)

    train_csv = os.path.join(args.out_dir, "train-log.csv")
    val_csv = os.path.join(args.out_dir, "val-log.csv")
    with open(train_csv, "w", newline="") as f:
        csv.writer(f).writerow(["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"])
    with open(val_csv, "w", newline="") as f:
        csv.writer(f).writerow(["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"])

    t_start = time.time()
    state = {"step": 0, "best_epoch": 0, "best_metric": -1.0}

    def on_train_batch_end(trainer):
        state["step"] += 1
        loss_val = float(trainer.tloss.sum().item()) if hasattr(trainer, "tloss") and trainer.tloss is not None else 0.0
        lr_val = float(trainer.optimizer.param_groups[0]["lr"]) if trainer.optimizer else args.lr0
        with open(train_csv, "a", newline="") as f:
            csv.writer(f).writerow([
                args.tag, utc_now(), state["step"], trainer.epoch + 1,
                f"{loss_val:.6f}", f"{lr_val:.8f}", gpu_mem_mb(),
            ])
        if (time.time() - t_start) >= args.max_minutes * 60.0:
            trainer.stop = True

    def on_fit_epoch_end(trainer):
        ep = trainer.epoch + 1
        metrics = getattr(trainer, "metrics", {}) or {}
        val_loss = sum(float(v) for k, v in metrics.items() if "val/" in k and "loss" in k)
        val_metric = float(metrics.get("metrics/mAP50(B)", 0.0))
        if val_metric > state["best_metric"]:
            state["best_metric"] = val_metric
            state["best_epoch"] = ep
        with open(val_csv, "a", newline="") as f:
            csv.writer(f).writerow([
                args.tag, utc_now(), ep, state["step"], f"{val_loss:.6f}", f"{val_metric:.6f}",
            ])
        if (time.time() - t_start) >= args.max_minutes * 60.0:
            trainer.stop = True

    model = YOLO("yolo11s.pt")
    model.add_callback("on_train_batch_end", on_train_batch_end)
    model.add_callback("on_fit_epoch_end", on_fit_epoch_end)

    model.train(
        data=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        lr0=args.lr0,
        seed=seed % (2**31 - 1),
        device=args.device,
        project=os.path.join(args.out_dir, "yolo_runs"),
        name="exp",
        exist_ok=True,
        verbose=True,
    )

    elapsed = round(time.time() - t_start, 2)
    best_src = os.path.join(args.out_dir, "yolo_runs", "exp", "weights", "best.pt")
    best_dst = os.path.join(weights_dir, "best.pt")
    if os.path.isfile(best_src):
        shutil.copy2(best_src, best_dst)

    # Write train-config.json
    cfg = {
        "tag": args.tag,
        "base_model": "yolo11s.pt",
        "method": "finetune",
        "seed": seed,
        "epochs": args.epochs,
        "batch_size": args.batch,
        "learning_rate": args.lr0,
        "image_size": args.imgsz,
        "gpus": 1,
        "conf_threshold": args.conf_threshold,
        "selected_checkpoint": f"best.pt (epoch {state['best_epoch']})",
    }
    with open(os.path.join(args.out_dir, "train-config.json"), "w") as f:
        json.dump(cfg, f, indent=2)

    # Write model-card.json
    files_meta = []
    if os.path.isfile(best_dst):
        files_meta.append({
            "name": "best.pt",
            "sha256": sha256_file(best_dst),
            "bytes": os.path.getsize(best_dst),
        })
    card = {
        "tag": args.tag,
        "base_model": "yolo11s.pt",
        "train_seconds": elapsed,
        "best_epoch": state["best_epoch"],
        "files": files_meta,
    }
    with open(os.path.join(args.out_dir, "model-card.json"), "w") as f:
        json.dump(card, f, indent=2)

    # Plot curves.png if matplotlib is available
    try:
        import matplotlib.pyplot as plt
        steps, tloss = [], []
        with open(train_csv) as f:
            for r in csv.DictReader(f):
                steps.append(int(r["step"]))
                tloss.append(float(r["train_loss"]))
        eps, vloss, vmet = [], [], []
        with open(val_csv) as f:
            for r in csv.DictReader(f):
                eps.append(int(r["epoch"]))
                vloss.append(float(r["val_loss"]))
                vmet.append(float(r["val_metric"]))
        fig, axes = plt.subplots(1, 2, figsize=(12, 4))
        axes[0].plot(steps, tloss, label="train_loss")
        axes[0].set_title("Train Loss (per step)")
        axes[0].legend()
        axes[1].plot(eps, vloss, label="val_loss")
        axes[1].plot(eps, vmet, label="val_mAP50")
        axes[1].set_title("Validation Loss & mAP50")
        axes[1].legend()
        fig.tight_layout()
        fig.savefig(os.path.join(args.out_dir, "curves.png"), dpi=120)
    except Exception as e:
        print(f"Warn: could not plot curves.png: {e}")

    print(f"Training complete in {elapsed}s -> {best_dst}")


if __name__ == "__main__":
    main()
