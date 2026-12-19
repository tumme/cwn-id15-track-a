import { query } from './db';
import { bangkokDate, okRate, type ReportRow } from './rules';

export function requestedDate(request: Request): string | null {
  const value = new URL(request.url).searchParams.get('date');
  if (!value) return bangkokDate(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day ? value : null;
}

export async function rowsForDate(date: string): Promise<ReportRow[]> {
  const result = await query<{
    unit: string; ok: number; warn: number; alert: number; invalid: number; error: number;
  }>(
    `SELECT u.code AS unit,
            count(i.id) FILTER (WHERE i.status = 'OK')::int AS ok,
            count(i.id) FILTER (WHERE i.status = 'WARN')::int AS warn,
            count(i.id) FILTER (WHERE i.status = 'ALERT')::int AS alert,
            count(i.id) FILTER (WHERE i.status = 'INVALID')::int AS invalid,
            count(i.id) FILTER (WHERE i.status = 'ERROR')::int AS error
       FROM units u LEFT JOIN items i ON i.unit_code = u.code AND i.submit_date = $1
                   AND i.status IN ('OK','WARN','ALERT','INVALID','ERROR')
      GROUP BY u.code ORDER BY u.code`, [date],
  );
  return result.rows.map((row) => {
    const ok = Number(row.ok); const warn = Number(row.warn); const alert = Number(row.alert);
    const invalid = Number(row.invalid); const error = Number(row.error);
    const rate = okRate(ok, warn, alert);
    return { date, unit: row.unit, total: ok + warn + alert + invalid + error, ok, warn, alert, invalid, error, ok_rate: rate.text, red: rate.red };
  });
}
