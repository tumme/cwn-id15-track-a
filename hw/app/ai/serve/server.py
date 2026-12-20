#!/usr/bin/env python3
"""FastAPI inference worker for one visible SiteGate GPU."""

import asyncio
import os
import sys
import time
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from common import IMAGE_SIZE, MIN_RAW_CONFIDENCE, prediction_payload, result_to_boxes  # noqa: E402

# Physical GPU index. Ultralytics rewrites CUDA_VISIBLE_DEVICES from `device`, so pinning must go through `device`.
GPU_INDEX = int(os.environ.get("GPU_INDEX", "0"))
MODEL_PATH = Path(os.environ.get("MODEL_PATH", str(Path.home() / "hw" / "results" / "train" / "weights" / "best.pt")))
CONF_THRESHOLD = float(os.environ.get("CONF_THRESHOLD", "0.35"))
PORT = int(os.environ.get("PORT", "8101"))
SERVER_NAME = os.environ.get("SERVER_NAME", f"gpu-{PORT}")
MAX_BATCH = int(os.environ.get("MAX_BATCH", "32"))
MAX_WAIT_MS = float(os.environ.get("MAX_WAIT_MS", "5"))
MAX_FILE_BYTES = 5 * 1024 * 1024


@dataclass
class WorkItem:
    image: Any
    future: asyncio.Future
    queued_at: float


def create_app():
    try:
        import numpy as np
        from fastapi import FastAPI, File, HTTPException, UploadFile
        from PIL import Image, UnidentifiedImageError
    except ImportError as error:
        raise RuntimeError("serving requires fastapi, uvicorn, python-multipart, pillow and numpy") from error

    app = FastAPI(title="SiteGate AI", docs_url=None, redoc_url=None)
    app.state.model = None
    app.state.queue = asyncio.Queue()
    app.state.worker = None

    @app.on_event("startup")
    async def startup() -> None:
        if not MODEL_PATH.is_file():
            raise RuntimeError(f"model checkpoint not found: {MODEL_PATH}")
        try:
            from ultralytics import YOLO
        except ImportError as error:
            raise RuntimeError("serving requires ultralytics in the Modal image") from error
        app.state.model = YOLO(str(MODEL_PATH))
        app.state.worker = asyncio.create_task(batch_worker())

    @app.on_event("shutdown")
    async def shutdown() -> None:
        worker = app.state.worker
        if worker is not None:
            worker.cancel()
            try:
                await worker
            except asyncio.CancelledError:
                pass

    async def predict_batch(batch: list[WorkItem]) -> None:
        started = time.perf_counter()
        images = [item.image for item in batch]
        try:
            results = await asyncio.to_thread(
                app.state.model.predict,
                source=images,
                imgsz=IMAGE_SIZE,
                conf=MIN_RAW_CONFIDENCE,
                iou=0.7,
                max_det=300,
                device=GPU_INDEX,
                verbose=False,
                stream=False,
            )
            duration_ms = (time.perf_counter() - started) * 1000
            if len(results) != len(batch):
                raise RuntimeError("inference returned a different number of results than inputs")
            for item, result in zip(batch, results):
                raw, answer = prediction_payload(result_to_boxes(result, app.state.model.names), CONF_THRESHOLD)
                queue_ms = max(0.0, (started - item.queued_at) * 1000)
                item.future.set_result(
                    {
                        "server": SERVER_NAME,
                        "raw": raw,
                        "answer": answer,
                        "timing": {"queue_ms": round(queue_ms, 3), "model_ms": round(duration_ms / max(1, len(batch)), 3), "batch_size": len(batch)},
                    }
                )
        except Exception as error:
            for item in batch:
                if not item.future.done():
                    item.future.set_exception(error)

    async def batch_worker() -> None:
        while True:
            first = await app.state.queue.get()
            batch = [first]
            deadline = time.perf_counter() + MAX_WAIT_MS / 1000
            while len(batch) < MAX_BATCH:
                remaining = deadline - time.perf_counter()
                if remaining <= 0:
                    break
                try:
                    batch.append(await asyncio.wait_for(app.state.queue.get(), timeout=remaining))
                except asyncio.TimeoutError:
                    break
            await predict_batch(batch)
            for _ in batch:
                app.state.queue.task_done()

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "server": SERVER_NAME}

    @app.get("/v1/health")
    async def v1_health() -> dict[str, str]:
        return {"status": "ok", "server": SERVER_NAME}

    @app.post("/v1/detect")
    async def detect(file: UploadFile = File(...)) -> dict[str, Any]:
        if not file.filename or Path(file.filename).suffix.casefold() not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(status_code=400, detail="file must have a .jpg, .jpeg, or .png extension")
        content = await file.read(MAX_FILE_BYTES + 1)
        if len(content) > MAX_FILE_BYTES:
            raise HTTPException(status_code=413, detail="file exceeds 5 MiB")
        try:
            with Image.open(BytesIO(content)) as image:
                if image.format not in {"JPEG", "PNG"}:
                    raise HTTPException(status_code=400, detail="file bytes must be JPEG or PNG")
                image_array = np.asarray(image.convert("RGB"))
        except HTTPException:
            raise
        except (UnidentifiedImageError, OSError, ValueError) as error:
            raise HTTPException(status_code=400, detail="image could not be decoded") from error
        future = asyncio.get_running_loop().create_future()
        await app.state.queue.put(WorkItem(image=image_array, future=future, queued_at=time.perf_counter()))
        try:
            return await future
        except Exception as error:
            raise HTTPException(status_code=500, detail="inference failed") from error

    return app


try:
    app = create_app()
except RuntimeError:
    # Keep conversion helpers importable in CPU-only development containers;
    # the production launcher installs every serving dependency.
    app = None

