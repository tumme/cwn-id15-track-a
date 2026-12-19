import { randomUUID } from 'node:crypto';
import { AI_TIMEOUT_MS, evaluateStatus, pickGroup, shouldRetry, validAnswer, type Counts } from './rules';
import { inTransaction, pool, query } from './db';

interface WorkItem {
  id: string;
  filename: string;
  attempts: number;
  epoch: number;
}

interface ItemBlob { mime: string; bytes: Buffer }
interface AttemptResult {
  status: number;
  xUpstream: string | null;
  xUpstreamStatus: string | null;
  requestId: string | null;
  answer: Counts | null;
  raw: unknown;
  error: string | null;
  sentAt: Date;
  receivedAt: Date;
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const globalDispatcher = globalThis as typeof globalThis & { sitegateDispatcherStarted?: boolean };

async function claimNext(): Promise<WorkItem | null> {
  return inTransaction(async (client) => {
    const stateResult = await client.query<{ paused: boolean; urgent_streak: number; next_seq: number; epoch: number }>(
      'SELECT paused, urgent_streak, next_seq, epoch FROM dispatcher_state WHERE id = 1 FOR UPDATE',
    );
    const state = stateResult.rows[0];
    if (!state || state.paused) return null;

    const expired = await client.query<{ id: string; filename: string; attempts: number }>(
      `SELECT id::text, filename, attempts FROM items
        WHERE status = 'PROCESSING' AND lease_until < now()
        ORDER BY lease_until, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    if (expired.rows[0]) {
      const item = expired.rows[0];
      if (item.attempts >= 3) {
        await client.query(
          "UPDATE items SET status = 'ERROR', original_status = COALESCE(original_status, 'ERROR'), last_error = COALESCE(last_error, 'lease expired after final attempt'), finished_at = now(), lease_until = NULL WHERE id = $1",
          [item.id],
        );
        return null;
      }
      await client.query("UPDATE items SET lease_until = now() + interval '90 seconds' WHERE id = $1", [item.id]);
      return { ...item, epoch: state.epoch };
    }

    const normal = await client.query<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND urgent = false) AS exists",
    );
    const firstGroup = pickGroup(normal.rows[0]?.exists ?? false, state.urgent_streak);
    let picked = await client.query<{ id: string; filename: string; urgent: boolean }>(
      `SELECT id::text, filename, urgent FROM items WHERE status = 'QUEUED' AND urgent = $1
        ORDER BY received_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [firstGroup === 'urgent'],
    );
    if (!picked.rows[0]) {
      picked = await client.query<{ id: string; filename: string; urgent: boolean }>(
        `SELECT id::text, filename, urgent FROM items WHERE status = 'QUEUED' AND urgent = $1
          ORDER BY received_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [firstGroup !== 'urgent'],
      );
    }
    const item = picked.rows[0];
    if (!item) return null;
    await client.query(
      "UPDATE items SET status = 'PROCESSING', seq = $2, picked_at = now(), lease_until = now() + interval '90 seconds' WHERE id = $1",
      [item.id, state.next_seq + 1],
    );
    await client.query(
      'UPDATE dispatcher_state SET next_seq = next_seq + 1, urgent_streak = CASE WHEN $1 THEN urgent_streak + 1 ELSE 0 END WHERE id = 1',
      [item.urgent],
    );
    return { id: item.id, filename: item.filename, attempts: 0, epoch: state.epoch };
  });
}

async function getBlob(itemId: string): Promise<ItemBlob | null> {
  const result = await query<{ mime: string; bytes: Buffer }>('SELECT mime, bytes FROM item_blobs WHERE item_id = $1', [itemId]);
  return result.rows[0] ?? null;
}

function splitHeader(value: string | null): string[] {
  if (!value) return [];
  return value.split(/,\s*|\s+:\s+/).map((part) => part.trim()).filter(Boolean);
}

async function persistAttempt(item: WorkItem, attempt: number, result: AttemptResult, finished?: { status: string; answer: Counts; raw: unknown }): Promise<boolean> {
  try {
    await inTransaction(async (client) => {
      await client.query(
        `INSERT INTO attempts (item_id, attempt_no, http_status, x_upstream, x_upstream_status, request_id, error, t_send, t_recv)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [item.id, attempt, result.status, result.xUpstream, result.xUpstreamStatus, result.requestId, result.error, result.sentAt, result.receivedAt],
      );

      if (result.xUpstream && result.xUpstreamStatus) {
        const addresses = splitHeader(result.xUpstream);
        const statuses = splitHeader(result.xUpstreamStatus);
        for (let i = 0; i < Math.min(addresses.length, statuses.length); i += 1) {
          const status = Number.parseInt(statuses[i], 10);
          if (!Number.isFinite(status)) continue;
          const connectionFailure = status === 502 || status === 504;
          await client.query(
            `INSERT INTO upstream_stats (upstream, response_count, last_response_at, last_failed, epoch)
             SELECT $1, CASE WHEN $4 THEN 0 ELSE 1 END,
                    CASE WHEN $4 THEN NULL ELSE now() END, $2, $3
             WHERE EXISTS (SELECT 1 FROM dispatcher_state WHERE id = 1 AND epoch = $3)
             ON CONFLICT (upstream) DO UPDATE SET
               response_count = upstream_stats.response_count + CASE WHEN $4 THEN 0 ELSE 1 END,
               last_response_at = CASE WHEN $4 THEN upstream_stats.last_response_at ELSE EXCLUDED.last_response_at END,
               last_failed = EXCLUDED.last_failed,
               epoch = EXCLUDED.epoch`,
            [addresses[i], status !== 200, item.epoch, connectionFailure],
          );
        }
      }

      if (finished) {
        await client.query(
          `UPDATE items SET status = $2, original_status = COALESCE(original_status, $2),
             p_count = $3, nh_count = $4, nm_count = $5, nv_count = $6, raw = $7::jsonb,
             x_upstream = $8, request_id = $9, last_error = NULL, finished_at = now(), lease_until = NULL
           WHERE id = $1 AND status = 'PROCESSING'`,
          [item.id, finished.status, finished.answer.P, finished.answer.NH, finished.answer.NM, finished.answer.NV,
            JSON.stringify(finished.raw), result.xUpstream, result.requestId],
        );
      } else {
        await client.query(
          `UPDATE items SET x_upstream = $2, request_id = $3, last_error = $4,
             lease_until = now() + interval '90 seconds'
           WHERE id = $1 AND status = 'PROCESSING'`,
          [item.id, result.xUpstream, result.requestId, result.error],
        );
      }
    });
    return true;
  } catch (error) {
    // A reset may delete the claimed item while its HTTP request is in flight.
    if ((error as { code?: string })?.code === '23503' || (error as { code?: string })?.code === '23505') return false;
    throw error;
  }
}

async function invokeAi(item: WorkItem, attempt: number, blob: ItemBlob): Promise<AttemptResult> {
  const sentAt = new Date();
  const form = new FormData();
  form.append('file', new Blob([blob.bytes], { type: blob.mime }), item.filename);
  const base = (process.env.AI_BASE_URL || 'http://nginx:8080').replace(/\/+$/, '');
  const requestId = randomUUID();
  try {
    const response = await fetch(`${base}/v1/detect`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.AI_API_KEY || 'mock-api-key-not-secret'}`,
        'X-Attempt': String(attempt),
        'X-Item-Id': item.id,
        'X-Client-Request-Id': requestId,
      },
      body: form,
      signal: AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS) || AI_TIMEOUT_MS),
    });
    const xUpstream = response.headers.get('x-upstream');
    const xUpstreamStatus = response.headers.get('x-upstream-status');
    const nginxRequestId = response.headers.get('x-request-id');
    let payload: unknown = null;
    try { payload = await response.json(); } catch { /* invalid JSON is one G5 failure */ }
    const body = payload as { answer?: unknown; raw?: unknown } | null;
    const answer = response.status === 200 && body && validAnswer(body.answer) ? body.answer : null;
    const error = response.status !== 200
      ? `HTTP ${response.status}`
      : answer ? null : 'invalid answer or JSON';
    return {
      status: response.status, xUpstream, xUpstreamStatus, requestId: nginxRequestId || requestId,
      answer, raw: body?.raw ?? null, error, sentAt, receivedAt: new Date(),
    };
  } catch (error) {
    return {
      status: 0, xUpstream: null, xUpstreamStatus: null, requestId,
      answer: null, raw: null, error: error instanceof Error ? error.message : 'request failed', sentAt, receivedAt: new Date(),
    };
  }
}

async function processItem(item: WorkItem): Promise<void> {
  const blob = await getBlob(item.id);
  if (!blob) return;
  for (let attempt = item.attempts + 1; attempt <= 3; attempt += 1) {
    const updated = await query(
      "UPDATE items SET attempts = $2, lease_until = now() + interval '90 seconds' WHERE id = $1 AND status = 'PROCESSING'",
      [item.id, attempt],
    );
    if (!updated.rowCount) return;
    const result = await invokeAi(item, attempt, blob);
    if (result.status === 200 && result.answer) {
      const saved = await persistAttempt(item, attempt, result, {
        status: evaluateStatus(result.answer), answer: result.answer, raw: result.raw,
      });
      if (!saved) return;
      return;
    }
    const saved = await persistAttempt(item, attempt, result);
    if (!saved) return;
    if (!shouldRetry(attempt)) {
      await query(
        `UPDATE items SET status = 'ERROR', original_status = COALESCE(original_status, 'ERROR'),
           finished_at = now(), lease_until = NULL WHERE id = $1 AND status = 'PROCESSING'`, [item.id],
      );
      return;
    }
    await delay(250 * attempt);
  }
}

async function workerLoop(): Promise<void> {
  while (true) {
    try {
      const item = await claimNext();
      if (item) await processItem(item);
      else await delay(200);
    } catch (error) {
      // Keep the dispatcher alive across transient PostgreSQL or upstream failures.
      console.error('dispatcher worker error', error instanceof Error ? error.message : 'unknown');
      await delay(500);
    }
  }
}

export function startDispatcher(): void {
  if (globalDispatcher.sitegateDispatcherStarted) return;
  globalDispatcher.sitegateDispatcherStarted = true;
  const concurrency = Math.max(1, Math.min(16, Number.parseInt(process.env.DISPATCHER_CONCURRENCY || '4', 10) || 4));
  for (let i = 0; i < concurrency; i += 1) void workerLoop();
}

export async function stopDispatcherForTests(): Promise<void> {
  globalDispatcher.sitegateDispatcherStarted = false;
  await pool.end();
}
