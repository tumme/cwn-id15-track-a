import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { query } from './db';

const scrypt = promisify(scryptCb);
export type Role = 'staff' | 'reviewer' | 'admin';
export interface Session {
  uid: number;
  username: string;
  role: Role;
  unit: string | null;
  exp: number;
}

const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
const SESSION_SECONDS = 12 * 60 * 60;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function checkPassword(password: string, encoded: string): Promise<boolean> {
  const [scheme, saltHex, expectedHex] = encoded.split(':');
  if (scheme !== 'scrypt' || !saltHex || !expectedHex) return false;
  try {
    const actual = (await scrypt(password, Buffer.from(saltHex, 'hex'), 64)) as Buffer;
    return safeEqual(actual.toString('hex'), expectedHex);
  } catch {
    return false;
  }
}

export async function authenticate(username: string, password: string): Promise<Session | null> {
  const result = await query<{ id: number; username: string; role: Role; unit_code: string | null; password_hash: string }>(
    'SELECT id, username, role, unit_code, password_hash FROM users WHERE username = $1', [username],
  );
  const user = result.rows[0];
  if (!user || !(await checkPassword(password, user.password_hash))) return null;
  return { uid: user.id, username: user.username, role: user.role, unit: user.unit_code, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS };
}

export function sessionCookie(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  const signature = createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  return `sg_session=${payload}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0 || part.slice(0, index).trim() !== name) continue;
    return part.slice(index + 1).trim();
  }
  return null;
}

export function readSession(request: Request): Session | null {
  const value = readCookie(request.headers.get('cookie'), 'sg_session');
  if (!value) return null;
  const split = value.lastIndexOf('.');
  if (split < 1) return null;
  const payload = value.slice(0, split);
  const signature = value.slice(split + 1);
  const expected = createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  if (!safeEqual(signature, expected)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Session;
    if (!decoded || !Number.isInteger(decoded.uid) || !['staff', 'reviewer', 'admin'].includes(decoded.role)) return null;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function jsonError(status: number, code: string, message?: string): Response {
  return Response.json({ code, ...(message ? { message } : {}) }, { status });
}

export function requireRole(request: Request, roles: readonly Role[]): { session: Session } | { response: Response } {
  const session = readSession(request);
  if (!session || !roles.includes(session.role)) return { response: jsonError(403, 'forbidden') };
  return { session };
}

export function testApiAccess(request: Request): Response | null {
  if (process.env.ENABLE_TEST_API !== '1') return Response.json({ code: 'not_found' }, { status: 404 });
  const supplied = request.headers.get('x-test-key') ?? '';
  const expected = process.env.TEST_KEY ?? 'hw-test-key';
  if (!safeEqual(supplied, expected)) return jsonError(403, 'forbidden');
  return null;
}

export function logoutCookie(): string {
  return 'sg_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

export function homeForRole(role: Role): string {
  if (role === 'staff') return '/submit';
  if (role === 'reviewer') return '/results';
  return '/telemetry';
}
