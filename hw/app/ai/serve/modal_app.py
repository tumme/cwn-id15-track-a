"""Track A GPU serving on Modal (2x NVIDIA L4): NGINX :8080 -> 8 FastAPI workers (8101-8104 GPU0, 8201-8204 GPU1).

Reuses launch_2gpu.sh + nginx.conf + server.py unchanged; this file only provides the GPU box.

Setup (once):
    modal secret create hw-api-key AI_API_KEY=<real key>
Deploy:
    modal deploy hw/app/ai/serve/modal_app.py
    # env overrides: MODEL_NAME=sitegate_t0 SERVE_MODE=c3 MAX_BATCH=32 modal deploy ...
Then in hw/app/.env:
    AI_MODE=gpu
    AI_BASE_URL=https://<workspace>--cwn-id15-track-a-serve-serve.modal.run   (printed by deploy)
    AI_API_KEY=<same real key>
    VAST_INSTANCE_ID=<MODAL_TASK_ID printed in `modal app logs cwn-id15-track-a-serve`>
Fetch logs:
    modal volume get hw-results serving ./hw/results/serving/
Stop (billing!):
    modal app stop cwn-id15-track-a-serve
"""
import os

import modal

SERVE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_NAME = os.environ.get("MODEL_NAME", "sitegate_t0")  # experiment name used in modal_train.py
SERVE_MODE = os.environ.get("SERVE_MODE", "c3")  # c1 / c2 / c3, same as launch_2gpu.sh
MAX_BATCH = os.environ.get("MAX_BATCH", "32")
WORKER_PORTS = {"c1": [8101], "c2": [8101]}.get(SERVE_MODE, [8101, 8102, 8103, 8104, 8201, 8202, 8203, 8204])

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "nginx", "procps")
    .pip_install("ultralytics", "torch", "torchvision", "fastapi", "uvicorn", "pillow")
    .env({"MODEL_NAME": MODEL_NAME, "SERVE_MODE": SERVE_MODE, "MAX_BATCH": MAX_BATCH})
    .add_local_dir(SERVE_DIR, "/root/serve")
)

results_vol = modal.Volume.from_name("hw-results", create_if_missing=True)
app = modal.App("cwn-id15-track-a-serve", image=image)


@app.function(
    gpu="L4:2",
    volumes={"/results": results_vol},
    secrets=[modal.Secret.from_name("hw-api-key")],
    min_containers=1,  # no cold start during load tests (p95 <= 500 ms)
    max_containers=1,  # one node = one NGINX, so least_conn/X-Upstream behave as on a single rented box
    timeout=24 * 60 * 60,
)
@modal.concurrent(max_inputs=1000)
@modal.web_server(8080, startup_timeout=600)
def serve():
    import subprocess
    import time
    import urllib.request

    # nginx.conf + server.py expect ~/hw/results; point it at the volume so logs survive the container
    os.makedirs("/root/hw", exist_ok=True)
    if not os.path.exists("/root/hw/results"):
        os.symlink("/results", "/root/hw/results")
    os.makedirs("/results/serving", exist_ok=True)

    model_path = f"/results/track_a_train/{MODEL_NAME}/weights/best.pt"
    if not os.path.exists(model_path):
        raise RuntimeError(f"weights not found: {model_path} (run modal_train.py first or set MODEL_NAME)")

    subprocess.run(
        ["bash", "/root/serve/launch_2gpu.sh", SERVE_MODE],
        check=True,
        env={**os.environ, "MODEL_PATH": model_path, "MAX_BATCH": MAX_BATCH},
    )

    # Open 8080 only after every worker answers, otherwise the first requests get 502
    deadline = time.time() + 540
    pending = set(WORKER_PORTS)
    while pending:
        if time.time() > deadline:
            raise RuntimeError(f"workers not healthy: {sorted(pending)} (see /tmp/yolo_<port>.log)")
        for p in list(pending):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{p}/health", timeout=2)
                pending.discard(p)
            except OSError:
                pass
        time.sleep(2)

    with open("/root/serve/nginx.conf") as f:
        conf = f.read().replace("YOUR_API_KEY", os.environ["AI_API_KEY"])
    if SERVE_MODE != "c3":  # c1/c2 run only port 8101; drop the other upstreams so NGINX doesn't fail over to nothing
        conf = "\n".join(l for l in conf.splitlines() if "server 127.0.0.1:8" not in l or ":8101 " in l)
    with open("/tmp/nginx.conf", "w") as f:
        f.write(conf)
    subprocess.run(["nginx", "-t", "-c", "/tmp/nginx.conf"], check=True)
    subprocess.run(["nginx", "-c", "/tmp/nginx.conf"], check=True)  # daemonizes; container keeps running
    print(f"[serve] ready mode={SERVE_MODE} model={model_path} MODAL_TASK_ID={os.environ.get('MODAL_TASK_ID')}", flush=True)
