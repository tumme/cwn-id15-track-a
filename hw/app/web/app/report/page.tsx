import { ensureDatabase } from '../../lib/db';
import { rowsForDate } from '../../lib/report';
import { bangkokDate } from '../../lib/rules';
import { requirePageRole } from '../../lib/server-ui';
import { ReportView } from './ReportView';

export const dynamic = 'force-dynamic';

export default async function ReportPage() {
  await requirePageRole(['reviewer']);
  await ensureDatabase();
  const today = bangkokDate(new Date());
  const rows = await rowsForDate(today);
  return <ReportView initialDate={today} initialRows={rows} />;
}
