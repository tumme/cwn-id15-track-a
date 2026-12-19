# RECIPE · การเทรนโมเดล SiteGate (แทร็ก A ข้อ 7 · ผู้สอบ 15)

ไฟล์นี้กำหนดวิธีเทรนไว้ **1 แบบ** ให้บล็อกที่เขียนโค้ดใน `app/ai/train/` และ `modal_run.py` ทำตาม
ค่าที่ใช้ทั้งหมดมาจาก `inputs/a/PROBLEM.md` หัวข้อ 2–3, `HOMEWORK-README.md` (หัวข้อ "ค่าที่ได้จาก nonce", "รูปแบบของไฟล์ผล", ระยะ M) และ `docs/REQUIREMENTS.md` (FR-15, NFR-02, NFR-07)
พฤติกรรมของ Ultralytics ที่อ้างในไฟล์นี้ ตรวจจากซอร์สของ `ultralytics==8.3.253` แล้ว (`engine/trainer.py`, `utils/dist.py`, `data/build.py`, `models/yolo/detect/train.py`)

---

## 1. สรุปสูตร (ค่าที่ใช้จริง)

| เรื่อง | ค่า | ที่มาหรือเหตุผลสั้น ๆ |
|---|---|---|
| โมเดลตั้งต้น | `yolo11s.pt` ของ Ultralytics (เทรนด้วย COCO) | โจทย์กำหนดไว้ · ห้ามใช้ `best.pt` ของบทเรียน |
| วิธีเทรน | `finetune` ครบ 10 คลาสตาม `data.yaml` | โจทย์หัวข้อ 3 |
| ข้อมูล | train 2,605 ภาพ · valid 114 ภาพ · **ไม่มี test** | โจทย์หัวข้อ 2 · ลบคีย์ `test:` ออกจาก `data.yaml` ที่ใช้เทรน |
| GPU | **DDP บน 2 × A10G** (`device="0,1"`) ใน Modal container `A10G:2` ตัวเดียวที่ใช้ทั้งงาน | PLATFORM.md · `gpus = 2` · FR-15 ใน REQUIREMENTS.md เขียนว่า "บน GPU 1 ใบ" ซึ่งเป็นแค่ขั้นต่ำ README อนุญาต `gpus` 1 หรือ 2 สูตรนี้ใช้ 2 ใบ (ใช้ 1 ใบเฉพาะแผนสำรองหัวข้อ 4.8) |
| epochs | **80** (ค่าคงที่ ไม่ใช้ `time=`) | ≥ 10 ตามโจทย์ · พอดีกับเวลา 60 นาที (หัวข้อ 3) |
| imgsz | **640** | ภาพใน dataset และชุดวัดผลลับเป็น 640 × 640 ทั้งหมด |
| batch | **64 รวม = 32 ต่อ GPU** | `nbs = 64` ทำให้ `accumulate = 1` คือ 1 iteration = 1 optimizer step |
| optimizer | `SGD` · `lr0 = 0.01` · `lrf = 0.01` (ลดแบบเส้นตรง) · `momentum = 0.937` · `weight_decay = 0.0005` | ระบุเองแทน `auto` (ดูหัวข้อ 4.4) |
| warmup | `warmup_epochs = 3` (ค่าตั้งต้น) | ค่าตั้งต้นของ Ultralytics ไม่ได้ปรับ |
| augmentation | ค่าตั้งต้นของ Ultralytics · `close_mosaic = 10` (ปิด mosaic ใน 10 epoch สุดท้าย คือ epoch 71–80) | ภาพ valid และชุดวัดผลลับเป็นภาพเดี่ยว ไม่ได้ต่อแบบ mosaic |
| AMP | `amp = True` | A10G มี tensor core สำหรับ FP16 |
| ความทำซ้ำได้ | `seed = SEED` · `deterministic = True` · seed ของ sampler และ worker มาจาก SEED (หัวข้อ 4.3) | README "ค่าที่ได้จาก nonce" |
| early stop | ไม่มี (`patience = 80`) | ให้ LR ลดจนจบตาราง |
| cache | `cache = False` · คัดลอก dataset ไปดิสก์ภายใน container ก่อน | ไม่มีคำเตือนเรื่องผลไม่ deterministic แบบ `cache='ram'` · เขียน `labels.cache` ได้ |
| workers | `workers = 6` ต่อ rank · Modal `cpu = 16` · `memory = 65536` | mosaic ใช้ CPU มาก |
| plots | `plots = False` | ไม่ต้องดาวน์โหลดฟอนต์ระหว่างเทรน · `curves.png` สร้างจาก CSV ของเราเอง |
| Baseline | `baseline.pt` = checkpoint ตอน **จบ epoch ที่ 3** ของการเทรนครั้งนี้ | โจทย์หัวข้อ 3 (ดูหัวข้อ 4.5) |
| การเลือก checkpoint และ `conf_threshold` | ใช้ **Validation Set 114 ภาพเท่านั้น** · ผู้สมัคร 2 ตัว (`best.pt` และ `last.pt`) × threshold 15 ค่า (0.10–0.80) · เลือกค่า `f1_no_hardhat` รายภาพที่สูงสุด | โจทย์หัวข้อ 2 · README `selected_checkpoint` |
| ตัวคุมเวลา | หยุดเทรนเมื่อ `เวลาที่ใช้ไปในช่วง train + 1.5 × เวลาของ epoch ล่าสุด > 52 นาที` | ทำให้ช่วง `train` จบใน 60 นาทีแน่นอน |
| เวอร์ชัน | `ultralytics==8.3.253` (pin ไว้แค่เวอร์ชันนี้) · `torch` ตาม image ของ Modal | พฤติกรรมในหัวข้อ 4 ตรวจกับเวอร์ชันนี้ |

### SEED

```python
import hashlib
NONCE = "c3bv3nk7zkzm"
SEED = int(hashlib.sha256(NONCE.encode()).hexdigest()[:8], 16)   # = 2404432068 (คำนวณซ้ำแล้ว)
```

ต้องคำนวณ SEED จาก nonce ในโค้ดทุกครั้ง ห้ามพิมพ์ตัวเลขลงไปตรง ๆ แล้วตรวจด้วย `assert SEED == 2404432068` ก่อนเริ่มเทรน

---

## 2. ขั้นตอนในช่วง `train` (เขียน `train` ลง `~/hw/PHASE` ก่อนเริ่มขั้นที่ 1)

1. **เตรียม dataset (ทำในช่วง `setup` ก่อนหน้า)**: คัดลอก `/data/sitegate/{train,valid}` จาก volume `hw-data` ไปที่ `/root/data/sitegate/` แล้วเขียน `data.yaml` ใหม่โดย
   - `path: /root/data/sitegate` · `train: train/images` · `val: valid/images`
   - **ไม่มีคีย์ `test`**
   - `names` คัดลอกจากต้นฉบับตามลำดับเดิม แล้วตรวจด้วยชื่อคลาสว่า `NO-Hardhat`, `NO-Mask`, `NO-Safety Vest`, `Person` มีครบ
   - ตรวจจำนวนให้ได้ train = 2,605 และ valid = 114 ถ้าไม่ตรงให้หยุดทันที
   - คัดลอก `data.yaml` ต้นฉบับไปที่ `results/train/data.yaml`
2. ตั้งค่า seed ของ process หลัก: `random.seed(SEED)` · `np.random.seed(SEED)` · `torch.manual_seed(SEED)` · `torch.cuda.manual_seed_all(SEED)` · `os.environ["PYTHONHASHSEED"] = str(SEED)`
3. เรียกเทรน:

```python
from ultralytics import YOLO
from sitegate_trainer import SiteGateTrainer   # อยู่ใน app/ai/train/ และต้องอยู่ใน PYTHONPATH

YOLO("/opt/weights/yolo11s.pt").train(
    trainer=SiteGateTrainer,
    data="/root/data/sitegate/data.yaml",
    epochs=80, imgsz=640, batch=64, device="0,1",
    optimizer="SGD", lr0=0.01, lrf=0.01, momentum=0.937, weight_decay=0.0005,
    warmup_epochs=3, cos_lr=False, close_mosaic=10, patience=80,
    seed=SEED, deterministic=True, amp=True,
    workers=6, cache=False, plots=False, val=True, save=True, save_period=-1,
    project="/root/runs", name="sitegate", exist_ok=True,
)
```

4. ระหว่างเทรน `SiteGateTrainer` ทำงานบน rank 0 เท่านั้น ดังนี้
   - เขียน `train-log.csv` 1 บรรทัดต่อ 1 optimizer step: `tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb`
   - เขียน `val-log.csv` 1 บรรทัดต่อ 1 epoch: `tag,ts_utc,epoch,step,val_loss,val_metric` โดย `val_loss` = ผลรวมของ `val/box_loss`, `val/cls_loss` และ `val/dfl_loss` ส่วน `val_metric` = `metrics/mAP50(B)` (README อนุญาตให้ใช้ mAP50 ระหว่างเทรนสำหรับแทร็ก A)
   - คัดลอก `last.pt` เป็น `baseline.pt` เมื่อจบ epoch ที่ 3
   - ตรวจตัวคุมเวลา
   - ทั้ง 2 ไฟล์ CSV เขียนลง `~/hw/results/train/` และ flush ทุกบรรทัด
5. **เลือก checkpoint และ `conf_threshold` จาก validation** (หัวข้อ 5) ยังอยู่ในช่วง `train`
6. คัดลอก `best.pt` ฉบับที่จะปล่อย (ไบต์เดียวกับผู้สมัครที่ได้รับเลือก) และ `baseline.pt` ไปที่ `~/hw/results/train/weights/` ซึ่ง recorder เฝ้าอยู่ เพื่อให้ sha256 ไปอยู่ใน heartbeat ระหว่างช่วง `train` (K5) และสำรองไว้ที่ `/vol/run15a/train/` ด้วย
   - เขียน `train-config.json` และ `model-card.json`
   - ใส่ `*.pt` ใน `.gitignore` เพราะ weights ส่งผ่าน Release ไม่ commit
7. เปลี่ยน `PHASE` เป็น `eval`

---

## 3. เวลา: สูตรนี้อยู่ใน 60 นาทีบน 2 × A10G

ค่าที่ทราบแน่นอน:
- DistributedSampler แบ่ง 2,605 ภาพเป็นข้างละ ⌈2,605 / 2⌉ = 1,303 ภาพ
- batch 32 ต่อ GPU ได้ ⌈1,303 / 32⌉ = **41 step ต่อ epoch**
- 80 epoch = **3,280 optimizer step** (= จำนวนบรรทัดของ `train-log.csv` ไม่รวมหัวตาราง)
- warmup = max(round(3 × 41), 100) = 123 step = epoch 1–3 พอดี

ค่าประมาณ (ยังไม่ได้วัดบน A10G จริง จึงใช้ค่ากรณีแย่ที่สุดในการวางแผน):

| รายการในช่วง `train` | คาดว่า | กรณีแย่ที่สุด |
|---|---|---|
| โหลดโมเดล · spawn DDP 2 process · สแกน label · AMP check | 1 นาที | 2 นาที |
| เทรน 80 epoch: YOLO11s ที่ 640 กับ AMP ประมาณ 60–90 ภาพ/วินาทีต่อ GPU → 15–22 วินาทีต่อ epoch · val 114 ภาพ ≈ 3–5 วินาที · บันทึก checkpoint ≈ 0.5 วินาที | 80 × 25 วินาที ≈ 33 นาที | 80 × 35 วินาที ≈ 47 นาที |
| `final_eval` ของ Ultralytics (validate `best.pt` บน valid) | 0.3 นาที | 0.5 นาที |
| เลือก checkpoint และ `conf_threshold` (2 ผู้สมัคร × 114 ภาพ predict ครั้งเดียวต่อผู้สมัคร แล้ว sweep threshold ใน Python) | 0.5 นาที | 1 นาที |
| คัดลอก weights · sha256 · เขียน JSON | 0.2 นาที | 0.5 นาที |
| **รวม** | **≈ 35 นาที** | **≈ 51 นาที** |

**ตัวคุมเวลา (กันกรณีเครื่องช้ากว่าที่ประมาณ):**
- จับเวลาเริ่มตั้งแต่เขียน `train` ลง `PHASE`
- ที่ `on_fit_epoch_end` บน rank 0 ถ้า `elapsed + 1.5 × epoch_time > 52 นาที` ให้ตั้ง `trainer.stop = True`
- Ultralytics broadcast ค่า `stop` จาก rank 0 ไปทุก rank ตอนจบ epoch อยู่แล้ว (`trainer.py` บรรทัด 509–513) ทั้ง 2 rank จึงหยุดพร้อมกัน
- เทรนจึงจบไม่เกินนาทีที่ 52 และงานหลังเทรนใช้ไม่เกิน 3 นาที **ช่วง `train` จึงจบภายใน 55 นาทีเสมอ**
- ถ้าตัวคุมเวลาหยุดก่อนครบ ให้บันทึก `epochs` = จำนวน epoch ที่ทำจริง (= จำนวนบรรทัดของ `val-log.csv`) และ `epochs_planned = 80`
- ตัวคุมเวลาจะไม่หยุดก่อน epoch 10: จะหยุดก่อน epoch 10 ได้ก็ต่อเมื่อ epoch ละเกิน 3.5 นาที ซึ่งช้ากว่าที่ประมาณประมาณ 6 เท่า ถ้าเกิดขึ้นจริงให้ถือว่าเครื่องผิดปกติ ไม่ใช่ปัญหาของสูตร

---

## 4. ข้อกำหนดของโค้ด (กับดักที่ตรวจในซอร์สแล้ว)

### 4.1 ต้องเขียน logic เป็น Trainer subclass ใน module ที่ import ได้

เมื่อ `device="0,1"` Ultralytics จะสร้างไฟล์ชั่วคราวแล้วรัน `torch.distributed.run` เป็น process ใหม่ (`utils/dist.py: generate_ddp_file`)
- ไฟล์ชั่วคราวนั้นทำแค่ `from <module> import <TrainerClass>`
- **callback ที่เพิ่มด้วย `model.add_callback(...)` จึงหายไปใน process ลูก**
- ถ้าประกาศ class ไว้ในสคริปต์ที่รันเป็น `__main__` การ import จะพัง

สิ่งที่ต้องทำ:
- สร้าง `app/ai/train/sitegate_trainer.py` ที่มี `class SiteGateTrainer(DetectionTrainer)` แล้วเพิ่ม callback ใน `__init__` ด้วย `self.add_callback("on_train_batch_end", ...)`, `self.add_callback("on_fit_epoch_end", ...)` และ `self.add_callback("on_model_save", ...)`
- ตั้ง `PYTHONPATH=/root/hw/app/ai/train` ใน env ของ container
- process ลูกอ่านค่าอื่น (`tag`, path ของ CSV, เวลาเริ่มช่วง train) จาก env ได้แก่ `HW_TAG`, `HW_RESULTS`, `HW_TRAIN_T0`

### 4.2 ห้ามใช้ `time=` กับ DDP

ใน `_do_train` การคำนวณ `self.epochs` ใหม่และ `_setup_scheduler()` ตอนใช้ `time=` อยู่**นอก**เงื่อนไข `RANK in {-1, 0}` (บรรทัด 499–504)
- แต่ละ rank จึงคำนวณจากนาฬิกาของตัวเอง ถ้า `ceil` ออกมาไม่เท่ากัน LR ของ 2 rank จะต่างกัน และ weights จะค่อย ๆ ต่างกัน
- ค่า `epochs` ล่วงหน้าที่ต้องบันทึกใน `train-config.json` ก็ไม่แน่นอนด้วย

จึงใช้ epochs คงที่ 80 คู่กับตัวคุมเวลาในหัวข้อ 3 แทน

### 4.3 seed ต้องครอบคลุม sampler และ dataloader worker

`init_seeds(seed + 1 + RANK)` ของ Ultralytics seed เฉพาะ `random`/`numpy`/`torch` ของแต่ละ rank (rank 0 ได้ SEED + 1 และ rank 1 ได้ SEED + 2 ซึ่งยังมาจาก SEED และน้อยกว่า 2³² ห้ามไปแก้) แต่ `data/build.py` ยังมี 2 จุดที่ใช้ค่าคงที่:
- `DistributedSampler(dataset, shuffle=True)` ใช้ `seed = 0` เป็นค่าตั้งต้น
- `generator.manual_seed(6148914691236517205 + RANK)` คุม base seed ของ worker ซึ่งเป็นตัวกำหนด mosaic และ augmentation

README บอกว่า "ใช้เป็น seed ของทุกไลบรารีที่ใช้เทรน" ดังนั้นใน `SiteGateTrainer` ให้ override `get_dataloader` โดยคัดลอกจาก `DetectionTrainer.get_dataloader` แล้วเรียก `build_dataloader` ฉบับของเรา ซึ่งต่างจากต้นฉบับแค่ 2 บรรทัด:
- `DistributedSampler(dataset, shuffle=shuffle, seed=SEED)`
- `generator.manual_seed(SEED + RANK)`

### 4.4 ระบุ optimizer เอง ห้ามใช้ `auto`

`optimizer="auto"` จะคำนวณ `iterations = ⌈2,605 / 64⌉ × 80 = 3,280 < 10,000` แล้วเลือก `AdamW` กับ `lr = 0.002 × 5 / (4 + 10) ≈ 0.000714` เอง
ค่า `learning_rate` ใน `train-config.json` จะไม่ตรงกับค่าที่ส่งเข้าไป จึงระบุ `SGD lr0=0.01` เอง ซึ่งเป็นค่าที่ตัวอย่างของผู้สอน (A_sitefleet, `yolo11s.pt`) ใช้แล้วได้ผล

### 4.5 Baseline: ห้ามใช้ `save_period`

`trainer.epoch` นับจาก 0 และ `save_model` ตั้งชื่อไฟล์ว่า `epoch{self.epoch}.pt`
- `epoch3.pt` คือ checkpoint ตอนจบ **epoch ที่ 4** ไม่ใช่ epoch ที่ 3
- `save_period=3` จะได้ `epoch0.pt` และ `epoch3.pt` ซึ่งผิดทั้งคู่

ให้ใช้ callback `on_model_save` บน rank 0: เมื่อ `trainer.epoch == 2` (คือจบ epoch ที่ 3 เมื่อนับ epoch แรกเป็น 1) คัดลอก `trainer.last` ไปเป็น `baseline.pt`
- checkpoint นี้เก็บ EMA weights แบบ FP16 เหมือน `best.pt` ทุกประการ
- เขียน `"baseline_epoch": 3` ลง `train-config.json`

### 4.6 `train-log.csv` 1 บรรทัดต่อ 1 optimizer step

batch รวม 64 = `nbs` จึงได้ `accumulate = max(round(64 / 64), 1) = 1` ตลอดการเทรน รวมช่วง warmup ด้วย เพราะค่าที่ interpolate ระหว่าง 1 ถึง nbs/batch = 1 ก็ยังเป็น 1
ดังนั้น `on_train_batch_end` 1 ครั้ง = 1 optimizer step ข้อมูลแต่ละช่อง:
- `step` = เลขนับต่อเนื่องเริ่มที่ 1
- `epoch` = `trainer.epoch + 1`
- `train_loss` = `trainer.tloss.sum()` ของ rank 0 (ค่าเฉลี่ยสะสมใน epoch ของ box + cls + dfl ไม่ได้ all-reduce ให้ระบุไว้ใน `COMPARE.md`)
- `lr` = `optimizer.param_groups[0]["lr"]`
- `gpu_mem_mb` = `torch.cuda.memory_reserved(0) / 2**20`

ถ้าต้องเปลี่ยน batch ให้นับ step ที่ override `optimizer_step` แทน

### 4.7 ของที่ต้องใส่ไว้ใน Modal image ตอน build

- `yolo11s.pt` (โมเดลตั้งต้น)
- `yolo11n.pt` (`check_amp` โหลดโมเดลนี้มาทดสอบ AMP)

ทั้ง 2 ไฟล์ใส่ไว้ที่ `/opt/weights/` และ cwd ตอนเทรน เพื่อไม่ให้ดาวน์โหลดระหว่างช่วง `train`
บันทึก sha256 ของ `yolo11s.pt` ลง `train-config.json` (`base_model_sha256`)

### 4.8 แผนสำรองเมื่อ DDP เปิดไม่ขึ้น (container เดิม ไม่รีสตาร์ท)

ถ้า `subprocess` ของ DDP ล้มเหลว**ก่อนจบ epoch 1** (เช่น NCCL init) ให้รันใหม่ใน process เดิมด้วย:
- `device=0` · `batch=32` · `epochs=40` (ค่าอื่นเหมือนเดิม)
- `accumulate` จะเป็น 2 จึงต้องนับ step ใน `optimizer_step`
- บันทึก `gpus = 1` และ `"fallback": "ddp_failed: <ข้อความ error>"`

ตัวคุมเวลายังจับจากจุดเริ่มช่วง `train` เดิม เวลาที่เสียไปจึงถูกนับรวมอยู่แล้ว ถ้า DDP ล้มหลังจบ epoch 1 ไปแล้ว ห้ามเริ่มใหม่ ให้ใช้ checkpoint ที่มีอยู่

---

## 5. การเลือก checkpoint และ `conf_threshold` (validation เท่านั้น)

1. **ผู้สมัคร**: `weights/best.pt` (fitness ของ Ultralytics = 0.1 × mAP50 + 0.9 × mAP50-95 บน valid) และ `weights/last.pt` (จบตาราง LR และผ่าน 10 epoch ที่ปิด mosaic แล้ว) ทั้งคู่มาจากการเทรนครั้งนี้
2. predict ภาพ valid 114 ภาพ 1 ครั้งต่อผู้สมัคร: `imgsz=640`, `conf=0.10`, `iou=0.7`, `max_det=300`, `device=0` แล้วเก็บกรอบของคลาส `NO-Hardhat` พร้อม `conf`
3. **ตัวชี้วัด** = `f1_no_hardhat` รายภาพตามโจทย์หัวข้อ 4
   - ภาพบวกจริง = เฉลยมีกรอบ `NO-Hardhat` อย่างน้อย 1 กรอบ
   - ทายบวก = มีกรอบ `NO-Hardhat` ที่ `conf ≥ t` อย่างน้อย 1 กรอบ (ตรงกับ `answer.NH ≥ 1`)
   - F1 = 2TP / (2TP + FP + FN) ปัดทศนิยม 3 ตำแหน่ง
4. **ค่า threshold ที่ลอง** `t ∈ {0.10, 0.15, …, 0.80}` (15 ค่า) รวมเป็น 30 คู่ · เริ่มที่ 0.10 เพราะ serving ส่ง `raw.boxes` เฉพาะกรอบที่ `conf ≥ 0.10` (FR-16) ถ้าเลือกค่าต่ำกว่า 0.10 จะนับ `answer` ซ้ำจาก `raw` ไม่ได้
5. **กติกาเลือก** (ทำซ้ำได้ ไม่มีวิจารณญาณ):
   1. F1 สูงสุด
   2. ถ้าเท่ากัน เลือก recall สูงกว่า (คุณเอกกังวลเรื่องคนไม่ใส่หมวกที่ระบบมองข้าม)
   3. ถ้ายังเท่ากัน เลือก `last.pt` ก่อน `best.pt`
   4. ถ้ายังเท่ากัน เลือก `t` ที่ต่ำกว่า
6. ใช้ `conf_threshold` ที่เลือก **1 ค่าตลอดงาน**: นับ `answer` ตอน serving, วัด `baseline_predictions.jsonl` และ `predictions.jsonl` และเขียน `val_predictions.jsonl` · Baseline ใช้ `imgsz` และ `conf_threshold` เดียวกัน แต่**ไม่ได้ผ่านการเลือก** เพราะโจทย์กำหนดไว้ตายตัวที่ epoch 3
7. คัดลอกผู้สมัครที่ได้รับเลือกเป็น asset ชื่อ `best.pt` ไบต์เดียวกันทุกไบต์ แล้วเขียน `"selected_checkpoint": "best.pt"` คู่กับ `"selected_from": "last.pt"` หรือ `"best.pt"` แบบเดียวกับตัวอย่าง A_sitefleet
8. บันทึกผล sweep ทั้ง 30 แถว พร้อมจำนวนภาพบวกจริงใน valid (`n_pos_val`) ลง `train-config.json → val_selection` เพื่อให้ `COMPARE.md` อ้างได้ (โจทย์หัวข้อ 7 ให้บอกความน่าเชื่อถือของตัวเลขจากภาพบวกจำนวนนี้)
9. **ห้ามแตะ**:
   - Test Set 82 ภาพ (ไม่มีใน volume และไม่มีใน `data.yaml`)
   - ชุดวัดผลลับ 150 ภาพ (แตกไฟล์เฉพาะในช่วง `eval` **หลัง**เขียน `train-config.json` เสร็จแล้ว)
   - ห้ามใช้ทั้ง 2 ชุดเลือก checkpoint, threshold หรือ epoch

ใช้ผู้สมัครแค่ 2 ตัว ไม่ใช่ทุก epoch เพราะ valid มีเพียง 114 ภาพ ซึ่งมีภาพบวก NO-Hardhat แค่ส่วนหนึ่ง ถ้าเลือกจากหลายสิบ checkpoint จะเป็นการ overfit กับ validation ทำให้ค่าบน valid สูงเกินจริงเมื่อเทียบกับชุดลับ

---

## 6. `results/train/train-config.json` (รูปแบบที่ต้องเขียน)

```json
{
  "tag": "hw-15a-c3bv3n",
  "base_model": "yolo11s.pt",
  "base_model_sha256": "<sha256 ของ yolo11s.pt ใน image>",
  "method": "finetune",
  "seed": 2404432068,
  "seed_formula": "int(sha256('c3bv3nk7zkzm')[:8], 16)",
  "epochs": 80,
  "epochs_planned": 80,
  "batch_size": 64,
  "batch_per_gpu": 32,
  "learning_rate": 0.01,
  "optimizer": "SGD",
  "lr_schedule": "linear, lrf=0.01, warmup_epochs=3",
  "image_size": 640,
  "gpus": 2,
  "ddp": true,
  "device": "2 x NVIDIA A10G 24GB (Modal A10G:2)",
  "conf_threshold": "<ค่าจาก val sweep เช่น 0.35>",
  "selected_checkpoint": "best.pt",
  "selected_from": "<last.pt | best.pt> ของการเทรนครั้งนี้ (เลือกจาก validation เท่านั้น)",
  "baseline_checkpoint": "baseline.pt (end of epoch 3)",
  "baseline_epoch": 3,
  "close_mosaic": 10,
  "deterministic": true,
  "time_guard_min": 52,
  "train_seconds": "<วัดจริง>",
  "total_optimizer_steps": 3280,
  "ultralytics_version": "8.3.253",
  "splits_used": {"train": "train (2,605)", "val": "valid (114)", "test": "not used"},
  "val_selection": {"metric": "f1_no_hardhat (image level) on validation", "n_val": 114, "n_pos_val": "<นับจริง>", "candidates": ["best.pt", "last.pt"], "grid": "0.10..0.80 step 0.05", "sweep": ["<30 แถว>"]}
}
```

`epochs` และ `total_optimizer_steps` ต้องตรงกับจำนวนบรรทัดของ `val-log.csv` และ `train-log.csv` จริง ถ้าตัวคุมเวลาหยุดก่อนให้เขียนค่าจริง

---

## 7. เหตุผลที่เลือกสูตรนี้ (2 ข้อ)

**เหตุผลที่ 1 · จบใน 60 นาทีพร้อมช่องว่างที่วัดได้ และ DDP 2 GPU คือสิ่งที่ทำให้ได้ 80 epoch**
- เวลาเทรนแปรตามจำนวน step: 41 step/epoch × 80 = 3,280 step
- ประมาณกรณีแย่ที่สุด 35 วินาทีต่อ epoch ช่วง `train` รวมได้ราว 51 นาที กรณีปกติราว 35 นาที
- ตัวคุมเวลาที่ 52 นาทีกันไม่ให้เกิน 55 นาทีแม้เครื่องช้ากว่าที่ประมาณ จึงไม่เสี่ยงคะแนน M2a (K5 · 3 คะแนน)
- ถ้าเทรนบน GPU ใบเดียว เวลาต่อ epoch จะเกือบ 2 เท่า 80 epoch จะไม่พอดีกับ 60 นาที ต้องลดเหลือราว 40 epoch
- ใช้ epochs คงที่แทน `time=` เพราะ `time=` ใน DDP ให้แต่ละ rank คำนวณตาราง LR เอง (หัวข้อ 4.2) และค่า `epochs` ใน `train-config.json` จะไม่แน่นอน

**เหตุผลที่ 2 · ค่าที่เลือกตรงกับข้อมูลและการใช้งานจริง จึงมีโอกาสผ่าน `f1_no_hardhat ≥ 0.800` และ Baseline + 0.050 โดยไม่รั่ว**
- `imgsz = 640` เท่ากับขนาดภาพจริงของ dataset และชุดวัดผลลับ จึงไม่มีการย่อขยาย และใช้ขนาดเดียวกันตอน serving ได้ภายใน p95 ≤ 500 ms
- 80 epoch กับ LR ที่ลดเป็นเส้นตรงจนถึง 1% และ 10 epoch สุดท้ายที่ปิด mosaic ให้โมเดลได้เรียนจากภาพเดี่ยวแบบเดียวกับ valid และชุดลับ หลังจาก Baseline (epoch 3 ซึ่งเพิ่งจบ warmup) อีก 77 epoch
- batch 64 = `nbs` ทำให้ loss normalization เป็นไปตามที่ Ultralytics ออกแบบ และ 1 บรรทัดของ log = 1 optimizer step ตรงกับรูปแบบไฟล์ของ README
- การเลือก checkpoint และ threshold ใช้ตัวชี้วัดของโจทย์บน valid เท่านั้น และมีผู้สมัครเพียง 2 × 15 คู่ ตัวเลขใน `COMPARE.md` จึงคำนวณซ้ำได้และไม่สูงเกินจริงเพราะการเลือก

---

## 8. ความเสี่ยงที่เหลือ

| ความเสี่ยง | ผลกระทบ | การรับมือ |
|---|---|---|
| ความเร็วจริงของ A10G บน Modal (CPU ที่ได้จริงและ dataloader) ยังไม่ได้วัด | epoch ช้ากว่า 35 วินาที | ตัวคุมเวลาหยุดที่ 52 นาที · LR ไม่ลดจนจบตาราง แต่ยังเลือกจาก valid ได้ · บันทึกใน `COMPARE.md` |
| `f1_no_hardhat` บนชุดลับต่ำกว่า 0.800 | เสีย C2c 1 คะแนน | สูตรนี้ไม่ใช้ชุดลับปรับอะไรทั้งสิ้น (ห้ามตามกติกา) · รายงานตามจริง |
| NCCL หรือ DDP เปิดไม่ขึ้น | เทรนไม่ได้ | แผนสำรอง 1 GPU ในหัวข้อ 4.8 |
| ลำดับคลาสใน `data.yaml` ต่างจากตารางโจทย์ | นับ NH ผิดคลาส | หาเลขคลาสจาก**ชื่อ** `NO-Hardhat` ทุกที่ ไม่พิมพ์เลข 2 ลงไปตรง ๆ |
