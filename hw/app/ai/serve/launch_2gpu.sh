#!/usr/bin/env bash
# Launch Track A FastAPI micro-batching workers on 2 GPUs (GPU 0: 8101-8104, GPU 1: 8201-8204)
# Usage:
#   MODEL_PATH=~/hw/results/train/weights/best.pt MAX_BATCH=32 ./launch_2gpu.sh c3
#   MODEL_PATH=~/hw/results/train/weights/best.pt MAX_BATCH=1  ./launch_2gpu.sh c1
set -euo pipefail
MODE="${1:-c3}"
MODEL_PATH="${MODEL_PATH:-$HOME/hw/results/train/weights/best.pt}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

pkill -f "serve/server.py" || true
sleep 1

if [ "$MODE" = "c1" ]; then
  CUDA_VISIBLE_DEVICES=0 PORT=8101 MAX_BATCH=1 MODEL_PATH="$MODEL_PATH" \
    nohup python3 "$SCRIPT_DIR/server.py" > /tmp/yolo_8101.log 2>&1 &
elif [ "$MODE" = "c2" ]; then
  CUDA_VISIBLE_DEVICES=0 PORT=8101 MAX_BATCH="${MAX_BATCH:-32}" MODEL_PATH="$MODEL_PATH" \
    nohup python3 "$SCRIPT_DIR/server.py" > /tmp/yolo_8101.log 2>&1 &
else
  for p in 8101 8102 8103 8104; do
    CUDA_VISIBLE_DEVICES=0 PORT=$p MAX_BATCH="${MAX_BATCH:-32}" MODEL_PATH="$MODEL_PATH" \
      nohup python3 "$SCRIPT_DIR/server.py" > "/tmp/yolo_${p}.log" 2>&1 &
  done
  for p in 8201 8202 8203 8204; do
    CUDA_VISIBLE_DEVICES=1 PORT=$p MAX_BATCH="${MAX_BATCH:-32}" MODEL_PATH="$MODEL_PATH" \
      nohup python3 "$SCRIPT_DIR/server.py" > "/tmp/yolo_${p}.log" 2>&1 &
  done
fi

echo "Started Track A workers in mode=$MODE (MODEL_PATH=$MODEL_PATH)"
