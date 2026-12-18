"""Universal Track A YOLO11s Multi-GPU DDP Trainer + Before/After Benchmark on Modal (2x NVIDIA L4).

Automatically runs:
  1. BEFORE (Baseline) validation on val set -> baseline_metrics.json
  2. Multi-GPU DDP Training (2x NVIDIA L4, device=[0,1], <= 55 min)
  3. AFTER (Trained best.pt) validation on val set -> trained_metrics.json
  4. Side-by-side comparison report -> before_after_report.md & before_after.json

Usage:
    modal volume put hw-data /path/to/dataset_yolo /track_a
    modal run --detach modal_train_track_a.py --data-yaml /data/track_a/data.yaml --epochs 30 --name roadcount
    modal volume get hw-results track_a_train ./hw/results/train/
"""
import modal

N_GPUS = 2

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install("ultralytics", "torch", "torchvision", "pyyaml")
)

data_vol = modal.Volume.from_name("hw-data", create_if_missing=True)
results_vol = modal.Volume.from_name("hw-results", create_if_missing=True)
app = modal.App("cwn-id15-track-a-2gpu", image=image)


@app.function(
    gpu=f"L4:{N_GPUS}",
    volumes={"/data": data_vol, "/results": results_vol},
    timeout=65 * 60,  # <= 60 min training budget
)
def train_and_compare_2gpu(
    data_yaml: str,
    epochs: int = 30,
    imgsz: int = 640,
    batch: int = 32,
    name: str = "exp",
    seed: int = 42,
):
    import json
    import os
    import shutil
    import time
    from ultralytics import YOLO  # pyrefly: ignore[missing-import]  # installed only in the Modal image

    t0 = time.time()
    out_root = "/results/track_a_train"
    exp_dir = os.path.join(out_root, name)
    os.makedirs(exp_dir, exist_ok=True)

    def extract_metrics(val_res):
        box = val_res.box
        return {
            "precision": round(float(box.mp), 4),
            "recall": round(float(box.mr), 4),
            "mAP50": round(float(box.map50), 4),
            "mAP50_95": round(float(box.map), 4),
        }

    # 1. BEFORE (Baseline pretrained yolo11s.pt)
    print("[1/3] Evaluating BASELINE (before training)...", flush=True)
    base_model = YOLO("yolo11s.pt")
    try:
        base_val = base_model.val(data=data_yaml, imgsz=imgsz, device=0, verbose=False)
        before = extract_metrics(base_val)
    except Exception as e:
        before = {"precision": 0.0, "recall": 0.0, "mAP50": 0.0, "mAP50_95": 0.0, "note": str(e)}
    with open(os.path.join(exp_dir, "baseline_metrics.json"), "w") as f:
        json.dump(before, f, indent=2)

    # 2. Multi-GPU DDP Training (2x NVIDIA L4: device=[0, 1]) with save_period=3 for epoch-3 baseline.pt
    print(f"[2/3] Training YOLO11s on {N_GPUS}x NVIDIA L4 (DDP device=[0,1]) for {epochs} epochs (seed={seed})...", flush=True)
    train_model = YOLO("yolo11s.pt")
    train_model.train(
        data=data_yaml,
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        device=[0, 1],
        workers=8,
        seed=seed,
        save_period=3,
        project=out_root,
        name=name,
        exist_ok=True,
    )
    ep3 = os.path.join(exp_dir, "weights/epoch3.pt")
    baseline_pt = os.path.join(exp_dir, "weights/baseline.pt")
    if os.path.exists(ep3):
        shutil.copy2(ep3, baseline_pt)
        print(f"[OK] Saved epoch-3 baseline checkpoint -> {baseline_pt}", flush=True)

    # 3. AFTER (Trained best.pt)
    print("[3/3] Evaluating TRAINED best.pt (after training)...", flush=True)
    best_pt = os.path.join(exp_dir, "weights/best.pt")
    ft_model = YOLO(best_pt)
    ft_val = ft_model.val(data=data_yaml, imgsz=imgsz, device=0, verbose=False)
    after = extract_metrics(ft_val)
    with open(os.path.join(exp_dir, "trained_metrics.json"), "w") as f:
        json.dump(after, f, indent=2)

    delta = {k: round(after[k] - before[k], 4) for k in ("precision", "recall", "mAP50", "mAP50_95")}
    comparison = {
        "name": name,
        "gpus": N_GPUS,
        "gpu_type": "NVIDIA L4 x2 (DDP device=[0,1])",
        "epochs": epochs,
        "elapsed_sec": round(time.time() - t0, 1),
        "before_baseline": before,
        "after_trained": after,
        "delta": delta,
        "weights": best_pt,
    }
    with open(os.path.join(exp_dir, "before_after.json"), "w") as f:
        json.dump(comparison, f, indent=2)

    md = (
        f"# Before vs After Training Report — {name} (2× NVIDIA L4 DDP)\n\n"
        f"- **GPUs:** 2× NVIDIA L4 (`device=[0, 1]`)\n"
        f"- **Epochs:** {epochs} · **Elapsed:** {comparison['elapsed_sec']}s\n\n"
        "| Metric | Before (Baseline `yolo11s.pt`) | After (Trained `best.pt`) | Improvement (Δ) |\n"
        "|---|---:|---:|---:|\n"
        f"| **mAP50** | `{before['mAP50']:.4f}` | **`{after['mAP50']:.4f}`** | **`{delta['mAP50']:+.4f}`** |\n"
        f"| **mAP50-95** | `{before['mAP50_95']:.4f}` | **`{after['mAP50_95']:.4f}`** | **`{delta['mAP50_95']:+.4f}`** |\n"
        f"| **Precision** | `{before['precision']:.4f}` | `{after['precision']:.4f}` | `{delta['precision']:+.4f}` |\n"
        f"| **Recall** | `{before['recall']:.4f}` | `{after['recall']:.4f}` | `{delta['recall']:+.4f}` |\n"
    )
    with open(os.path.join(exp_dir, "before_after_report.md"), "w") as f:
        f.write(md)

    results_vol.commit()
    return comparison


@app.local_entrypoint()
def main(
    data_yaml: str = "/data/sitegate/data_modal.yaml",
    epochs: int = 30,
    imgsz: int = 640,
    batch: int = 32,
    name: str = "sitegate_t0",
    seed: int = 42,
):
    res = train_and_compare_2gpu.remote(
        data_yaml=data_yaml, epochs=epochs, imgsz=imgsz, batch=batch, name=name, seed=seed
    )
    print("=== BEFORE vs AFTER (2x NVIDIA L4 DDP) ===")
    print("BEFORE (Baseline):", res["before_baseline"])
    print("AFTER  (Trained) :", res["after_trained"])
    print("DELTA  (Δ)       :", res["delta"])
