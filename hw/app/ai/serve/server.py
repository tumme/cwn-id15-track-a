#!/usr/bin/env python3
"""
Track A: FastAPI + Async Micro-batching YOLO11s Serving Worker.
- Supports MAX_BATCH=1 (c1) or MAX_BATCH=32 + BATCH_WAIT_MS=5 (c2 / c3).
- Binds to 127.0.0.1:<PORT> (GPU 0: 8101-8104, GPU 1: 8201-8204).
- Returns exact Track A schema: {raw: {boxes, conf_threshold, imgsz}, answer: {...}}.
"""
import asyncio
import base64
import io
import os
from typing import Any

from fastapi import FastAPI, Request, Response
from PIL import Image
from ultralytics import YOLO
import uvicorn

MODEL_PATH = os.environ.get("MODEL_PATH", os.path.expanduser("~/hw/results/train/weights/best.pt"))
CONF_THR = float(os.environ.get("CONF_THRESHOLD", "0.25"))
IMGSZ = int(os.environ.get("IMGSZ", "640"))
MAX_BATCH = int(os.environ.get("MAX_BATCH", "32"))
BATCH_WAIT_MS = float(os.environ.get("BATCH_WAIT_MS", "5"))
PORT = int(os.environ.get("PORT", "8101"))

model = YOLO(MODEL_PATH)
app = FastAPI()
queue: asyncio.Queue = asyncio.Queue()


def parse_result(res) -> dict[str, Any]:
    boxes = []
    # problem 7 answer schema: counts of the 4 classes used, from boxes with conf >= conf_threshold
    keys = {"Person": "P", "NO-Hardhat": "NH", "NO-Mask": "NM", "NO-Safety Vest": "NV"}
    counts: dict[str, int] = {"P": 0, "NH": 0, "NM": 0, "NV": 0}
    if res.boxes is not None:
        for b in res.boxes:
            cls_name = str(model.names[int(b.cls.item())])
            conf = round(float(b.conf.item()), 4)
            x1, y1, x2, y2 = [round(float(v), 1) for v in b.xyxy[0].tolist()]
            boxes.append({"cls": cls_name, "conf": conf, "xyxy": [x1, y1, x2, y2]})
            if conf >= CONF_THR and cls_name in keys:
                counts[keys[cls_name]] += 1
    return {
        "raw": {"boxes": boxes, "conf_threshold": CONF_THR, "imgsz": IMGSZ},
        "answer": counts,
    }


async def batch_loop():
    while True:
        first_img, first_fut = await queue.get()
        batch_imgs = [first_img]
        batch_futs = [first_fut]

        if MAX_BATCH > 1:
            deadline = asyncio.get_event_loop().time() + (BATCH_WAIT_MS / 1000.0)
            while len(batch_imgs) < MAX_BATCH:
                rem = deadline - asyncio.get_event_loop().time()
                if rem <= 0:
                    break
                try:
                    img, fut = await asyncio.wait_for(queue.get(), timeout=rem)
                    batch_imgs.append(img)
                    batch_futs.append(fut)
                except asyncio.TimeoutError:
                    break

        try:
            preds = await asyncio.to_thread(
                lambda: model.predict(batch_imgs, imgsz=IMGSZ, conf=0.10, verbose=False)
            )
            for fut, res in zip(batch_futs, preds):
                if not fut.done():
                    fut.set_result(parse_result(res))
        except Exception as e:
            for fut in batch_futs:
                if not fut.done():
                    fut.set_exception(e)


@app.on_event("startup")
async def on_startup():
    asyncio.create_task(batch_loop())


@app.get("/health")
def health():
    return {"status": "ok", "port": PORT, "max_batch": MAX_BATCH, "model": MODEL_PATH}


@app.post("/v1/detect")
async def detect(req: Request, response: Response):
    body = await req.json()
    img_b64 = body.get("image_b64")
    if not img_b64:
        response.status_code = 400
        return {"error": "missing image_b64"}
    img = Image.open(io.BytesIO(base64.b64decode(img_b64))).convert("RGB")
    fut = asyncio.get_event_loop().create_future()
    await queue.put((img, fut))
    return await fut


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
