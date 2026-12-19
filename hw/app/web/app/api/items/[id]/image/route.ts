import { requireRole } from '../../../../../lib/auth';
import { ensureDatabase, query } from '../../../../../lib/db';

export const runtime = 'nodejs';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const access = requireRole(request, ['staff', 'reviewer']);
  if ('response' in access) return access.response;

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ code: 'not_found' }, { status: 404 });

  try {
    await ensureDatabase();
    const result = access.session.role === 'staff'
      ? await query<{ mime: string; bytes: Buffer }>(
          `SELECT b.mime, b.bytes
             FROM item_blobs b
             JOIN items i ON i.id = b.item_id
            WHERE b.item_id = $1 AND i.unit_code = $2`,
          [id, access.session.unit],
        )
      : await query<{ mime: string; bytes: Buffer }>(
          'SELECT mime, bytes FROM item_blobs WHERE item_id = $1',
          [id],
        );

    const row = result.rows[0];
    if (!row) return Response.json({ code: 'not_found' }, { status: 404 });
    return new Response(new Uint8Array(row.bytes), {
      headers: {
        'Content-Type': row.mime,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
