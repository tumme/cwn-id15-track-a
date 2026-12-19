import fs from 'node:fs';
import path from 'node:path';
import type { CDPSession, Page } from '@playwright/test';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const jpeg = require('jpeg-js') as { decode: (b: Buffer, o: object) => { width: number; height: number; data: Uint8Array } };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { GIFEncoder, quantize, applyPalette } = require('gifenc') as {
  GIFEncoder: () => {
    writeFrame: (index: Uint8Array, w: number, h: number, o: object) => void;
    finish: () => void;
    bytes: () => Uint8Array;
  };
  quantize: (rgba: Uint8Array, max: number, o?: object) => number[][];
  applyPalette: (rgba: Uint8Array, palette: number[][], format?: string) => Uint8Array;
};

/** Homework limits for Test Case GIFs: 10 fps, 960 px wide, <= 3 MB, <= 20 s. */
export const GIF_FPS = 10;
export const GIF_WIDTH = 960;
export const GIF_MAX_BYTES = 3 * 1024 * 1024;
export const GIF_MAX_FRAMES = 195; // 19.5 s at 10 fps

export interface GifStats {
  file: string;
  bytes: number;
  frames: number;
  width: number;
  height: number;
  fps: number;
  gif_seconds: number;
  real_seconds: number;
  speedup: number;
  colors: number;
}

interface Frame {
  t: number;
  jpg: Buffer;
}

/**
 * Records the page with the CDP screencast (frames arrive only when pixels change), then samples
 * the timeline every 100 ms. Runs longer than 19.5 s are sampled evenly into 195 frames (time-lapse;
 * the on-page HUD keeps showing real elapsed seconds). Unchanged pixels are written as transparent
 * (dispose = 1) so static UI costs almost nothing.
 */
export class GifRecorder {
  private frames: Frame[] = [];
  private cdp: CDPSession | null = null;
  private tStop = 0;

  constructor(private readonly page: Page) {}

  async start(): Promise<void> {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', (f: { data: string; sessionId: number }) => {
      const t = Date.now() / 1000;
      const jpg = Buffer.from(f.data, 'base64');
      const last = this.frames[this.frames.length - 1];
      if (last && t - last.t < 0.05) last.jpg = jpg;
      else this.frames.push({ t, jpg });
      if (this.frames.length > 2400) this.frames = this.frames.filter((_, i) => i % 2 === 0 || i === this.frames.length - 1);
      this.cdp?.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
    });
    await this.cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 85,
      maxWidth: GIF_WIDTH,
      maxHeight: 1200,
      everyNthFrame: 1,
    });
  }

  /** Grab one frame directly (used for the first and last frame so both are always present). */
  async snap(): Promise<void> {
    try {
      const jpg = await this.page.screenshot({ type: 'jpeg', quality: 85, timeout: 5000 });
      this.frames.push({ t: Date.now() / 1000, jpg });
    } catch {
      /* page closed or busy */
    }
  }

  async stop(): Promise<void> {
    await this.snap();
    this.tStop = Date.now() / 1000;
    try {
      await this.cdp?.send('Page.stopScreencast');
      await this.cdp?.detach();
    } catch {
      /* ignore */
    }
    this.cdp = null;
  }

  encode(file: string): GifStats {
    const frames = [...this.frames].sort((a, b) => a.t - b.t);
    if (frames.length === 0) throw new Error('no frames recorded');
    const t0 = frames[0].t;
    const real = Math.max(0.1, Math.max(this.tStop, frames[frames.length - 1].t) - t0);
    let n = Math.floor(real * GIF_FPS) + 1;
    let step = 1 / GIF_FPS;
    if (n > GIF_MAX_FRAMES) {
      n = GIF_MAX_FRAMES;
      step = real / (n - 1);
    }
    const picks: number[] = [];
    let j = 0;
    for (let i = 0; i < n; i += 1) {
      const ti = t0 + i * step;
      while (j + 1 < frames.length && frames[j + 1].t <= ti + 1e-6) j += 1;
      picks.push(j);
    }
    picks[n - 1] = frames.length - 1;

    let out: Uint8Array | null = null;
    let colors = 256;
    for (const [maxColors, thresh] of [[256, 6], [128, 10], [64, 16], [32, 24]] as const) {
      out = this.encodeOnce(frames, picks, maxColors, thresh);
      colors = maxColors;
      if (out.length <= GIF_MAX_BYTES - 64 * 1024) break;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, out!);
    const first = jpeg.decode(frames[picks[0]].jpg, { useTArray: true, formatAsRGBA: true });
    return {
      file,
      bytes: out!.length,
      frames: n,
      width: first.width,
      height: first.height,
      fps: GIF_FPS,
      gif_seconds: Number((n / GIF_FPS).toFixed(1)),
      real_seconds: Number(real.toFixed(1)),
      speedup: Number(Math.max(1, real / (n / GIF_FPS)).toFixed(2)),
      colors,
    };
  }

  private encodeOnce(frames: Frame[], picks: number[], maxColors: number, thresh: number): Uint8Array {
    const enc = GIFEncoder();
    let W = 0;
    let H = 0;
    let prevSrc = new Uint8Array(0);
    let prevPick = -1;
    let blank: Uint8Array | null = null;
    const blankPalette = [[0, 0, 0], [255, 0, 255], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < picks.length; i += 1) {
      const p = picks[i];
      if (i > 0 && p === prevPick) {
        enc.writeFrame(blank!, W, H, { palette: blankPalette, delay: 100, transparent: true, transparentIndex: 1, dispose: 1, colorDepth: 2 });
        continue;
      }
      prevPick = p;
      const img = decodeTo(frames[p].jpg, W, H);
      if (i === 0) {
        W = img.width;
        H = img.height;
        blank = new Uint8Array(W * H).fill(1);
      }
      const px = W * H;
      const mask = new Uint8Array(px);
      let changed = 0;
      // change = differs from the previous *source* frame (unchanged JPEG blocks decode identically),
      // so static pixels keep their already-drawn colour exactly and nothing ghosts or drifts
      for (let k = 0; k < px; k += 1) {
        const d = i === 0 ? 1e9 : Math.abs(img.data[4 * k] - prevSrc[4 * k]) + Math.abs(img.data[4 * k + 1] - prevSrc[4 * k + 1]) + Math.abs(img.data[4 * k + 2] - prevSrc[4 * k + 2]);
        if (d > thresh) {
          mask[k] = 1;
          changed += 1;
        }
      }
      prevSrc = img.data;
      if (changed === 0) {
        enc.writeFrame(blank!, W, H, { palette: blankPalette, delay: 100, transparent: true, transparentIndex: 1, dispose: 1, colorDepth: 2 });
        continue;
      }
      const stride = Math.max(1, Math.floor(changed / 60000));
      const sample = new Uint8Array(Math.ceil(changed / stride) * 4);
      let s = 0;
      let c = 0;
      for (let k = 0; k < px; k += 1) {
        if (!mask[k]) continue;
        if (c % stride === 0 && s + 4 <= sample.length) {
          sample.set(img.data.subarray(4 * k, 4 * k + 4), s);
          s += 4;
        }
        c += 1;
      }
      const palette = quantize(sample.subarray(0, s), i === 0 ? maxColors : maxColors - 1, { format: 'rgb565' });
      const index = applyPalette(img.data, palette, 'rgb565');
      const tIdx = palette.length;
      if (i > 0) {
        for (let k = 0; k < px; k += 1) if (!mask[k]) index[k] = tIdx;
        palette.push([255, 0, 255]);
      }
      while (palette.length < 4 || (palette.length & (palette.length - 1)) !== 0) palette.push([0, 0, 0]);
      const depth = Math.max(2, Math.ceil(Math.log2(palette.length)));
      enc.writeFrame(index, W, H, {
        palette,
        delay: 100,
        transparent: i > 0,
        transparentIndex: i > 0 ? tIdx : 0,
        dispose: 1,
        colorDepth: depth,
        repeat: 0,
      });
    }
    enc.finish();
    return enc.bytes();
  }
}

/** Decode a JPEG frame; if its size differs from the GIF canvas, resample (nearest) onto it. */
function decodeTo(jpg: Buffer, W: number, H: number): { width: number; height: number; data: Uint8Array } {
  const img = jpeg.decode(jpg, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
  if (W === 0 || (img.width === W && img.height === H)) return img;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    const sy = Math.min(img.height - 1, Math.floor((y * img.height) / H));
    for (let x = 0; x < W; x += 1) {
      const sx = Math.min(img.width - 1, Math.floor((x * img.width) / W));
      out.set(img.data.subarray(4 * (sy * img.width + sx), 4 * (sy * img.width + sx) + 4), 4 * (y * W + x));
    }
  }
  return { width: W, height: H, data: out };
}
