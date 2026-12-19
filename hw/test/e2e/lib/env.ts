import path from 'node:path';

/** Root of this plan's `app/` folder (= `hw/` in the repository). */
export const HW_DIR = path.resolve(__dirname, '..', '..', '..');
/** Folder that holds docker-compose.yml (`hw/app`). */
export const COMPOSE_DIR = path.join(HW_DIR, 'app');
/**
 * Single source of host ports for the whole harness AND every `docker compose` call it makes
 * (TC-BOOT-01 down/up, failover, BUG_MODE switch). Override them with the same env vars you give
 * `docker compose up` (WEB_PORT, WEB_PORT_COMPAT, NGINX_PORT); BASE_URL / NGINX_URL are derived from them.
 */
export const WEB_PORT = process.env.WEB_PORT ?? '3431';
export const WEB_PORT_COMPAT = process.env.WEB_PORT_COMPAT ?? '3432';
export const NGINX_PORT = process.env.NGINX_PORT ?? '8080';
/** Host ports of the temporary side containers (TC-G5-03, TC-NFR10-01). */
export const SIDE_PORT_A = Number(process.env.SIDE_PORT_A ?? '3491');
export const SIDE_PORT_B = Number(process.env.SIDE_PORT_B ?? '3492');
export const BASE_URL = `http://127.0.0.1:${WEB_PORT}`;
export const NGINX_URL = `http://127.0.0.1:${NGINX_PORT}`;
if (process.env.BASE_URL && new URL(process.env.BASE_URL).port !== WEB_PORT) {
  throw new Error(`BASE_URL (${process.env.BASE_URL}) does not match WEB_PORT=${WEB_PORT}; set WEB_PORT instead of BASE_URL`);
}
export const TEST_KEY = process.env.TEST_KEY ?? 'hw-test-key';
export const PASSWORD = 'Hw-test-pass';
/** BUG_HUNT=1: the web runs with BUG_MODE=1 (phase D5). Results go to test/evidence/bughunt. */
export const BUG_HUNT = process.env.BUG_HUNT === '1';
export const MODE = BUG_HUNT ? 'bughunt' : 'acceptance';
export const RUN_DIR = path.join(HW_DIR, 'test', 'evidence', BUG_HUNT ? 'bughunt' : 'acceptance');
/** GIFs of the acceptance run go to hw/evidence/gif (D4); bug-hunt GIFs stay with the bug-hunt evidence. */
export const GIF_DIR = BUG_HUNT ? path.join(RUN_DIR, 'gif') : path.join(HW_DIR, 'evidence', 'gif');
export const ACCESS_LOG = path.join(COMPOSE_DIR, 'logs', 'nginx_access.log');
export const ERROR_LOG = path.join(COMPOSE_DIR, 'logs', 'nginx_error.log');
/** Host ports used by this checkout (3430 may be taken by another track on the same machine). */
export const COMPOSE_ENV: Record<string, string> = {
  WEB_PORT,
  WEB_PORT_COMPAT,
  NGINX_PORT,
  // keep the mode of this run when a TC recreates containers (boot, failover, config cases)
  BUG_MODE: process.env.BUG_HUNT === '1' ? '1' : '0',
};
export const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;
