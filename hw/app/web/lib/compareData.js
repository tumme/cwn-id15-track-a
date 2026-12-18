export const COMPARE_DATA = {
  "problem": "ข้อ 07 · SiteGate (Track A)",
  "subtitle": "เปรียบเทียบโมเดลก่อนเทรน (COCO yolo11s.pt) กับหลังเทรนบน 2× NVIDIA L4 (DDP best.pt)",
  "gpu": "Modal 2× NVIDIA L4 (DDP · device=[0,1]) · 10 epochs (~2.1 นาที)",
  "eval_set": "Simulated hidden_eval · 150 ภาพ (พบคนไม่ใส่หมวกจริง 59 ภาพ)",
  "metrics": [
    {
      "name": "F1 (NO-Hardhat)",
      "before": 0.0,
      "after": 0.9464,
      "unit": "",
      "max": 1.0,
      "target": "≥ 0.800",
      "pass": true
    },
    {
      "name": "mAP50 (10 คลาส)",
      "before": 0.0094,
      "after": 0.7608,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Precision (NO-Hardhat)",
      "before": 0.0,
      "after": 1.0,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Recall (NO-Hardhat)",
      "before": 0.0,
      "after": 0.8983,
      "unit": "",
      "max": 1.0,
      "target": "Higher is better",
      "pass": true
    },
    {
      "name": "Latency p95",
      "before": 317.26,
      "after": 18.66,
      "unit": " ms",
      "max": 500.0,
      "target": "≤ 500 ms",
      "lower_is_better": true,
      "pass": true
    }
  ],
  "samples": [
    {
      "id": "caa77fa83a70.jpg",
      "input": "ภาพกล้องไซต์งาน (caa77fa83a70.jpg)",
      "truth": "คน 18 · ไม่ใส่หมวก 4 · ไม่ใส่หน้ากาก 3 · ไม่ใส่เสื้อ 16",
      "before": "คน 8 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 17 · ไม่ใส่หมวก 6 · หน้ากาก 1 · เสื้อ 6",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 181.53,
      "after_ms": 14.14
    },
    {
      "id": "64b5d17e95b9.jpg",
      "input": "ภาพกล้องไซต์งาน (64b5d17e95b9.jpg)",
      "truth": "คน 5 · ไม่ใส่หมวก 3 · ไม่ใส่หน้ากาก 5 · ไม่ใส่เสื้อ 5",
      "before": "คน 3 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 4 · ไม่ใส่หมวก 2 · หน้ากาก 2 · เสื้อ 5",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 79.76,
      "after_ms": 15.22
    },
    {
      "id": "66e91e47fd7b.jpg",
      "input": "ภาพกล้องไซต์งาน (66e91e47fd7b.jpg)",
      "truth": "คน 6 · ไม่ใส่หมวก 6 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 5",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 2 · หน้ากาก 0 · เสื้อ 2",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 59.73,
      "after_ms": 15.4
    },
    {
      "id": "53e140f0ea82.jpg",
      "input": "ภาพกล้องไซต์งาน (53e140f0ea82.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 1 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 148.88,
      "after_ms": 14.38
    },
    {
      "id": "adb3d5155b31.jpg",
      "input": "ภาพกล้องไซต์งาน (adb3d5155b31.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 1 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 160.72,
      "after_ms": 14.96
    },
    {
      "id": "fc4717db80a9.jpg",
      "input": "ภาพกล้องไซต์งาน (fc4717db80a9.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 1 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 184.75,
      "after_ms": 18.02
    },
    {
      "id": "b74acc18e19c.jpg",
      "input": "ภาพกล้องไซต์งาน (b74acc18e19c.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 2 · ไม่ใส่หมวก 2 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 162.45,
      "after_ms": 18.28
    },
    {
      "id": "9405acfcf54e.jpg",
      "input": "ภาพกล้องไซต์งาน (9405acfcf54e.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 1 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 163.7,
      "after_ms": 14.09
    },
    {
      "id": "159dd1340397.jpg",
      "input": "ภาพกล้องไซต์งาน (159dd1340397.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 2 · หน้ากาก 1 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 186.68,
      "after_ms": 14.66
    },
    {
      "id": "850ce0f55024.jpg",
      "input": "ภาพกล้องไซต์งาน (850ce0f55024.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 1 · ไม่ใส่หน้ากาก 0 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 1 · หน้ากาก 0 · เสื้อ 1",
      "before_ok": false,
      "after_ok": true,
      "before_ms": 132.34,
      "after_ms": 17.88
    },
    {
      "id": "e6758e2a5f0e.jpg",
      "input": "ภาพกล้องไซต์งาน (e6758e2a5f0e.jpg)",
      "truth": "คน 5 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2",
      "before": "คน 6 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 5 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 2",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 194.77,
      "after_ms": 14.64
    },
    {
      "id": "5e2b880d1e56.jpg",
      "input": "ภาพกล้องไซต์งาน (5e2b880d1e56.jpg)",
      "truth": "คน 3 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 2",
      "before": "คน 2 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 2 · ไม่ใส่หมวก 0 · หน้ากาก 1 · เสื้อ 2",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 124.25,
      "after_ms": 14.38
    },
    {
      "id": "1109b6fc6a7d.jpg",
      "input": "ภาพกล้องไซต์งาน (1109b6fc6a7d.jpg)",
      "truth": "คน 1 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 1 · ไม่ใส่เสื้อ 1",
      "before": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 1 · ไม่ใส่หมวก 0 · หน้ากาก 1 · เสื้อ 0",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 65.55,
      "after_ms": 14.51
    },
    {
      "id": "e2f843e56ff5.jpg",
      "input": "ภาพกล้องไซต์งาน (e2f843e56ff5.jpg)",
      "truth": "คน 6 · ไม่ใส่หมวก 0 · ไม่ใส่หน้ากาก 4 · ไม่ใส่เสื้อ 4",
      "before": "คน 4 · ไม่ใส่หมวก 0 · หน้ากาก 0 · เสื้อ 0",
      "after": "คน 4 · ไม่ใส่หมวก 0 · หน้ากาก 4 · เสื้อ 5",
      "before_ok": true,
      "after_ok": true,
      "before_ms": 150.7,
      "after_ms": 15.14
    }
  ]
};
