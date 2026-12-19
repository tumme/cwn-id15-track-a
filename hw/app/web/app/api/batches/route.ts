import { admitNormal, QUEUE_CAP, retryAfterSeconds, validateBatch, type BatchFile } from '../../../lib/rules';
import { ensureDatabase, inTransaction } from '../../../lib/db';
import { requireRole } from '../../../lib/auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

class QueueFull extends Error {
  constructor(readonly retryAfter: number) { super('queue_full'); }
}

function isUpload(value: FormDataEntryValue | null): value is File {
  return value !== null && typeof value !== 'string' && typeof value.arrayBuffer === 'function' && typeof value.name === 'string';
}

export async function POST(request: Request): Promise<Response> {
  const access = requireRole(request, ['staff']);
  if ('response' in access) return access.response;
  const session = access.session;
  if (!session.unit) return Response.json({ code: 'forbidden' }, { status: 403 });

  try {
    await ensureDatabase();
    const form = await request.formData();
    const values = [...form.getAll('files'), ...form.getAll('file')];
    const files = values.filter(isUpload);
    const urgentValue = form.get('urgent');
    const urgent = urgentValue === 'true' || urgentValue === 'on' || urgentValue === '1';
    const validation = await validateBatch(files as BatchFile[], urgent);
    if (!validation.ok) return Response.json({ code: validation.code, message: validation.message }, { status: 400 });

    const inserted = await inTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(70706)');
      if (!urgent) {
        const count = await client.query<{ pending: number }>(
          "SELECT count(*)::int AS pending FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')",
        );
        const pending = count.rows[0]?.pending ?? 0;
        if (!admitNormal(pending, files.length)) throw new QueueFull(retryAfterSeconds(pending, files.length));
      }

      const batch = await client.query<{ id: string }>(
        'INSERT INTO batches (unit_code, submitted_by, urgent, item_count) VALUES ($1,$2,$3,$4) RETURNING id',
        [session.unit, session.uid, urgent, files.length],
      );
      const batchId = batch.rows[0].id;
      const result: Array<{ id: string; item: string }> = [];
      for (const file of files) {
        const bytes = Buffer.from(await file.arrayBuffer());
        const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        const mime = png ? 'image/png' : 'image/jpeg';
        const row = await client.query<{ id: string }>(
          `WITH received AS (SELECT clock_timestamp() AS ts)
           INSERT INTO items (batch_id, unit_code, filename, urgent, received_at, submit_date)
           SELECT $1, $2, $3, $4, ts, (ts AT TIME ZONE 'Asia/Bangkok')::date FROM received
           RETURNING id`,
          [batchId, session.unit, file.name, urgent],
        );
        const id = row.rows[0].id;
        await client.query('INSERT INTO item_blobs (item_id, mime, size_bytes, bytes) VALUES ($1,$2,$3,$4)', [id, mime, bytes.length, bytes]);
        result.push({ id, item: file.name });
      }
      return { batch_id: batchId, items: result };
    });
    return Response.json(inserted, { status: 201 });
  } catch (error) {
    if (error instanceof QueueFull) {
      return Response.json(
        { code: 'queue_full', message: `คิวงานปกติเต็ม (P + n เกิน ${QUEUE_CAP}) ลองใหม่ใน ${error.retryAfter} วินาที`, retry_after: error.retryAfter },
        { status: 429, headers: { 'Retry-After': String(error.retryAfter) } },
      );
    }
    return Response.json({ code: 'bad_request', message: 'ไม่สามารถรับชุดภาพได้' }, { status: 400 });
  }
}
