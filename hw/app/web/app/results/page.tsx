import { ensureDatabase, query } from '../../lib/db';
import { requirePageRole } from '../../lib/server-ui';
import type { ItemSummary, RawDetection } from '../../lib/ui';
import { ResultsView } from './ResultsView';

export const dynamic = 'force-dynamic';

export default async function ResultsPage() {
  const session = await requirePageRole(['staff', 'reviewer']);
  await ensureDatabase();

  const values = session.role === 'staff' ? [session.unit] : [];
  const result = await query<ItemSummary & { raw: RawDetection | null }>(
    `SELECT i.id::text AS id, i.filename AS item, i.unit_code AS unit, i.urgent,
            i.status, i.original_status, i.seq, i.attempts, i.x_upstream AS upstream,
            i.request_id, i.p_count AS "P", i.nh_count AS "NH", i.nm_count AS "NM", i.nv_count AS "NV",
            i.last_error, i.received_at::text AS received_at, i.raw
       FROM items i
      ${session.role === 'staff' ? 'WHERE i.unit_code = $1' : ''}
      ORDER BY i.received_at DESC, i.id DESC`,
    values,
  );

  const initialBoxes: Record<string, RawDetection> = {};
  const initialItems: ItemSummary[] = result.rows.map(({ raw, ...rest }) => {
    if (raw) initialBoxes[rest.id] = raw;
    return rest;
  });

  return (
    <ResultsView
      initialItems={initialItems}
      initialBoxes={initialBoxes}
      role={session.role}
      unit={session.unit}
    />
  );
}
