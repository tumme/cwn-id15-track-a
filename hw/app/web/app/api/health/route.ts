import { ensureDatabase, query } from '../../../lib/db';

export const runtime = 'nodejs';

export async function GET(): Promise<Response> {
  try {
    await ensureDatabase();
    await query('SELECT 1');
    return Response.json({ status: 'ok' });
  } catch {
    return Response.json({ status: 'db_down' }, { status: 503 });
  }
}
