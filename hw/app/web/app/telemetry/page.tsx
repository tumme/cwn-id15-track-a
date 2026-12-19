import { ensureDatabase, query } from '../../lib/db';
import { requirePageRole } from '../../lib/server-ui';
import { TelemetryView, type TelemetrySnapshot } from './TelemetryView';

export const dynamic = 'force-dynamic';

export default async function TelemetryPage() {
  await requirePageRole(['admin']);
  await ensureDatabase();

  const [pending, state, stats] = await Promise.all([
    query<{ count: number }>("SELECT count(*)::int AS count FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')"),
    query<{ paused: boolean }>('SELECT paused FROM dispatcher_state WHERE id = 1'),
    query<{ upstream: string; response_count: number; last_response_at: Date | null; last_failed: boolean }>(
      'SELECT upstream, response_count, last_response_at, last_failed FROM upstream_stats ORDER BY upstream',
    ),
  ]);

  const now = Date.now();
  const healthyRecent = stats.rows.some((row) => !row.last_failed && row.last_response_at && now - new Date(row.last_response_at).getTime() <= 30_000);
  const initial: TelemetrySnapshot = {
    pending_normal: pending.rows[0]?.count ?? 0,
    paused: state.rows[0]?.paused ?? false,
    upstreams: stats.rows.map((row) => {
      const recent = row.last_response_at && now - new Date(row.last_response_at).getTime() <= 30_000;
      return {
        upstream: row.upstream,
        state: row.last_failed || (!recent && healthyRecent) ? 'down' : 'up',
        count: Number(row.response_count),
        last_response_at: row.last_response_at ? new Date(row.last_response_at).toISOString() : null,
      };
    }),
  };

  return <TelemetryView initial={initial} />;
}
