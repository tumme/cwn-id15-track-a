import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { ACCESS_LOG, BASE_URL, COMPOSE_DIR, COMPOSE_ENV, ERROR_LOG } from './env';

/** Run `docker compose …` in hw/app with this checkout's host ports. */
export function compose(args: string[], extraEnv: Record<string, string> = {}, timeoutMs = 600_000): string {
  return execFileSync('docker', ['compose', ...args], {
    cwd: COMPOSE_DIR,
    env: { ...process.env, ...COMPOSE_ENV, ...extraEnv },
    encoding: 'utf8',
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function docker(args: string[], timeoutMs = 120_000, env: Record<string, string> = {}): string {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
}

/** psql in the db container (tab-separated, no header). */
export function sql(statement: string, db = 'sitegate'): string[][] {
  const out = compose(['exec', '-T', 'db', 'psql', '-U', 'sitegate', '-d', db, '-At', '-F', '\t', '-c', statement]);
  return out.split('\n').filter((l) => l.length > 0).map((l) => l.split('\t'));
}

export interface AccessLine {
  request_id: string;
  msec: string;
  upstream_addr: string;
  upstream_response_time: string;
  request_time: string;
  status: string;
  method: string;
  uri: string;
  tag: string;
  fields: number;
}

export function accessLog(): AccessLine[] {
  if (!fs.existsSync(ACCESS_LOG)) return [];
  return fs.readFileSync(ACCESS_LOG, 'utf8').split('\n').filter(Boolean).map((line) => {
    const f = line.split('|');
    return {
      request_id: f[0], msec: f[1], upstream_addr: f[2], upstream_response_time: f[3], request_time: f[4],
      status: f[5], method: f[6], uri: f[7], tag: f[8], fields: f.length,
    };
  });
}

export function logSize(file: string): number {
  return fs.existsSync(file) ? fs.statSync(file).size : 0;
}

export function logTail(file: string, fromByte: number): string {
  if (!fs.existsSync(file)) return '';
  const buf = fs.readFileSync(file);
  return buf.subarray(Math.min(fromByte, buf.length)).toString('utf8');
}

export { ACCESS_LOG, ERROR_LOG };

/** Wait until GET /api/health answers 200 {"status":"ok"}; returns seconds waited. */
export async function waitHealthy(timeoutMs = 600_000, base = BASE_URL): Promise<number> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.status === 200) {
        const body = (await r.json()) as { status?: string };
        if (body.status === 'ok') return (Date.now() - t0) / 1000;
      }
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`health not ok after ${timeoutMs} ms`);
}

/** Recreate only the web service with a different BUG_MODE (no rebuild). */
export async function setBugMode(mode: '0' | '1'): Promise<void> {
  compose(['up', '-d', '--no-build', '--no-deps', 'web'], { BUG_MODE: mode });
  await waitHealthy(180_000);
}

export function webEnv(name: string): string {
  return docker(['exec', 'app-web-1', 'printenv', name]).trim();
}
