import fs from 'node:fs';
import path from 'node:path';

/**
 * Test images = real photos from Roboflow Universe "construction-site-safety" (CC BY 4.0),
 * built by tools/build_fixtures.py. Each base photo `p<P>_nh<NH>_nm<NM>_nv<NV>.jpg` has labels whose
 * Person / NO-Hardhat / NO-Mask / NO-Safety Vest counts equal the numbers in its name, so an upload
 * named `p5_nh1_nm0_nv0_r1b.jpg` carries the photo whose labels really are P=5 NH=1 NM=0 NV=0.
 * Names outside the pattern (gate.jpg, IMG_0001.png) get the default answer p3_nh0_nm0_nv0 and its photo.
 */
export const REAL_DIR = path.resolve(__dirname, '..', 'fixtures', 'real');
const NAME_RE = /^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?:_.*)?$/i;

interface ManifestEntry {
  file: string;
  bytes: number;
  sha256: string;
  label_counts: { P: number; NH: number; NM: number; NV: number };
  tiles: number;
  mosaic: boolean;
  sources: Array<{ split: string; file: string; crop_xyxy: number[] }>;
}
const manifest = JSON.parse(fs.readFileSync(path.join(REAL_DIR, 'manifest.json'), 'utf8')) as {
  images: Record<string, ManifestEntry>;
};

export interface Upload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export type Counts = { P: number; NH: number; NM: number; NV: number };

/** Mock answer for a file name (same regex as the mock and docs/TEST-DATA.md §1). */
export function answerFor(name: string): Counts {
  const stem = path.basename(name).replace(/\.[^.]+$/, '').toLowerCase();
  const m = NAME_RE.exec(stem);
  if (!m) return { P: 3, NH: 0, NM: 0, NV: 0 };
  return { P: Number(m[1]), NH: Number(m[2]), NM: Number(m[3]), NV: Number(m[4]) };
}

export function baseFor(name: string): string {
  const a = answerFor(name);
  return `p${a.P}_nh${a.NH}_nm${a.NM}_nv${a.NV}`;
}

/** Labels of the real photo used for this upload name (throws if no labelled photo exists). */
export function photoLabels(name: string): Counts & { mosaic: boolean; tiles: number; sources: string[] } {
  const base = baseFor(name);
  const entry = manifest.images[base];
  if (!entry) throw new Error(`no real dataset photo whose labels give ${base} (needed for ${name})`);
  return { ...entry.label_counts, mosaic: entry.mosaic, tiles: entry.tiles, sources: entry.sources.map((s) => s.file) };
}

const cache = new Map<string, Buffer>();
function read(file: string): Buffer {
  let b = cache.get(file);
  if (!b) {
    b = fs.readFileSync(path.join(REAL_DIR, file));
    cache.set(file, b);
  }
  return b;
}

/** A real photo uploaded under `name` (JPEG, or PNG when the name ends in .png). */
export function photo(name: string): Upload {
  const base = baseFor(name);
  const labels = photoLabels(name);
  const want = answerFor(name);
  if (labels.P !== want.P || labels.NH !== want.NH || labels.NM !== want.NM || labels.NV !== want.NV) {
    throw new Error(`photo labels for ${name} do not match the file name`);
  }
  if (name.toLowerCase().endsWith('.png')) {
    if (base !== 'p3_nh0_nm0_nv0') throw new Error('only the p3 photo has a PNG variant');
    return { name, mimeType: 'image/png', buffer: read('p3_nh0_nm0_nv0.png') };
  }
  return { name, mimeType: 'image/jpeg', buffer: read(`${base}.jpg`) };
}

/** `count` photos named `<base>_<tag>NN.jpg` (NN from `start`). */
export function series(base: string, tag: string, count: number, start = 1): Upload[] {
  return Array.from({ length: count }, (_, i) => photo(`${base}_${tag}${String(start + i).padStart(2, '0')}.jpg`));
}

/**
 * Real JPEG photo padded to exactly `size` bytes with COM segments right after SOI
 * (still a valid JPEG; same method as docs/tools/verify_test_data.py). Generated at run time, never committed.
 */
export function paddedJpeg(name: string, size: number): Upload {
  const src = photo(name).buffer;
  if (src[0] !== 0xff || src[1] !== 0xd8) throw new Error('not a JPEG');
  let rem = size - src.length;
  if (rem < 4) throw new Error('target size too small');
  const parts: Buffer[] = [src.subarray(0, 2)];
  const filler = Buffer.from('SiteGate G2 boundary padding / real photo CC BY 4.0 / ');
  while (rem > 0) {
    let payload = Math.min(65533, rem - 4);
    const left = rem - (payload + 4);
    if (left > 0 && left < 4) payload -= 4;
    const seg = Buffer.alloc(payload + 4);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg.writeUInt16BE(payload + 2, 2);
    for (let i = 0; i < payload; i += 1) seg[4 + i] = filler[i % filler.length];
    parts.push(seg);
    rem -= payload + 4;
  }
  parts.push(src.subarray(2));
  const buffer = Buffer.concat(parts);
  if (buffer.length !== size) throw new Error(`padding produced ${buffer.length} bytes, wanted ${size}`);
  return { name, mimeType: 'image/jpeg', buffer };
}

/** Real GIF made from the p3 photo (G2: GIF must be rejected). */
export function realGif(name: string): Upload {
  return { name, mimeType: 'image/gif', buffer: read('p3_nh0_nm0_nv0.gif') };
}

/** Valid JPEG bytes from a real photo but with a disallowed extension (G2 extension check). */
export function jpegNamed(name: string, jpegFrom = 'p3_nh0_nm0_nv0.jpg'): Upload {
  return { name, mimeType: 'image/gif', buffer: photo(jpegFrom).buffer };
}

/** Text bytes named like a JPEG (G2 magic-byte check). */
export function fakeJpeg(name: string): Upload {
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from('not an image') };
}

export const MAX_BYTES = 5 * 1024 * 1024;
