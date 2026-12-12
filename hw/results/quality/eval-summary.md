# Quality Evaluation Summary · RoadCount [LOCAL DRY RUN]

- Evaluated on 10 real validation images from `01_roadcount_yolo/images/val/`
- Baseline: `yolo11s.pt` (COCO pretrained) -> `predictions_baseline.jsonl`
- Trained: `roadcount_demo/exp/weights/best.pt` (8 epochs MPS, `mAP50=0.770`, `truck mAP50=0.848`) -> `predictions_trained.jsonl`
