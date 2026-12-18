#!/usr/bin/env python3
"""Export fine-tuned YOLO11s best.pt to ONNX or TensorRT FP16 engine for low-latency production serving."""
import argparse
from ultralytics import YOLO

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", required=True, help="Path to best.pt")
    ap.add_argument("--format", default="engine", choices=["engine", "onnx"])
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--half", action="store_true", default=True)
    args = ap.parse_args()
    model = YOLO(args.weights)
    out = model.export(format=args.format, imgsz=args.imgsz, half=args.half, simplify=True, dynamic=False)
    print(f"[OK] Exported production artifact -> {out}")

if __name__ == "__main__":
    main()
