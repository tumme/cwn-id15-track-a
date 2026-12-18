"""Ultralytics DetectionTrainer that writes the course log files while training (README "รูปแบบของไฟล์ผล").

  train-log.csv  1 row per optimizer step : tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb
  val-log.csv    1 row per epoch          : tag,ts_utc,epoch,step,val_loss,val_metric   (val_metric = mAP50)

Ultralytics DDP re-imports the trainer class by module name in each worker process, so this must stay an
importable module (PYTHONPATH must contain this folder). Only rank 0 writes. Env: HW_TAG, HW_TRAIN_DIR.
"""
import csv
import os
from datetime import datetime, timezone

import torch
from ultralytics.models.yolo.detect import DetectionTrainer
from ultralytics.utils import RANK

TRAIN_COLS = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_COLS = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]


def _utc():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _append(path, cols, row):
    new = not os.path.exists(path)
    with open(path, "a", newline="") as f:
        w = csv.writer(f)
        if new:
            w.writerow(cols)
        w.writerow(row)


def _total(li):
    """loss_items is a dict in ultralytics 8.4+, a tensor in older releases."""
    return sum(float(v) for v in li.values()) if isinstance(li, dict) else float(li.sum())


class SiteGateTrainer(DetectionTrainer):
    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self._hw_step = 0
        self.add_callback("on_fit_epoch_end", _on_epoch)

    def optimizer_step(self):
        """Called once per optimizer step (after gradient accumulation), so 1 train-log row per call."""
        super().optimizer_step()
        self._hw_step += 1
        if RANK not in (-1, 0):
            return
        mem = torch.cuda.memory_reserved() / 1e6 if torch.cuda.is_available() else 0.0
        _append(os.path.join(os.environ["HW_TRAIN_DIR"], "train-log.csv"), TRAIN_COLS,
                [os.environ["HW_TAG"], _utc(), self._hw_step, self.epoch + 1, round(_total(self.loss_items), 5),
                 f"{self.optimizer.param_groups[0]['lr']:.6g}", round(mem, 1)])


def _on_epoch(tr):
    ep = tr.epoch + 1
    seen = tr.__dict__.setdefault("_hw_val_epochs", set())
    # ultralytics fires this once more after the last epoch (final eval); keep 1 row per trained epoch
    if RANK not in (-1, 0) or ep > tr.epochs or ep in seen:
        return
    seen.add(ep)
    m = tr.metrics or {}
    val_loss = sum(float(m.get(k, 0)) for k in ("val/box_loss", "val/cls_loss", "val/dfl_loss"))
    _append(os.path.join(os.environ["HW_TRAIN_DIR"], "val-log.csv"), VAL_COLS,
            [os.environ["HW_TAG"], _utc(), ep, tr._hw_step, round(val_loss, 5),
             round(float(m.get("metrics/mAP50(B)", 0)), 5)])
