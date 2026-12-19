import { testApiAccess } from '../../../../lib/auth';
import { ensureDatabase, query } from '../../../../lib/db';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const denied = testApiAccess(request);
  if (denied) return denied;
  let body: { paused?: unknown };
  try { body = await request.json() as { paused?: unknown }; } catch { return Response.json({ code: 'bad_request' }, { status: 400 }); }
  if (typeof body.paused !== 'boolean') return Response.json({ code: 'bad_request' }, { status: 400 });
  try {
    await ensureDatabase();
    await query('UPDATE dispatcher_state SET paused = $1 WHERE id = 1', [body.paused]);
    return Response.json({ paused: body.paused });
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
