import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readSession, type Role, type Session } from './auth';

export async function getServerSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('sg_session')?.value;
  if (!token) return null;
  const req = new Request('http://localhost', {
    headers: { cookie: `sg_session=${token}` },
  });
  return readSession(req);
}

export async function requirePageRole(roles: readonly Role[]): Promise<Session> {
  const session = await getServerSession();
  if (!session) redirect('/login');
  if (!roles.includes(session.role)) redirect('/login?denied=1');
  return session;
}

function readGitCommit(): string | null {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const headPath = path.join(dir, '.git', 'HEAD');
    if (existsSync(headPath)) {
      try {
        const head = readFileSync(headPath, 'utf8').trim();
        if (!head) return null;
        if (head.startsWith('ref: ')) {
          const refPath = path.join(dir, '.git', head.slice(5).trim());
          if (existsSync(refPath)) {
            return readFileSync(refPath, 'utf8').trim();
          }
          // fresh clones keep refs in .git/packed-refs ("<sha> <ref>")
          const packed = path.join(dir, '.git', 'packed-refs');
          if (existsSync(packed)) {
            const ref = head.slice(5).trim();
            const line = readFileSync(packed, 'utf8').split('\n').find((l) => l.endsWith(` ${ref}`));
            if (line) return line.split(' ')[0];
          }
          return null;
        }
        return head;
      } catch {
        return null;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function getBuildStamp(): string {
  const tag = process.env.STUDENT_TAG || 'hw-15a-c3bv3n';
  const mode = process.env.AI_MODE || 'mock';
  const rawCommit = (process.env.GIT_COMMIT || process.env.GITHUB_SHA || readGitCommit() || 'nogit').trim();
  const commit = rawCommit === 'nogit' || rawCommit.length <= 7 ? rawCommit : rawCommit.slice(0, 7);
  const utc = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const instanceId = process.env.INSTANCE_ID?.trim();
  if (mode === 'gpu' || instanceId) {
    return `${tag} · ${mode} · ${commit} · ${utc} · ${instanceId || 'gpu'}`;
  }
  return `${tag} · ${mode} · ${commit} · ${utc}`;
}
