import { requireRole } from '../../../../../lib/auth';
import { ensureDatabase, inTransaction, query } from '../../../../../lib/db';
import { reasonOk, type FinalStatus } from '../../../../../lib/rules';

export const runtime = 'nodejs';
const allowed = new Set<FinalStatus>(['OK', 'WARN', 'ALERT', 'INVALID']);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const access = requireRole(request, ['reviewer']);
  if ('response' in access) return access.response;
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ code: 'not_found' }, { status: 404 });
  try {
    const body = await request.json() as { status?: unknown; reason?: unknown };
    if (typeof body.status !== 'string' || !allowed.has(body.status as FinalStatus)) {
      return Response.json({ code: 'bad_status', message: 'สถานะที่เลือกไม่ถูกต้อง' }, { status: 400 });
    }
    if (typeof body.reason !== 'string' || !reasonOk(body.reason)) {
      return Response.json({ code: 'reason_too_short', message: 'กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร' }, { status: 400 });
    }
    const newStatus = body.status as FinalStatus;
    const reason = body.reason.trim();
    await ensureDatabase();
    const updated = await inTransaction(async (client) => {
      const current = await client.query<{ status: string; original_status: string | null }>(
        'SELECT status, original_status FROM items WHERE id = $1 FOR UPDATE', [id],
      );
      if (!current.rows[0]) return { error: 'not_found' as const };
      const row = current.rows[0];
      if (row.status === 'QUEUED' || row.status === 'PROCESSING') return { error: 'not_final' as const };
      await client.query('INSERT INTO overrides (item_id, edited_by, status_before, status_after, reason) VALUES ($1,$2,$3,$4,$5)',
        [id, access.session.uid, row.status, newStatus, reason]);
      await client.query('UPDATE items SET status = $2 WHERE id = $1', [id, newStatus]);
      return { status: newStatus, original_status: row.original_status };
    });
    if ('error' in updated) return Response.json({ code: updated.error }, { status: updated.error === 'not_found' ? 404 : 409 });
    return Response.json(updated);
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}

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
