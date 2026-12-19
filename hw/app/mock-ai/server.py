import asyncio
import os
import re
import threading
from pathlib import Path

from fastapi import FastAPI, File, Header, HTTPException, UploadFile

app = FastAPI()
SERVER = os.getenv("MOCK_SERVER_NAME", "mock-ai")
API_KEY = os.getenv("AI_API_KEY", "sitegate-mock-key")
DELAY_MS = max(0, int(os.getenv("MOCK_DELAY_MS", "200")))
FAIL_COUNTS: dict[str, int] = {}
FAIL_LOCK = threading.Lock()
FILENAME_COUNTS = re.compile(r"^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?:_.*)?$", re.IGNORECASE)
CLASSES = (("P", "Person"), ("NH", "NO-Hardhat"), ("NM", "NO-Mask"), ("NV", "NO-Safety Vest"))


@app.get("/health")
def health():
    return {"status": "ok", "server": SERVER}


@app.get("/v1/health")
def v1_health(authorization: str | None = Header(default=None)):
    if authorization != f"Bearer {API_KEY}":
        raise HTTPException(status_code=401, detail="unauthorized")
    return {"status": "ok", "server": SERVER}


@app.post("/v1/detect")
async def detect(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
    x_attempt: str | None = Header(default=None),
    x_item_id: str | None = Header(default=None),
):
    if authorization != f"Bearer {API_KEY}":
        raise HTTPException(status_code=401, detail="unauthorized")
    filename = Path(file.filename or "").name
    if DELAY_MS:
        await asyncio.sleep(DELAY_MS / 1000)
    lower_name = filename.lower()
    if "poison" in lower_name:
        raise HTTPException(status_code=500, detail="poison test item")
    if "fail2" in lower_name:
        try:
            attempt = int(x_attempt) if x_attempt is not None else 0
        except ValueError:
            attempt = 0
        if attempt:
            if attempt <= 2:
                raise HTTPException(status_code=500, detail="fail2 test item")
        else:
            key = x_item_id or filename
            with FAIL_LOCK:
                count = FAIL_COUNTS.get(key, 0) + 1
                FAIL_COUNTS[key] = count
            if count <= 2:
                raise HTTPException(status_code=500, detail="fail2 test item")

    stem = Path(filename).stem.lower()
    match = FILENAME_COUNTS.fullmatch(stem)
    values = tuple(map(int, match.groups())) if match else (3, 0, 0, 0)
    if any(value > 999 for value in values):
        values = (3, 0, 0, 0)
    answer = dict(zip((key for key, _ in CLASSES), values))
    boxes = []
    for (_, cls_name), count in zip(CLASSES, values):
        for i in range(count):
            boxes.append({"cls": cls_name, "conf": 0.9, "xyxy": [i % 600, 0, i % 600 + 20, 20]})
    return {
        "server": SERVER,
        "raw": {"boxes": boxes, "conf_threshold": 0.25, "imgsz": 640},
        "answer": answer,
        "timing": {"queue_ms": 0, "model_ms": DELAY_MS, "batch_size": 1},
    }
