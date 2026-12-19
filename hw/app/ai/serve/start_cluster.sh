#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
export HW_RESULTS="${HW_RESULTS:-$HOME/hw/results}"
export MODEL_PATH="${MODEL_PATH:-$HW_RESULTS/train/weights/best.pt}"
export CONF_THRESHOLD="${CONF_THRESHOLD:-$(python -c 'import json,os; p=os.path.join(os.environ["HW_RESULTS"],"train","train-config.json"); print(json.load(open(p))["conf_threshold"])')}"
export MAX_BATCH="${MAX_BATCH:-32}"
export MAX_WAIT_MS="${MAX_WAIT_MS:-5}"

if [[ -z "${AI_API_KEY:-}" ]]; then
  echo "AI_API_KEY must be provided by the Modal secret" >&2
  exit 2
fi
if [[ ! -f "$MODEL_PATH" ]]; then
  echo "model checkpoint is missing: $MODEL_PATH" >&2
  exit 2
fi
if ! command -v nginx >/dev/null 2>&1; then
  echo "nginx is required in the serving image" >&2
  exit 2
fi
if ! command -v uvicorn >/dev/null 2>&1; then
  echo "uvicorn is required in the serving image" >&2
  exit 2
fi

mkdir -p "$HW_RESULTS/serving"
cd "$SCRIPT_DIR"
declare -a server_pids=()
nginx_pid=""

stop_all() {
  local pid
  for pid in "${server_pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  if [[ -n "$nginx_pid" ]]; then kill "$nginx_pid" 2>/dev/null || true; fi
  wait 2>/dev/null || true
}
trap stop_all EXIT INT TERM

start_worker() {
  local gpu="$1" port="$2"
  env -u AI_API_KEY CUDA_VISIBLE_DEVICES="$gpu" MODEL_PATH="$MODEL_PATH" CONF_THRESHOLD="$CONF_THRESHOLD" PORT="$port" \
    SERVER_NAME="gpu${gpu}-${port}" uvicorn server:app --host 127.0.0.1 --port "$port" --workers 1 --timeout-keep-alive 75 \
    >>"$HW_RESULTS/serving/server_${port}.log" 2>&1 &
  server_pids+=("$!")
}

for port in 8101 8102 8103 8104; do start_worker 0 "$port"; done
for port in 8201 8202 8203 8204; do start_worker 1 "$port"; done

for port in 8101 8102 8103 8104 8201 8202 8203 8204; do
  ready=0
  for _ in $(seq 1 180); do
    if curl --silent --fail "http://127.0.0.1:${port}/health" >/dev/null; then ready=1; break; fi
    sleep 1
  done
  if [[ "$ready" != 1 ]]; then
    echo "model worker on port $port did not become healthy" >&2
    exit 1
  fi
done

nginx_config="$(mktemp /tmp/sitegate-nginx.XXXXXX.conf)"
envsubst '${AI_API_KEY} ${HW_RESULTS}' < "$SCRIPT_DIR/nginx.conf.template" > "$nginx_config"
nginx -t -c "$nginx_config"
nginx -c "$nginx_config" -g 'daemon off;' >>"$HW_RESULTS/serving/nginx_stdout.log" 2>&1 &
nginx_pid="$!"

for _ in $(seq 1 30); do
  if curl --silent --fail http://127.0.0.1:8080/lb/health >/dev/null; then break; fi
  if ! kill -0 "$nginx_pid" 2>/dev/null; then
    echo "nginx exited during startup" >&2
    exit 1
  fi
  sleep 1
done
wait "$nginx_pid"

