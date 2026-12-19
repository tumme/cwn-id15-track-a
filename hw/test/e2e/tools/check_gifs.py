#!/usr/bin/env python3
"""Check every GIF in evidence/gif against the homework limits (10 fps, 960 px wide, <= 3 MB, <= 20 s).

Decodes every frame with Pillow (proves the file is a valid GIF) and prints a Markdown table.
Usage: .venv/bin/python -I tools/check_gifs.py [GIF_DIR] [--frames OUT_DIR]   (exit 1 if any GIF breaks a limit)
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]
frames_out = None
if '--frames' in argv:
    i = argv.index('--frames')
    frames_out = argv[i + 1]
    del argv[i:i + 2]
gif_dir = argv[0] if argv else os.path.normpath(os.path.join(HERE, '..', '..', '..', 'evidence', 'gif'))
bad = 0
total = 0
print('| GIF | bytes | width x height | frames | fps | seconds | OK |')
print('|---|---:|---|---:|---:|---:|---|')
for name in sorted(os.listdir(gif_dir)):
    if not name.endswith('.gif'):
        continue
    p = os.path.join(gif_dir, name)
    size = os.path.getsize(p)
    total += size
    im = Image.open(p)
    n, ms, delays = 0, 0, set()
    try:
        while True:
            d = im.info.get('duration', 0)
            delays.add(d)
            ms += d
            im.convert('RGB')
            if frames_out and n in (0, im.n_frames // 2, im.n_frames - 1):
                os.makedirs(frames_out, exist_ok=True)
                im.convert('RGB').save(os.path.join(frames_out, f'{name[:-4]}_{n:03d}.jpg'), quality=80)
            n += 1
            im.seek(im.tell() + 1)
    except EOFError:
        pass
    fps = 1000 / next(iter(delays)) if len(delays) == 1 else 0
    ok = im.width == 960 and size <= 3 * 1024 * 1024 and ms <= 20000 and delays == {100}
    bad += not ok
    print(f'| {name} | {size:,} | {im.width} x {im.height} | {n} | {fps:g} | {ms / 1000:.1f} | {"yes" if ok else "NO"} |')
print(f'\n{bad} GIF(s) outside the limits · total {total / 1048576:.1f} MB')
sys.exit(1 if bad else 0)
