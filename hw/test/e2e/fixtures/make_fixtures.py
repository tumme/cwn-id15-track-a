"""Build fixture PNGs, fixtures/index.json and app/mock-ai/fixture_boxes.json from the dataset labels.

Usage: python3 make_fixtures.py <dataset dir with train/ valid/>
The mock AI looks an uploaded image up by sha256 and draws the dataset's real boxes for it.
"""
import hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOCK = os.path.join(HERE, "../../../app/mock-ai/fixture_boxes.json")
SRC = {  # fixture -> (split, dataset image stem)
    "site1": ("valid", "-1079-_png_jpg.rf.19092a3937930012f9fd9c1ce57f5a7b"),
    "site2": ("valid", "-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8"),
    "site3": ("valid", "-1989-_png_jpg.rf.8cb3d6087bb86d08e693b4250fbf96e3"),
    "site4": ("valid", "00596_jpg.rf.d030c5d98b937d080d75db1c1b269a84"),
    "site5": ("valid", "4_jpg.rf.a937c41e1fc4d92e9e1f8c2d9efeb87d"),
    "site6": ("valid", "ppe_0355_jpg.rf.508753d5b708536eca53de192b927c61"),
    "site7": ("train", "construction-268-_jpg.rf.7f61f198051a137993ee8c2936c75ecb"),
    "site8": ("valid", "-3766-_png_jpg.rf.81ead992d4b8047ec7beb28b7532cf0a"),
}
CLS = {5: "person", 2: "no_hardhat", 3: "no_mask", 4: "no_vest"}  # dataset data.yaml ids
SIZE = 640

def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()

ds = sys.argv[1]
index, table = [], {}
for name, (split, stem) in SRC.items():
    jpg = os.path.join(HERE, f"{name}.jpg"); png = os.path.join(HERE, f"{name}.png")
    subprocess.run(["cp", os.path.join(ds, split, "images", stem + ".jpg"), jpg], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", jpg, "-frames:v", "1", png], check=True)
    boxes = {c: [] for c in CLS.values()}
    for line in open(os.path.join(ds, split, "labels", stem + ".txt")):
        p = line.split()
        if not p or int(p[0]) not in CLS: continue
        cx, cy, w, h = (float(v) * SIZE for v in p[1:5])
        boxes[CLS[int(p[0])]].append([round(cx - w / 2), round(cy - h / 2), round(cx + w / 2), round(cy + h / 2)])
    for k in boxes:  # big boxes first, so "the first P people" are the clearest ones
        boxes[k].sort(key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]))
    table[sha(jpg)] = table[sha(png)] = boxes
    index.append({"name": name, "split": split, "source": stem + ".jpg", **{k: len(v) for k, v in boxes.items()}})
json.dump(index, open(os.path.join(HERE, "index.json"), "w"), indent=1)
json.dump(table, open(MOCK, "w"), separators=(",", ":"))
print(json.dumps(index, indent=1))
