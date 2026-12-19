import { requireRole } from '../../../lib/auth';
import { ensureDatabase, query } from '../../../lib/db';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const access = requireRole(request, ['staff', 'reviewer']);
  if ('response' in access) return access.response;
  try {
    await ensureDatabase();
    const values = access.session.role === 'staff' ? [access.session.unit] : [];
    const result = await query(
      `SELECT i.id::text AS id, i.filename AS item, i.unit_code AS unit, i.urgent,
              i.status, i.original_status, i.seq, i.attempts, i.x_upstream AS upstream,
              i.request_id, i.p_count AS "P", i.nh_count AS "NH", i.nm_count AS "NM", i.nv_count AS "NV",
              i.last_error, i.received_at
         FROM items i
        ${access.session.role === 'staff' ? 'WHERE i.unit_code = $1' : ''}
        ORDER BY i.received_at DESC, i.id DESC`,
      values,
    );
    return Response.json(result.rows);
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
