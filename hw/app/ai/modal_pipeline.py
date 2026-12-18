"""Track A (SiteGate) end-to-end GPU run on Modal, in ONE 2x A10G container, with the course recorder.

Phases written to ~/hw/PHASE (recorder.py logs every change and pushes evidence-live):
  setup -> train -> eval -> serve -> load -> failover -> teardown
Results are written to ~/hw/results while running (symlinked onto the hw-results volume under run15a/).
The local driver (run_modal_pipeline.py) talks to this container through the modal.Dict CTL:
  container sets  status=serve_ready + url   -> local records gpu-e2e.gif, then sets go_load=1
  container sets  status=c3 / failover(+t0)  -> local records gpu-load.gif / gpu-failover.gif
Usage (detached):  modal run --detach hw/app/ai/modal_pipeline.py [--epochs 30] [--dry-run]
"""
import os

import modal

AI_DIR = os.path.dirname(os.path.abspath(__file__))
HW_APP = os.path.dirname(AI_DIR)
KIT = os.environ.get("T0_KIT", "/Users/admin/Labs/05_Final_Homework/t0_kit")
NONCE = "c3bv3nk7zkzm"
EXAMINEE = "15a"
TAG = "hw-15a-c3bv3n"
REPO = "tumme/cwn-id15-track-a"
RUN = "run15a"

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "nginx", "procps", "psmisc", "git", "ffmpeg", "unzip", "lsof", "fonts-dejavu-core")
    .pip_install("ultralytics", "torch", "torchvision", "fastapi", "uvicorn", "pillow", "matplotlib", "pandas")
    .add_local_dir(AI_DIR, "/root/ai", ignore=["__pycache__"])
    .add_local_dir(os.path.join(HW_APP, "dashboard"), "/root/dashboard", ignore=["__pycache__"])
    .add_local_file(os.path.join(KIT, "recorder.py"), "/root/recorder.py")
    .add_local_file(os.path.join(KIT, "hidden_eval", "hidden_eval_p07_sitegate.zip"), "/root/hidden_eval.zip")
)
data_vol = modal.Volume.from_name("hw-data")
results_vol = modal.Volume.from_name("hw-results", create_if_missing=True)
CTL = modal.Dict.from_name("hw15a-ctl", create_if_missing=True)
app = modal.App("cwn-id15-track-a-pipeline", image=image)

WORKERS = {"c1": [8101], "c2": [8101], "c3": [8101, 8102, 8103, 8104, 8201, 8202, 8203, 8204]}


@app.function(gpu="A10G:2", cpu=16, memory=32768, timeout=5 * 60 * 60,
              volumes={"/data": data_vol, "/vol": results_vol},
              secrets=[modal.Secret.from_name("hw-api-key"), modal.Secret.from_name("hw-gh-15a")])
def run_all(epochs: int = 30, dry_run: bool = False, serve_wait_s: int = 1800, api_key: str = ""):
    import csv, glob, hashlib, json, shutil, signal, subprocess, sys, threading, time, urllib.request
    from datetime import datetime, timezone

    def utc():
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

    def say(msg):
        print(f"{utc()} [pipeline] {msg}", flush=True)

    def status(s, **kw):
        CTL["status"] = s
        for k, v in kw.items():
            CTL[k] = v
        say(f"status={s} {kw if kw else ''}")

    HOME = "/root"
    HW = f"{HOME}/hw"
    RES = f"{HW}/results"
    PHASE = f"{HW}/PHASE"
    EVI = f"{HOME}/evidence"
    LIVE = f"{EVI}/evidence/live"
    FRAMES = f"{LIVE}/timelapse/frames"
    task_id = os.environ.get("MODAL_TASK_ID", "")
    app_id = os.environ.get("MODAL_APP_ID", "")
    t_start = time.time()
    CTL.clear()
    status("setup", task_id=task_id, app_id=app_id)

    def phase(p):
        with open(PHASE, "w") as f:
            f.write(p + "\n")
        CTL["phase"] = p
        say(f"PHASE={p}")

    # results live on the volume so nothing is lost if the container dies
    vol_res = f"/vol/{RUN}/results"
    if os.path.exists(f"/vol/{RUN}"):
        shutil.rmtree(f"/vol/{RUN}")
    for d in ("train/weights", "quality", "serving", "deploy"):
        os.makedirs(f"{vol_res}/{d}", exist_ok=True)
    os.makedirs(HW, exist_ok=True)
    os.symlink(vol_res, RES)
    phase("setup")

    # ---- evidence repo + recorder (first job on the machine) ----
    tok = os.environ["GH_EVIDENCE_TOKEN"]
    subprocess.run(["git", "clone", "-q", "--branch", "evidence-live", "--single-branch",
                    f"https://x-access-token:{tok}@github.com/{REPO}.git", EVI], check=True)
    os.makedirs(FRAMES, exist_ok=True)
    inst = {"platform": "modal", "app_id": app_id, "task_id": task_id, "label": TAG, "gpu": "A10G:2",
            "gpu_count": 2, "cpu": 16, "memory_mb": 32768, "image": "debian_slim py3.11", "start_utc": utc()}
    json.dump(inst, open(f"{LIVE}/modal_instance_start.json", "w"), indent=2)
    rec_cmd = [sys.executable, f"{HOME}/recorder.py", "--nonce", NONCE, "--examinee", EXAMINEE, "--repo", EVI,
               "--watch", RES, "--phase-file", PHASE, "--instance-id", task_id or app_id]
    if dry_run:
        rec_cmd.append("--no-push")
    rec = subprocess.Popen(rec_cmd, stdout=open(f"{HOME}/recorder.log", "w"), stderr=subprocess.STDOUT)
    time.sleep(5)
    say("recorder: " + open(f"{HOME}/recorder.log").read().strip().splitlines()[0])

    # ---- dashboard frames every 20 s during train + eval ----
    sys.path.insert(0, f"{HOME}/dashboard")
    import render_frame
    dash = {"on": False, "prefix": "train", "n": 0, "csv": None}
    counters = {"train": 0, "eval": 0}

    def dash_loop():
        while True:
            if dash["on"]:
                pfx = dash["prefix"]
                counters[pfx] += 1
                try:
                    render_frame.render(f"{FRAMES}/{pfx}_{counters[pfx]:04d}.jpg", phase=pfx, nonce=NONCE, tag=TAG,
                                        app_id=app_id, task_id=task_id, started=t_start, results_csv=dash["csv"],
                                        pred_files=[("baseline", f"{RES}/quality/baseline_predictions.jsonl"),
                                                    ("trained ", f"{RES}/quality/predictions.jsonl")],
                                        total_items=82, evidence_repo=EVI)
                except Exception as e:  # noqa: BLE001
                    say(f"dashboard error: {e}")
            time.sleep(20)

    threading.Thread(target=dash_loop, daemon=True).start()

    # ---- TRAIN ----
    phase("train")
    status("train")
    run_dir = f"{HOME}/runs/sitegate"
    dash.update(on=True, prefix="train", csv=f"{run_dir}/results.csv")
    seed = 2404432068
    cfg = {"tag": TAG, "base_model": "yolo11s.pt", "method": "finetune", "seed": seed, "epochs": epochs, "batch_size": 32,
           "learning_rate": 0.01, "image_size": 640, "lora_rank": None, "gpus": 2, "conf_threshold": 0.25,
           "selected_checkpoint": "weights/best.pt", "platform": "modal A10G:2"}
    json.dump(cfg, open(f"{RES}/train/train-config.json", "w"), indent=2)
    t_tr = time.time()
    tr = subprocess.run([sys.executable, "-c", f"""
from ultralytics import YOLO
YOLO('yolo11s.pt').train(data='/data/sitegate/data_modal.yaml', epochs={epochs}, imgsz=640, batch=32, device=[0,1],
    workers=8, seed={seed}, save_period=3, project='{HOME}/runs', name='sitegate', exist_ok=True, plots=True)
"""], cwd=HOME)
    if tr.returncode != 0:
        raise RuntimeError("training failed")
    train_s = round(time.time() - t_tr, 1)
    rows = list(csv.DictReader(open(f"{run_dir}/results.csv")))
    rows = [{k.strip(): v.strip() for k, v in r.items()} for r in rows]
    with open(f"{RES}/train/train-log.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["epoch", "box_loss", "cls_loss", "dfl_loss", "lr"])
        for r in rows:
            w.writerow([r["epoch"], r["train/box_loss"], r["train/cls_loss"], r["train/dfl_loss"], r.get("lr/pg0", "")])
    with open(f"{RES}/train/val-log.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["epoch", "box_loss", "cls_loss", "dfl_loss", "precision", "recall", "mAP50", "mAP50_95"])
        for r in rows:
            w.writerow([r["epoch"], r["val/box_loss"], r["val/cls_loss"], r["val/dfl_loss"], r["metrics/precision(B)"],
                        r["metrics/recall(B)"], r["metrics/mAP50(B)"], r["metrics/mAP50-95(B)"]])
    shutil.copy2(f"{run_dir}/results.csv", f"{RES}/train/results.csv")
    for png in glob.glob(f"{run_dir}/*.png"):
        shutil.copy2(png, f"{RES}/train/")
    shutil.copy2(f"{run_dir}/args.yaml", f"{RES}/train/args.yaml")
    shutil.copy2(f"{run_dir}/weights/best.pt", f"{RES}/train/weights/best.pt")
    ep3 = f"{run_dir}/weights/epoch3.pt"  # baseline = early checkpoint (epoch 3); a 3-epoch dry run only has last.pt
    shutil.copy2(ep3 if os.path.exists(ep3) else f"{run_dir}/weights/last.pt", f"{RES}/train/weights/baseline.pt")
    results_vol.commit()

    # ---- EVAL ----
    phase("eval")
    status("eval")
    dash.update(prefix="eval")
    from ultralytics import YOLO

    def metrics(pt):
        v = YOLO(pt).val(data="/data/sitegate/data_modal.yaml", imgsz=640, device=0, verbose=False, plots=False)
        b = v.box
        return {"precision": round(float(b.mp), 4), "recall": round(float(b.mr), 4),
                "mAP50": round(float(b.map50), 4), "mAP50_95": round(float(b.map), 4)}

    before = metrics(f"{RES}/train/weights/baseline.pt")
    after = metrics(f"{RES}/train/weights/best.pt")
    json.dump(before, open(f"{RES}/train/baseline_metrics.json", "w"), indent=2)
    json.dump(after, open(f"{RES}/train/trained_metrics.json", "w"), indent=2)
    # val_predictions.jsonl: trained model on every validation image
    m = YOLO(f"{RES}/train/weights/best.pt")
    with open(f"{RES}/train/val_predictions.jsonl", "w") as f:
        for p in sorted(glob.glob("/data/sitegate/valid/images/*")):
            r = m.predict(p, imgsz=640, conf=0.25, device=0, verbose=False)[0]
            boxes = [{"cls": m.names[int(b.cls)], "conf": round(float(b.conf), 4),
                      "xyxy": [round(float(x), 1) for x in b.xyxy[0]]} for b in r.boxes]
            f.write(json.dumps({"tag": TAG, "id": os.path.splitext(os.path.basename(p))[0], "boxes": boxes}) + "\n")
    del m

    subprocess.run(["unzip", "-q", "-o", f"{HOME}/hidden_eval.zip", "-d", HOME], check=True)
    he = HOME + "/hidden_eval"
    shutil.copy2(f"{he}/manifest.csv", f"{RES}/quality/manifest.csv")
    key = api_key or os.environ["AI_API_KEY"]  # the web's AI_API_KEY (hw/app/.env) when given

    def start_stack(mode, weights):
        subprocess.run(["bash", "-c", "pkill -f 'ai/serve/server.py' || true"])
        time.sleep(2)
        env = {**os.environ, "MODEL_PATH": weights, "MAX_BATCH": "32"}
        subprocess.run(["bash", f"{HOME}/ai/serve/launch_2gpu.sh", mode], check=True, env=env)
        pending, deadline = set(WORKERS[mode]), time.time() + 600
        while pending:
            if time.time() > deadline:
                raise RuntimeError(f"workers not healthy: {pending}")
            for p in list(pending):
                try:
                    urllib.request.urlopen(f"http://127.0.0.1:{p}/health", timeout=2); pending.discard(p)
                except OSError:
                    pass
            time.sleep(2)
        conf = open(f"{HOME}/ai/serve/nginx.conf").read().replace("YOUR_API_KEY", key)
        if mode != "c3":
            conf = "\n".join(l for l in conf.splitlines() if "server 127.0.0.1:8" not in l or ":8101 " in l)
        open("/tmp/nginx.conf", "w").write(conf)
        subprocess.run(["nginx", "-t", "-q", "-c", "/tmp/nginx.conf"], check=True)
        running = subprocess.run(["pgrep", "-f", "nginx: master"], capture_output=True).returncode == 0
        # one NGINX for the whole run (logs stay continuous); a new upstream set is a reload
        subprocess.run(["nginx", "-c", "/tmp/nginx.conf"] + (["-s", "reload"] if running else []), check=True)
        time.sleep(1)
        say(f"stack up mode={mode} weights={os.path.basename(weights)}")

    def run_eval(model, out):
        subprocess.run([sys.executable, f"{HOME}/ai/eval/run_eval.py", "--nonce", NONCE, "--tag", TAG, "--model", model,
                        "--manifest", f"{he}/manifest.csv", "--img-dir", he, "--out", out, "--api-key", key], check=True)

    start_stack("c3", f"{RES}/train/weights/baseline.pt")
    run_eval("baseline", f"{RES}/quality/baseline_predictions.jsonl")
    start_stack("c3", f"{RES}/train/weights/best.pt")
    run_eval("trained", f"{RES}/quality/predictions.jsonl")
    dash["on"] = False
    delta = {k: round(after[k] - before[k], 4) for k in after}
    json.dump({"tag": TAG, "gpus": 2, "gpu_type": "NVIDIA A10G x2 (Modal)", "epochs": epochs, "train_seconds": train_s,
               "before_baseline": before, "after_trained": after, "delta": delta}, open(f"{RES}/train/before_after.json", "w"), indent=2)
    files = [{"name": n, "sha256": hashlib.sha256(open(f"{RES}/train/weights/{n}", "rb").read()).hexdigest(),
              "bytes": os.path.getsize(f"{RES}/train/weights/{n}")} for n in ("best.pt", "baseline.pt")]
    json.dump({"tag": TAG, "base_model": "yolo11s.pt", "train_seconds": train_s, "best_epoch": epochs, "files": files},
              open(f"{RES}/train/model-card.json", "w"), indent=2)
    results_vol.commit()

    # ---- SERVE: expose NGINX to the local web, wait for the C1 run + gpu-e2e.gif ----
    phase("serve")
    with modal.forward(8080) as tunnel:
        status("serve_ready", url=tunnel.url)
        t_wait = time.time()
        while not CTL.get("go_load") and time.time() - t_wait < serve_wait_s:
            time.sleep(3)

        # ---- LOAD: c1, c2, c3 ----
        phase("load")
        for mode in (("c1",) if dry_run else ("c1", "c2", "c3")):
            start_stack(mode, f"{RES}/train/weights/best.pt")
            status(mode, mode_t0=time.time())
            subprocess.run([sys.executable, f"{HOME}/ai/loadgen/run_loadgen.py", "--mode", mode, "--nonce", NONCE, "--tag", TAG,
                            "--manifest", f"{he}/manifest.csv", "--img-dir", he, "--out-dir", f"{RES}/serving",
                            "--api-key", key], check=True)
            results_vol.commit()

        # ---- FAILOVER ----
        start_stack("c3", f"{RES}/train/weights/best.pt")
        phase("failover")
        status("failover", failover_t0=time.time())
        subprocess.run([sys.executable, f"{HOME}/ai/loadgen/run_loadgen.py", "--mode", "failover", "--nonce", NONCE, "--tag", TAG,
                        "--manifest", f"{he}/manifest.csv", "--img-dir", he, "--out-dir", f"{RES}/serving",
                        "--api-key", key], check=True)
        status("failover_done")
        t_wait = time.time()
        while not CTL.get("go_teardown") and time.time() - t_wait < 600:
            time.sleep(3)

    # ---- TEARDOWN ----
    phase("teardown")
    status("teardown")
    subprocess.run(["bash", "-c", "pkill -f 'ai/serve/server.py' || true; nginx -s quit -c /tmp/nginx.conf || true"])
    time.sleep(3)
    for name in ("nginx_access.log", "nginx_error.log"):  # nginx has flushed; keep them as written
        say(f"{name}: {os.path.getsize(f'{RES}/serving/{name}')} bytes")
    for pfx in ("train", "eval"):
        if glob.glob(f"{FRAMES}/{pfx}_*.jpg"):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "1", "-i", f"{FRAMES}/{pfx}_%04d.jpg",
                            "-vf", "scale=1280:-2", "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-pix_fmt", "yuv420p",
                            f"{LIVE}/timelapse/{pfx}.mp4"], check=True)
    inst["end_utc"] = utc()
    json.dump(inst, open(f"{LIVE}/modal_instance_end.json", "w"), indent=2)
    time.sleep(6)
    rec.send_signal(signal.SIGTERM)
    rec.wait(timeout=180)
    log = open(f"{HOME}/recorder.log").read()
    say("recorder tail: " + " | ".join(log.strip().splitlines()[-3:]))
    shutil.copytree(LIVE, f"/vol/{RUN}/evidence_live", dirs_exist_ok=True)
    shutil.copy2(f"{HOME}/recorder.log", f"/vol/{RUN}/recorder.log")
    results_vol.commit()
    status("done", final_push_ok="final_push=ok" in log)
    return {"train_s": train_s, "before": before, "after": after, "final_push_ok": "final_push=ok" in log}


@app.local_entrypoint()
def main(epochs: int = 30, dry_run: bool = False):
    # NGINX must accept the same key the local web sends; read it locally, never print it
    print(run_all.remote(epochs=epochs, dry_run=dry_run, api_key=os.environ.get("HW_AI_API_KEY", "")))
