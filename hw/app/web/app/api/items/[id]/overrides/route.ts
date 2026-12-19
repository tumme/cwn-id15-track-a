import { requireRole } from '../../../../../lib/auth';
import { ensureDatabase, query } from '../../../../../lib/db';

export const runtime = 'nodejs';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const access = requireRole(request, ['reviewer']);
  if ('response' in access) return access.response;
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ code: 'not_found' }, { status: 404 });
  try {
    await ensureDatabase();
    const exists = await query('SELECT 1 FROM items WHERE id = $1', [id]);
    if (!exists.rowCount) return Response.json({ code: 'not_found' }, { status: 404 });
    const result = await query(
      `SELECT o.id::text AS id, o.status_before, o.status_after, o.reason, o.edited_at, u.username AS edited_by
         FROM overrides o JOIN users u ON u.id = o.edited_by WHERE o.item_id = $1 ORDER BY o.edited_at, o.id`, [id],
    );
    return Response.json(result.rows);
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
