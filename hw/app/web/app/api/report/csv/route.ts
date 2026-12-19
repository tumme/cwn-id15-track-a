import { requireRole } from '../../../../lib/auth';
import { ensureDatabase } from '../../../../lib/db';
import { csvReport } from '../../../../lib/rules';
import { requestedDate, rowsForDate } from '../../../../lib/report';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const access = requireRole(request, ['reviewer']);
  if ('response' in access) return access.response;
  const date = requestedDate(request);
  if (!date) return Response.json({ code: 'bad_date' }, { status: 400 });
  try {
    await ensureDatabase();
    const rows = await rowsForDate(date);
    const csv = csvReport(rows);
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="sitegate-report-${date}.csv"`,
      },
    });
  } catch {
    return Response.json({ code: 'db_down' }, { status: 503 });
  }
}
