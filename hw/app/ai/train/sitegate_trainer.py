"""Ultralytics trainer hooks required for deterministic DDP training."""

from __future__ import annotations

import csv
import os
import shutil
import time
from pathlib import Path
from typing import Any

from ultralytics.models.yolo.detect import DetectionTrainer
from ultralytics.utils import RANK

from common import SEED, tag, train_root, utc_now


def _number(value: Any) -> float:
    if hasattr(value, "detach"):
        value = value.detach()
    if hasattr(value, "item"):
        value = value.item()
    return float(value)


class SiteGateTrainer(DetectionTrainer):
    """Writes auditable logs, pins data-loader seeds, and saves epoch-3 baseline."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._hw_step = 0
        self._hw_epoch_t0 = time.time()
        self._hw_last_epoch_seconds = 0.0
        self._hw_start = float(os.environ.get("HW_TRAIN_T0", str(time.time())))
        self._hw_is_rank0 = int(os.environ.get("RANK", str(RANK))) in (-1, 0)
        if self._hw_is_rank0:
            self.add_callback("on_train_epoch_start", self._hw_epoch_start)
            self.add_callback("on_fit_epoch_end", self._hw_epoch_end)
            self.add_callback("on_model_save", self._hw_model_save)

    def get_dataloader(self, dataset_path: str, batch_size: int = 16, rank: int = 0, mode: str = "train"):
        loader = super().get_dataloader(dataset_path, batch_size=batch_size, rank=rank, mode=mode)
        # Ultralytics 8.3.253 builds these with fixed seed defaults; replace them
        # before the first iterator is created so DDP ranks share the sampler seed
        # and each worker's augmentation stream is derived from the homework seed.
        sampler = getattr(loader, "sampler", None)
        if sampler is not None and hasattr(sampler, "seed"):
            sampler.seed = SEED
        generator = getattr(loader, "generator", None)
        if generator is not None:
            generator.manual_seed(SEED + max(0, int(rank)))
        return loader

    def optimizer_step(self) -> None:
        super().optimizer_step()
        if self._hw_is_rank0:
            self._hw_log_optimizer_step()

    def _hw_log_optimizer_step(self) -> None:
        self._hw_step += 1
        loss = getattr(self, "tloss", 0.0)
        if hasattr(loss, "sum"):
            loss = loss.sum()
        try:
            train_loss = _number(loss)
        except (TypeError, ValueError):
            train_loss = 0.0
        try:
            learning_rate = float(self.optimizer.param_groups[0]["lr"])
        except (AttributeError, IndexError, KeyError, TypeError):
            learning_rate = 0.0
        try:
            import torch

            gpu_mem_mb = torch.cuda.memory_reserved(0) / (1024 * 1024) if torch.cuda.is_available() else 0.0
        except Exception:
            gpu_mem_mb = 0.0
        path = train_root() / "train-log.csv"
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", newline="", encoding="utf-8") as stream:
            csv.writer(stream).writerow([tag(), utc_now(), self._hw_step, int(self.epoch) + 1, f"{train_loss:.8f}", f"{learning_rate:.10g}", f"{gpu_mem_mb:.2f}"])
            stream.flush()

    def _hw_epoch_start(self, trainer: Any) -> None:
        self._hw_epoch_t0 = time.time()

    def _hw_epoch_end(self, trainer: Any) -> None:
        now = time.time()
        self._hw_last_epoch_seconds = max(0.0, now - self._hw_epoch_t0)
        metric_values = getattr(trainer, "metrics", {}) or {}
        val_loss = 0.0
        if isinstance(metric_values, dict):
            losses = [float(value) for key, value in metric_values.items() if "loss" in str(key).lower()]
            if losses:
                val_loss = sum(losses)
        if val_loss == 0.0:
            validation_loss = getattr(getattr(trainer, "validator", None), "loss", None)
            if validation_loss is not None:
                try:
                    val_loss = _number(validation_loss.sum() if hasattr(validation_loss, "sum") else validation_loss)
                except (TypeError, ValueError):
                    val_loss = 0.0
        map50 = 0.0
        if isinstance(metric_values, dict):
            for key in ("metrics/mAP50(B)", "metrics/mAP50", "mAP50(B)"):
                if key in metric_values:
                    map50 = _number(metric_values[key])
                    break
        path = train_root() / "val-log.csv"
        with path.open("a", newline="", encoding="utf-8") as stream:
            csv.writer(stream).writerow([tag(), utc_now(), int(trainer.epoch) + 1, self._hw_step, f"{val_loss:.8f}", f"{map50:.8f}"])
            stream.flush()

        elapsed = now - self._hw_start
        if self._hw_last_epoch_seconds and elapsed + 1.5 * self._hw_last_epoch_seconds > 52 * 60:
            trainer.stop = True

    def _hw_model_save(self, trainer: Any) -> None:
        if int(trainer.epoch) != 2:
            return
        last_path = Path(trainer.last)
        if not last_path.is_file():
            raise FileNotFoundError(f"Ultralytics did not save expected checkpoint: {last_path}")
        baseline = train_root() / "weights" / "baseline.pt"
        baseline.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(last_path, baseline)

