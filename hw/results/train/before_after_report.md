# Before vs After Training Report — sitegate_t0 (2× NVIDIA L4 DDP)

- **GPUs:** 2× NVIDIA L4 (`device=[0, 1]`)
- **Epochs:** 30 · **Elapsed:** 454.7s

| Metric | Before (Baseline `yolo11s.pt`) | After (Trained `best.pt`) | Improvement (Δ) |
|---|---:|---:|---:|
| **mAP50** | `0.0094` | **`0.8145`** | **`+0.8051`** |
| **mAP50-95** | `0.0065` | **`0.5272`** | **`+0.5207`** |
| **Precision** | `0.0138` | `0.9136` | `+0.8998` |
| **Recall** | `0.0716` | `0.7386` | `+0.6670` |
