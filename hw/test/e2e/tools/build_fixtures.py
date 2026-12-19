#!/usr/bin/env python3
"""Build the real-photo test images for the SiteGate E2E suite.

Every image is made from photos of the Roboflow Universe project
`roboflow-universe-projects/construction-site-safety` (CC BY 4.0) and its
COCO labels.  For each mock answer the suite needs, e.g. ``p4_nh0_nm0_nv2``,
the builder searches the labelled photos for a crop (or a mosaic of crops, the
same augmentation the problem's Training Set uses) whose labels give exactly
P=4 Person, NH=0 NO-Hardhat, NM=0 NO-Mask and NV=2 NO-Safety Vest boxes.

Rules that keep the labels honest:
* a crop is accepted only when every Person / NO-Hardhat / NO-Mask /
  NO-Safety Vest box is either fully inside it or does not touch it at all
  (no half people in a tile);
* mosaic gaps are filled with photos whose labels contain no person-related
  class at all (machinery, barricades, empty scenes);
* after the image is drawn, the label boxes are transformed with the same
  scale/offset and counted again; the build fails if a count differs from the
  file name.

Output (``fixtures/real``): ``<p..._nh.._nm.._nv..>.jpg`` 640 x 640 JPEG,
``labels/<same>.json`` (all transformed boxes), ``manifest.json``, a PNG and a
GIF variant for G2, and ``ATTRIBUTION.md``.

Usage: .venv/bin/python -I tools/build_fixtures.py [--data /tmp/sitegate-dataset/data]
The dataset copy is the Hugging Face mirror keremberke/construction-safety-object-detection
(data/train.zip, data/valid.zip, COCO JSON inside); only train/valid are read.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import io
import itertools
import json
import math
import os
import sys
import zipfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'fixtures', 'real'))
REL = {'person': 0, 'no-hardhat': 1, 'no-mask': 2, 'no-safety vest': 3}
PEOPLE_HINT = {'person', 'no-hardhat', 'no-mask', 'no-safety vest', 'hardhat', 'mask', 'gloves', 'safety vest', 'safety shoes'}
SIZE = 640
PAD = (114, 114, 114)

# Every answer tuple (P, NH, NM, NV) the suite uploads.  Keep in sync with lib/data.ts.
TARGETS = [
    (0, 0, 0, 0), (1, 0, 0, 0), (2, 0, 0, 0), (3, 0, 0, 0), (4, 0, 0, 0), (5, 0, 0, 0),
    (15, 0, 0, 0), (16, 0, 0, 0), (17, 0, 0, 0),
    (5, 1, 0, 0), (5, 2, 0, 0), (5, 0, 1, 0), (5, 0, 2, 0), (5, 0, 3, 0),
    (4, 0, 0, 1), (4, 0, 0, 2), (4, 0, 0, 3), (2, 0, 0, 1), (2, 0, 0, 2), (5, 0, 0, 2), (5, 0, 0, 3),
    (0, 0, 0, 1), (16, 1, 0, 0), (5, 0, 1, 3), (4, 0, 1, 1), (17, 3, 2, 9), (5, 1, 1, 0), (6, 0, 1, 3),
]


def name_of(t):
    return f'p{t[0]}_nh{t[1]}_nm{t[2]}_nv{t[3]}'


def load(data_dir):
    images, zips = [], {}
    for split in ('train', 'valid'):
        zf = zipfile.ZipFile(os.path.join(data_dir, f'{split}.zip'))
        zips[split] = zf
        coco = json.loads(zf.read('_annotations.coco.json'))
        cats = {c['id']: c['name'] for c in coco['categories']}
        per = collections.defaultdict(list)
        for an in coco['annotations']:
            per[an['image_id']].append((cats[an['category_id']], [float(v) for v in an['bbox']]))
        for im in coco['images']:
            images.append({'split': split, 'file': im['file_name'], 'w': im['width'], 'h': im['height'],
                           'boxes': per[im['id']]})
    return images, zips


def counts_in(boxes):
    c = [0, 0, 0, 0]
    for cls, _ in boxes:
        if cls in REL:
            c[REL[cls]] += 1
    return tuple(c)


def crops(img, margin=3, min_side=120):
    """Yield (tuple, (x0, y0, x1, y1)) for crops that cut no relevant box."""
    W, H = img['w'], img['h']
    rel = [(REL[c], b) for c, b in img['boxes'] if c in REL]
    xs_lo = sorted({0} | {min(W, int(math.ceil(b[0] + b[2])) + margin) for _, b in rel})
    xs_hi = sorted({W} | {max(0, int(b[0]) - margin) for _, b in rel})
    ys_lo = sorted({0} | {min(H, int(math.ceil(b[1] + b[3])) + margin) for _, b in rel})
    ys_hi = sorted({H} | {max(0, int(b[1]) - margin) for _, b in rel})
    for x0, x1, y0, y1 in itertools.product(xs_lo, xs_hi, ys_lo, ys_hi):
        w, h = x1 - x0, y1 - y0
        if w < min_side or h < min_side or not (0.5 <= w / h <= 2.0):
            continue
        cnt = [0, 0, 0, 0]
        ok = True
        for k, (bx, by, bw, bh) in rel:
            inside = bx >= x0 and by >= y0 and bx + bw <= x1 and by + bh <= y1
            apart = bx + bw <= x0 or bx >= x1 or by + bh <= y0 or by >= y1
            if inside:
                cnt[k] += 1
            elif not apart:
                ok = False
                break
        if ok:
            yield tuple(cnt), (x0, y0, x1, y1)


def build_catalog(images):
    """tuple -> list of tiles (one per source image, the largest crop)."""
    best = {}
    for idx, img in enumerate(images):
        if not any(c in REL for c, _ in img['boxes']):
            continue
        for t, box in crops(img):
            if t == (0, 0, 0, 0):
                continue
            area = (box[2] - box[0]) * (box[3] - box[1])
            key = (t, idx)
            if key not in best or area > best[key][1]:
                best[key] = (box, area)
    cat = collections.defaultdict(list)
    for (t, idx), (box, area) in best.items():
        cat[t].append({'img': idx, 'box': box, 'area': area})
    for t in cat:
        cat[t].sort(key=lambda tile: -tile['area'])
    return cat


def fillers(images):
    """Photos without any person-related label, machinery first."""
    out = []
    for idx, img in enumerate(images):
        names = {c for c, _ in img['boxes']}
        if names & PEOPLE_HINT:
            continue
        score = 2 if names else 0  # labelled machinery / barricades beat unlabelled scenes
        if img['w'] >= 400 and img['h'] >= 300:
            score += 1
        out.append((score, img['file'], idx))
    out.sort(key=lambda x: (-x[0], x[1]))
    return [idx for _, _, idx in out]


def solve(target, cat, max_tiles=16):
    """Fewest tiles whose tuples sum to target; then most distinct source photos."""
    types = sorted(cat.keys(), key=lambda t: (-sum(t), t))
    if target == (0, 0, 0, 0):
        return []
    for limit in range(1, max_tiles + 1):
        best = None

        def bounded(i, rem, chosen):
            nonlocal best
            if len(chosen) > limit:
                return
            if rem == (0, 0, 0, 0):
                used = collections.Counter(chosen)
                distinct = sum(min(n, len(cat[t])) for t, n in used.items())
                if best is None or distinct > best[1]:
                    best = (list(chosen), distinct)
                return
            if len(chosen) == limit or i >= len(types):
                return
            t = types[i]
            if all(t[k] <= rem[k] for k in range(4)) and any(t):
                chosen.append(t)
                bounded(i, tuple(rem[k] - t[k] for k in range(4)), chosen)
                chosen.pop()
            bounded(i + 1, rem, chosen)

        bounded(0, target, [])
        if best is not None:
            return best[0]
    raise SystemExit(f'no tile combination for {target}')


def read_img(zips, img):
    return Image.open(io.BytesIO(zips[img['split']].read(img['file']))).convert('RGB')


def place(canvas, zips, img, box, cell, labels):
    x0, y0, x1, y1 = box
    cx, cy, cw, ch = cell
    tile = read_img(zips, img).crop((x0, y0, x1, y1))
    w, h = x1 - x0, y1 - y0
    s = min(cw / w, ch / h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    ox, oy = cx + (cw - nw) // 2, cy + (ch - nh) // 2
    canvas.paste(tile.resize((nw, nh), Image.LANCZOS), (ox, oy))
    for cls, (bx, by, bw, bh) in img['boxes']:
        # keep a box only if it lies inside the crop (relevant classes are guaranteed in/out);
        # non-relevant classes are clipped and kept when most of the box survives
        ix0, iy0 = max(bx, x0), max(by, y0)
        ix1, iy1 = min(bx + bw, x1), min(by + bh, y1)
        if ix1 <= ix0 or iy1 <= iy0:
            continue
        inside = (ix1 - ix0) * (iy1 - iy0) / max(1e-6, bw * bh)
        if cls in REL and inside < 0.999:
            raise SystemExit(f'relevant box cut by crop in {img["file"]}')
        if cls not in REL and inside < 0.6:
            continue
        labels.append({'cls': cls, 'xyxy': [round(ox + (ix0 - x0) * s, 1), round(oy + (iy0 - y0) * s, 1),
                                            round(ox + (ix1 - x0) * s, 1), round(oy + (iy1 - y0) * s, 1)]})


def compose(target, plan, cat, fill, images, zips):
    """Return (PIL image, labels, sources)."""
    k = len(plan)
    grid = 1 if k <= 1 else 2 if k <= 4 else 3 if k <= 9 else 4
    canvas = Image.new('RGB', (SIZE, SIZE), PAD)
    labels, sources = [], []
    cells = []
    step = SIZE // grid
    for r in range(grid):
        for c in range(grid):
            cells.append((c * step, r * step, step if c < grid - 1 else SIZE - c * step,
                          step if r < grid - 1 else SIZE - r * step))
    used = collections.Counter()
    tiles = []
    for t in plan:
        options = cat[t]
        tile = options[used[t] % len(options)]
        used[t] += 1
        tiles.append(tile)
    fill_i = 0
    while len(tiles) < len(cells):
        idx = fill[(fill_i + sum(target) * 7) % len(fill)]
        fill_i += 1
        img = images[idx]
        tiles.append({'img': idx, 'box': (0, 0, img['w'], img['h']), 'area': img['w'] * img['h']})
    # spread people tiles over the grid in a stable but non-trivial order
    order = sorted(range(len(cells)), key=lambda i: hashlib.sha256(f'{name_of(target)}:{i}'.encode()).hexdigest())
    for tile, cell_idx in zip(tiles, order):
        img = images[tile['img']]
        place(canvas, zips, img, tile['box'], cells[cell_idx], labels)
        sources.append({'split': img['split'], 'file': img['file'], 'crop_xyxy': list(tile['box']),
                        'cell': list(cells[cell_idx])})
    return canvas, labels, sources


def jpeg_bytes(im, quality=88):
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=quality, optimize=True)
    return buf.getvalue()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default='/tmp/sitegate-dataset/data')
    args = ap.parse_args()
    images, zips = load(args.data)
    cat = build_catalog(images)
    fill = fillers(images)
    os.makedirs(os.path.join(OUT, 'labels'), exist_ok=True)
    manifest = {'dataset': {
        'name': 'Construction Site Safety (Roboflow Universe, roboflow-universe-projects/construction-site-safety)',
        'url': 'https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety',
        'mirror': 'https://huggingface.co/datasets/keremberke/construction-safety-object-detection (data/train.zip, data/valid.zip)',
        'license': 'CC BY 4.0', 'splits_used': ['train', 'valid'],
        'changes': 'cropped, resized (letterbox to 640x640) and combined into mosaics; labels transformed and recounted',
    }, 'images': {}}
    for target in TARGETS:
        name = name_of(target)
        if target == (0, 0, 0, 0):
            # P = 0: one whole machinery photo, no person-related label at all
            idx = fill[0]
            img = images[idx]
            canvas = Image.new('RGB', (SIZE, SIZE), PAD)
            labels = []
            place(canvas, zips, img, (0, 0, img['w'], img['h']), (0, 0, SIZE, SIZE), labels)
            sources = [{'split': img['split'], 'file': img['file'], 'crop_xyxy': [0, 0, img['w'], img['h']],
                        'cell': [0, 0, SIZE, SIZE]}]
            plan = []
        else:
            plan = solve(target, cat)
            canvas, labels, sources = compose(target, plan, cat, fill, images, zips)
        got = counts_in([(l['cls'], None) for l in labels])
        if got != target:
            raise SystemExit(f'{name}: labels count {got} != file name {target}')
        data = jpeg_bytes(canvas)
        with open(os.path.join(OUT, f'{name}.jpg'), 'wb') as fh:
            fh.write(data)
        with open(os.path.join(OUT, 'labels', f'{name}.json'), 'w') as fh:
            json.dump({'name': name, 'size': [SIZE, SIZE], 'boxes': labels}, fh, indent=1)
        manifest['images'][name] = {
            'file': f'{name}.jpg', 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
            'label_counts': {'P': got[0], 'NH': got[1], 'NM': got[2], 'NV': got[3]},
            'tiles': len(plan) or 1, 'mosaic': len(plan) > 1, 'sources': sources,
        }
        print(f'{name:22s} tiles={len(plan) or 1:2d} bytes={len(data):6d} sources={len({s["file"] for s in sources})}')
    # G2 variants from the default-answer photo (p3): a real PNG and a real (non-JPEG/PNG) GIF
    base = Image.open(os.path.join(OUT, 'p3_nh0_nm0_nv0.jpg')).convert('RGB')
    base.save(os.path.join(OUT, 'p3_nh0_nm0_nv0.png'), 'PNG', optimize=True)
    base.resize((160, 160)).convert('P', palette=Image.ADAPTIVE).save(os.path.join(OUT, 'p3_nh0_nm0_nv0.gif'), 'GIF')
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump(manifest, fh, indent=1)
    with open(os.path.join(OUT, 'ATTRIBUTION.md'), 'w') as fh:
        fh.write(
            '# Test photo attribution\n\n'
            'All images in this folder are derived from **Construction Site Safety** by Roboflow Universe Projects, '
            '<https://universe.roboflow.com/roboflow-universe-projects/construction-site-safety>, licensed under '
            '[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Copy used: Hugging Face mirror '
            '`keremberke/construction-safety-object-detection` (train and valid splits only; the Test Set is not used).\n\n'
            'Changes: photos were cropped, letterboxed to 640 x 640 and, where one photo does not contain the required '
            'label counts, combined into 2 x 2, 3 x 3 or 4 x 4 mosaics (the same mosaic augmentation the dataset\'s '
            'Training Set uses). Labels were transformed with the image and recounted; each file name '
            '`p<P>_nh<NH>_nm<NM>_nv<NV>` equals the number of `person`, `no-hardhat`, `no-mask` and `no-safety vest` '
            'boxes in `labels/<name>.json`. Per-image sources and crop boxes are listed in `manifest.json`.\n')
    print('wrote', OUT)


if __name__ == '__main__':
    main()
