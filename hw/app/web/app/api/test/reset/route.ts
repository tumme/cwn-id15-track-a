import { testApiAccess } from '../../../../lib/auth';
import { ensureDatabase, resetDatabase } from '../../../../lib/db';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const denied = testApiAccess(request);
  if (denied) return denied;
  try {
    await ensureDatabase();
    await resetDatabase();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
