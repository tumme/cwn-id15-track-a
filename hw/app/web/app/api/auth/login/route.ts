import { authenticate, homeForRole, sessionCookie } from '../../../../lib/auth';
import { ensureDatabase } from '../../../../lib/db';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    await ensureDatabase();
    const body = await request.json() as { username?: unknown; password?: unknown };
    if (typeof body.username !== 'string' || typeof body.password !== 'string') {
      return Response.json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
    }
    const session = await authenticate(body.username, body.password);
    if (!session) return Response.json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
    return Response.json({ ok: true, redirect: homeForRole(session.role) }, { headers: { 'Set-Cookie': sessionCookie(session) } });
  } catch {
    return Response.json({ message: 'เข้าสู่ระบบไม่สำเร็จ' }, { status: 503 });
  }
}
