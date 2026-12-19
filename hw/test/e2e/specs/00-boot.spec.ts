import { spawn } from 'node:child_process';
import { test } from '../lib/tc';
import { compose } from '../lib/docker';
import { BASE_URL, COMPOSE_DIR, COMPOSE_ENV, NGINX_PORT, WEB_PORT, WEB_PORT_COMPAT } from '../lib/env';
import { evidencePage } from '../lib/ui';

/** Run a compose command, streaming its output into `log`. */
function run(args: string[], log: string[]): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn('docker', ['compose', ...args], { cwd: COMPOSE_DIR, env: { ...process.env, ...COMPOSE_ENV } });
    const add = (b: Buffer) => b.toString().split(/\r?\n/).filter(Boolean).forEach((l) => log.push(l.slice(0, 140)));
    p.stdout.on('data', add);
    p.stderr.on('data', add);
    p.on('close', (code) => resolve(code ?? 1));
  });
}

test('TC-BOOT-01 compose down/up --build: 5 services up, /api/health 200 within 600 s', async ({ tc }) => {
  test.setTimeout(900_000);
  const log: string[] = [];
  const t0 = Date.now();
  let healthAt = 0;
  let health = '';
  const show = async (phase: string) => {
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    await evidencePage(tc, `TC-BOOT-01 · ${phase}`, [
      ['directory', 'hw/app'],
      ['command', `docker compose down → docker compose up -d --build (WEB_PORT=${WEB_PORT}, WEB_PORT_COMPAT=${WEB_PORT_COMPAT}, NGINX_PORT=${NGINX_PORT}; same env as the harness BASE_URL ${BASE_URL})`],
      ['elapsed', `${secs} s`],
      ['GET /api/health', health || 'waiting'],
    ], log.slice(-14).join('\n'));
  };
  await tc.step('docker compose down (volumes kept)');
  const down = run(['down'], log);
  while ((await Promise.race([down, new Promise<null>((r) => setTimeout(() => r(null), 1000))])) === null) await show('down');
  await tc.step('docker compose up -d --build');
  const t1 = Date.now();
  const up = run(['up', '-d', '--build'], log);
  let upCode: number | null = null;
  void up.then((c) => { upCode = c; });
  while (Date.now() - t1 < 600_000) {
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      health = `HTTP ${r.status} ${await r.text()}`;
      if (r.status === 200 && upCode !== null) {
        healthAt = (Date.now() - t1) / 1000;
        break;
      }
    } catch {
      health = 'connection refused';
    }
    await show('up');
  }
  if (upCode === null) await up;
  await show('healthy');
  tc.note('up_exit', upCode);
  tc.note('seconds_to_health', healthAt);
  await tc.eq('compose up exit code', upCode, 0);
  await tc.truthy('/api/health 200 {"status":"ok"} within 600 s', healthAt > 0 && healthAt <= 600, `${healthAt.toFixed(1)} s`);
  const ps = compose(['ps', '--format', 'json']).trim();
  const svcs = (ps.startsWith('[') ? JSON.parse(ps) : ps.split('\n').map((l) => JSON.parse(l))) as Array<{ Service: string; State: string; Health: string }>;
  const table = svcs.map((s) => [s.Service, `${s.State}${s.Health ? ` (${s.Health})` : ''}`] as [string, string]).sort();
  tc.note('services', table);
  await evidencePage(tc, `TC-BOOT-01 · healthy after ${healthAt.toFixed(1)} s`, table);
  await tc.eq('services', table.map((t) => t[0]), ['db', 'mock-ai-0', 'mock-ai-1', 'nginx', 'web']);
  await tc.eq('all running', svcs.every((s) => s.State === 'running'), true);
  for (const s of ['db', 'mock-ai-0', 'mock-ai-1', 'nginx']) {
    await tc.eq(`${s} healthy`, svcs.find((x) => x.Service === s)?.Health, 'healthy');
  }
  await tc.goto('/login');
  await tc.page.waitForTimeout(1000);
});
