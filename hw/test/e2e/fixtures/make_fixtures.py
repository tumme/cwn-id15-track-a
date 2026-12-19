"""Build fixture PNGs, fixtures/index.json and app/mock-ai/fixture_boxes.json from the dataset labels.

Usage: python3 make_fixtures.py <dataset dir with train/ valid/>
The mock AI looks an uploaded image up by sha256 and draws the dataset's real boxes for it.
"""
import hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOCK = os.path.join(HERE, "../../../app/mock-ai/fixture_boxes.json")
SRC = {  # fixture -> (split, dataset image stem); person counts match the test names exactly (0,1,2,3,3,3,4,4,15,16,17)
    "site1": ("valid", "construction-1114-_jpg.rf.69b25d38992eb6da67701a614f0a3f97"),
    "site2": ("valid", "005559_jpg.rf.5a5ab91289de227b286efca4418ff73d"),
    "site3": ("valid", "youtube-455_jpg.rf.35acd2e91608806a26f3ac4e784ea512"),
    "site4": ("valid", "-1429-_png_jpg.rf.78a7894e86c79d018d80fa86f4d000f8"),
    "site5": ("valid", "youtube-277_jpg.rf.1bda1581c28b4f6cccd5eda6b23b94ee"),
    "site6": ("valid", "youtube-342_jpg.rf.d7e55a17800f8d87313d7b6f33256ea9"),
    "site7": ("valid", "ppe_0355_jpg.rf.508753d5b708536eca53de192b927c61"),
    "site8": ("valid", "airport_inside_0090_jpg.rf.663e21100a3c4bc66a41cceba5403e51"),
    "site9": ("train", "IMG_5851_jpg.rf.dd0dba7394062139823bef376062dd24"),
    "site10": ("train", "class2_093_jpg.rf.4c9e0190598044e61fc3f2eaab39796e"),
    "site11": ("train", "IMG_5850_jpg.rf.b2f0b8486ed051e5d870f74d9100edbb"),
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
