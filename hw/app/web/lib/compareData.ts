// Generated from results/train/val_predictions.jsonl and before_after.json of the Modal A10G run (hw-15a-c3bv3n)
export const COMPARE_DATA = {
  "problem": "ข้อ 07 · SiteGate (Track A)",
  "subtitle": "เปรียบเทียบ Baseline (checkpoint จบ epoch 3) กับโมเดลที่เทรน (best.pt · YOLO11s 30 epoch)",
  "gpu": "Modal 2× NVIDIA A10G (DDP · device=[0,1]) · 30 epochs (260.5 วินาที)",
  "eval_set": "Validation 114 ภาพ ยิงผ่าน NGINX บน GPU (ภาพบวกจริง NO-Hardhat 37 ภาพ)",
  "metrics": [
    {
      "name": "F1 (NO-Hardhat)",
      "before": 0.833,
      "after": 0.932,
      "unit": "",
      "max": 1.0,
      "target": "≥ 0.800",
      "pass": true
    },
    {
      "name": "mAP50 (10 คลาส)",
      "before": 0.4913,
      "after": 0.8155,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Precision (NO-Hardhat)",
      "before": 0.857,
      "after": 0.944,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Recall (NO-Hardhat)",
      "before": 0.811,
      "after": 0.919,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Status agreement",
      "before": 64.0,
      "after": 87.7,
      "unit": " %",
      "max": 100.0,
      "target": "Higher is better",
      "pass": true
    }
  ],
  "samples": [
    {
      "id": "-1969-_png_jpg.rf.41dd58ed3ae83df95fb2417c679d581f",
      "input": "ภาพ validation -1969-_png · สถานะเฉลย ALERT",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → OK",
      "after": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 37.0,
      "after_ms": 19.0
    },
    {
      "id": "004424_jpg.rf.0470713b945b08839105cde711db62d9",
      "input": "ภาพ validation 004424 · สถานะเฉลย ALERT",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 0 → WARN",
      "after": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 20.0,
      "after_ms": 21.0
    },
    {
      "id": "005559_jpg.rf.5a5ab91289de227b286efca4418ff73d",
      "input": "ภาพ validation 005559 · สถานะเฉลย ALERT",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1",
      "before": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → OK",
      "after": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 192.0,
      "after_ms": 21.0
    },
    {
      "id": "02646_jpg.rf.5c93ba95bdc03808bcf872c7218ac5ef",
      "input": "ภาพ validation 02646 · สถานะเฉลย ALERT",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 0 → WARN",
      "after": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 21.0,
      "after_ms": 20.0
    },
    {
      "id": "1125_jpg.rf.2958d0a57630bdde8c3b5c6c560152af",
      "input": "ภาพ validation 1125 · สถานะเฉลย ALERT",
      "truth": "คน 6 · ไม่ใส่หมวก 6 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 5",
      "before": "คน 0 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → INVALID",
      "after": "คน 3 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 3 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 32.0,
      "after_ms": 21.0
    },
    {
      "id": "2009_002778_jpg.rf.7c8977ed190a2ce4211ef58f66864066",
      "input": "ภาพ validation 2009_002778 · สถานะเฉลย ALERT",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 2",
      "before": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → OK",
      "after": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 24.0,
      "after_ms": 24.0
    },
    {
      "id": "MariusConePic31_png_jpg.rf.1fd6fccfeef580e0e0061d78d5a248a4",
      "input": "ภาพ validation MariusConePic31_png · สถานะเฉลย INVALID",
      "truth": "คน 0 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0",
      "before": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → OK",
      "after": "คน 0 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → INVALID",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 175.0,
      "after_ms": 21.0
    },
    {
      "id": "airport_inside_0090_jpg.rf.663e21100a3c4bc66a41cceba5403e51",
      "input": "ภาพ validation airport_inside_0090 · สถานะเฉลย ALERT",
      "truth": "คน 4 · ไม่ใส่หมวก 4 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 4",
      "before": "คน 5 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 0 → OK",
      "after": "คน 3 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1 → ALERT",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 269.0,
      "after_ms": 22.0
    },
    {
      "id": "-1079-_png_jpg.rf.19092a3937930012f9fd9c1ce57f5a7b",
      "input": "ภาพ validation -1079-_png · สถานะเฉลย WARN",
      "truth": "คน 5 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2",
      "before": "คน 9 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 2 → WARN",
      "after": "คน 5 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2 → ALERT",
      "before_ok": true,
      "after_ok": false,
      "before_ms": 1784.0,
      "after_ms": 20.0
    },
    {
      "id": "-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8",
      "input": "ภาพ validation -1429-_png · สถานะเฉลย ALERT",
      "truth": "คน 3 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2",
      "before": "คน 3 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 2 → ALERT",
      "after": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2 → ALERT",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 167.0,
      "after_ms": 22.0
    },
    {
      "id": "-1989-_png_jpg.rf.8cb3d6087bb86d08e693b4250fbf96e3",
      "input": "ภาพ validation -1989-_png · สถานะเฉลย ALERT",
      "truth": "คน 6 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 4 · ไม่ใส่เสื้อ 4",
      "before": "คน 5 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 4 · ไม่ใส่เสื้อ 3 → ALERT",
      "after": "คน 4 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 4 · ไม่ใส่เสื้อ 6 → ALERT",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 24.0,
      "after_ms": 1942.0
    },
    {
      "id": "-211-_png_jpg.rf.eac228e3993f9027795b6400262811e7",
      "input": "ภาพ validation -211-_png · สถานะเฉลย ALERT",
      "truth": "คน 3 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 2 · ไม่ใส่เสื้อ 0",
      "before": "คน 3 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1 → ALERT",
      "after": "คน 2 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 2 · ไม่ใส่เสื้อ 0 → ALERT",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 36.0,
      "after_ms": 21.0
    }
  ]
};
