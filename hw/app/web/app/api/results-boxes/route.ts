import { requireRole } from '../../../lib/auth';
import { ensureDatabase, query } from '../../../lib/db';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const access = requireRole(request, ['staff', 'reviewer']);
  if ('response' in access) return access.response;

  try {
    await ensureDatabase();
    const values = access.session.role === 'staff' ? [access.session.unit] : [];
    const result = await query<{ id: string; raw: unknown }>(
      `SELECT i.id::text AS id, i.raw
         FROM items i
        WHERE i.raw IS NOT NULL
        ${access.session.role === 'staff' ? 'AND i.unit_code = $1' : ''}`,
      values,
    );
    const byId: Record<string, unknown> = {};
    for (const row of result.rows) {
      byId[row.id] = row.raw;
    }
    return Response.json(byId);
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
