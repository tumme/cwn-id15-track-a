# DATA-CARD · SiteGate

- Source: Roboflow `construction-site-safety` version 28, CC BY 4.0.
- Training: 2,605 images from the `train` split.
- Validation: 114 images from the `valid` split.
- Test split: excluded from the copied training data and from `data.yaml` used by Ultralytics.
- Classes are kept in the original `data.yaml` order; required SiteGate classes were verified by name.

| Split | Class | Image count | Box count |
|---|---|---:|---:|
| train | Hardhat | 1314 | 3145 |
| train | Mask | 1096 | 1651 |
| train | NO-Hardhat | 1380 | 2317 |
| train | NO-Mask | 1531 | 3097 |
| train | NO-Safety Vest | 1864 | 3962 |
| train | Person | 2526 | 9532 |
| train | Safety Cone | 631 | 3366 |
| train | Safety Vest | 1319 | 3033 |
| train | machinery | 2101 | 5247 |
| train | vehicle | 744 | 1545 |
| valid | Hardhat | 42 | 79 |
| valid | Mask | 19 | 21 |
| valid | NO-Hardhat | 37 | 69 |
| valid | NO-Mask | 44 | 74 |
| valid | NO-Safety Vest | 56 | 106 |
| valid | Person | 84 | 166 |
| valid | Safety Cone | 13 | 44 |
| valid | Safety Vest | 28 | 41 |
| valid | machinery | 26 | 55 |
| valid | vehicle | 16 | 42 |
