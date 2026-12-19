'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Role } from '../../lib/auth';
import { boxStyleForClass, statusLabel, type ItemSummary, type RawDetection } from '../../lib/ui';

interface OverrideHistoryEntry {
  id: string;
  status_before: string;
  status_after: string;
  reason: string;
  edited_at: string;
  edited_by: string;
}

const STATUS_FILTERS = ['ALL', 'QUEUED', 'PROCESSING', 'OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;
const OVERRIDE_CHOICES = ['OK', 'WARN', 'ALERT', 'INVALID'] as const;

export function ResultsView({
  initialItems,
  initialBoxes,
  role,
  unit,
}: {
  initialItems: ItemSummary[];
  initialBoxes: Record<string, RawDetection>;
  role: Role;
  unit: string | null;
}) {
  const [items, setItems] = useState<ItemSummary[]>(initialItems);
  const [boxesById, setBoxesById] = useState<Record<string, RawDetection>>(initialBoxes);
  const [dimsById, setDimsById] = useState<Record<string, { w: number; h: number }>>({});
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [editingItem, setEditingItem] = useState<ItemSummary | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<string>('OK');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideError, setOverrideError] = useState<string>('');
  const [overrideBusy, setOverrideBusy] = useState<boolean>(false);
  const [history, setHistory] = useState<OverrideHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  const boxesRef = useRef(boxesById);
  boxesRef.current = boxesById;

  const refreshData = useCallback(async () => {
    try {
      const response = await fetch('/api/items', { cache: 'no-store' });
      if (!response.ok) return;
      const nextItems = (await response.json()) as ItemSummary[];
      setItems(nextItems);

      const needBoxes = nextItems.some(
        (it) => !boxesRef.current[it.id] && (it.P !== null || ['OK', 'WARN', 'ALERT', 'INVALID'].includes(it.status)),
      );
      if (needBoxes) {
        const boxRes = await fetch('/api/results-boxes', { cache: 'no-store' });
        if (boxRes.ok) {
          const nextBoxes = (await boxRes.json()) as Record<string, RawDetection>;
          setBoxesById(nextBoxes);
        }
      }
    } catch {
      // Keep polling quietly across transient errors.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      void refreshData();
    }, 1000);
    return () => clearInterval(timer);
  }, [refreshData]);

  async function openOverride(item: ItemSummary) {
    setEditingItem(item);
    setOverrideStatus(OVERRIDE_CHOICES.includes(item.status as (typeof OVERRIDE_CHOICES)[number]) ? item.status : 'OK');
    setOverrideReason('');
    setOverrideError('');
    setHistory([]);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/items/${item.id}/overrides`, { cache: 'no-store' });
      if (res.ok) {
        setHistory((await res.json()) as OverrideHistoryEntry[]);
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  async function submitOverride(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingItem) return;
    setOverrideError('');
    setOverrideBusy(true);
    try {
      const res = await fetch(`/api/items/${editingItem.id}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: overrideStatus, reason: overrideReason }),
      });
      const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      if (!res.ok) {
        const fallback = res.status === 409
          ? 'รายการนี้ยังประมวลผลไม่เสร็จ จึงยังไม่สามารถแก้สถานะได้'
          : 'ไม่สามารถบันทึกการแก้ผลได้';
        setOverrideError(data.message || fallback);
        return;
      }
      setEditingItem(null);
      await refreshData();
    } catch {
      setOverrideError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setOverrideBusy(false);
    }
  }

  const countsByStatus = useMemo(() => {
    const counts: Record<string, number> = { ALL: items.length };
    for (const item of items) {
      counts[item.status] = (counts[item.status] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const visibleItems = useMemo(() => {
    if (statusFilter === 'ALL') return items;
    return items.filter((item) => item.status === statusFilter);
  }, [items, statusFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">ผลการตรวจอุปกรณ์ความปลอดภัย</h1>
          <p className="page-subtitle">
            {role === 'reviewer' ? 'ผู้ตรวจทาน: แสดงรายการจากทุกไซต์งาน' : `หน่วยงาน ${unit ?? '-'}: แสดงเฉพาะรายการของไซต์ตนเอง`}
            {' · '}อัปเดตอัตโนมัติทุก 1 วินาที · ทั้งหมด {items.length} รายการ
          </p>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="กรองตามสถานะ">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            className={`filter-chip ${statusFilter === st ? 'active' : ''}`}
            onClick={() => setStatusFilter(st)}
          >
            {st} ({countsByStatus[st] ?? 0})
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '36px 20px' }}>
          ยังไม่มีรายการในสถานะที่เลือก
        </div>
      ) : (
        <div className="results-grid">
          {visibleItems.map((item) => {
            const raw = boxesById[item.id];
            const threshold = raw?.conf_threshold ?? 0.25;
            const boxes = (raw?.boxes ?? []).filter((b) => typeof b.conf === 'number' && b.conf >= threshold && Array.isArray(b.xyxy) && b.xyxy.length === 4);
            const fallbackDim = raw?.imgsz ?? 640;
            const dim = dimsById[item.id] ?? { w: fallbackDim, h: fallbackDim };
            const strokeUnit = Math.max(1.5, Math.min(dim.w, dim.h) / 220);
            const fontSize = Math.max(10, Math.min(dim.w, dim.h) / 36);
            const original = item.original_status ?? item.status;
            const overridden = item.original_status !== null && item.original_status !== item.status;

            return (
              <article
                key={item.id}
                data-testid="result-row"
                data-item={item.item}
                data-unit={item.unit}
                data-urgent={item.urgent ? 'true' : 'false'}
                data-status={item.status}
                data-original-status={original}
                data-seq={item.seq == null ? '' : String(item.seq)}
                data-attempts={String(item.attempts ?? 0)}
                data-upstream={item.upstream ?? ''}
                data-request-id={item.request_id ?? ''}
                className="result-card"
              >
                <div className="result-media">
                  <img
                    src={`/api/items/${item.id}/image`}
                    alt={item.item}
                    loading="lazy"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setDimsById((prev) => {
                          const existing = prev[item.id];
                          if (existing && existing.w === img.naturalWidth && existing.h === img.naturalHeight) return prev;
                          return { ...prev, [item.id]: { w: img.naturalWidth, h: img.naturalHeight } };
                        });
                      }
                    }}
                  />
                  {boxes.length > 0 && (
                    <svg
                      className="result-overlay"
                      viewBox={`0 0 ${dim.w} ${dim.h}`}
                      preserveAspectRatio="xMidYMid meet"
                      aria-hidden="true"
                    >
                      {boxes.map((box, idx) => {
                        const [x1, y1, x2, y2] = box.xyxy;
                        const w = Math.max(1, x2 - x1);
                        const h = Math.max(1, y2 - y1);
                        const style = boxStyleForClass(box.cls);
                        const label = `${box.cls} ${Math.round(box.conf * 100)}%`;
                        const labelY = y1 > fontSize + 6 ? y1 - fontSize - 4 : y1 + 2;
                        const labelW = Math.min(dim.w - x1, Math.max(40, label.length * fontSize * 0.56));
                        return (
                          <g key={`${box.cls}-${idx}`}>
                            <rect
                              x={x1}
                              y={y1}
                              width={w}
                              height={h}
                              fill={style.fill}
                              stroke={style.stroke}
                              strokeWidth={strokeUnit}
                            />
                            <rect
                              x={x1}
                              y={labelY}
                              width={labelW}
                              height={fontSize + 4}
                              fill={style.textBg}
                              rx={2}
                            />
                            <text
                              x={x1 + 3}
                              y={labelY + fontSize}
                              fill="#ffffff"
                              fontSize={fontSize}
                              fontWeight="700"
                              fontFamily="ui-monospace, monospace"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>

                <div className="result-body">
                  <div className="result-top">
                    <div>
                      <div className="result-filename mono">{item.item}</div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                        <span className={`badge badge-${item.status}`}>{statusLabel(item.status)}</span>
                        <span className="badge badge-unit">{item.unit}</span>
                        {item.urgent && <span className="badge badge-urgent">ด่วน</span>}
                        {overridden && (
                          <span className="badge" style={{ background: '#e2e8f0', color: '#334155' }}>
                            เดิม: {item.original_status}
                          </span>
                        )}
                      </div>
                    </div>

                    {role === 'reviewer' && (
                      <button
                        type="button"
                        data-testid="override-open"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openOverride(item)}
                      >
                        แก้ผล
                      </button>
                    )}
                  </div>

                  <div className="counts-row">
                    <div className="count-tile">
                      <div className="count-label">P · คน</div>
                      <div className="count-val">{item.P ?? '—'}</div>
                    </div>
                    <div className={`count-tile ${(item.NH ?? 0) > 0 ? 'has-issue' : ''}`}>
                      <div className="count-label">NH · หมวก</div>
                      <div className="count-val">{item.NH ?? '—'}</div>
                    </div>
                    <div className={`count-tile ${(item.NM ?? 0) > 0 ? 'has-issue' : ''}`}>
                      <div className="count-label">NM · หน้ากาก</div>
                      <div className="count-val">{item.NM ?? '—'}</div>
                    </div>
                    <div className={`count-tile ${(item.NV ?? 0) > 0 ? 'has-issue' : ''}`}>
                      <div className="count-label">NV · เสื้อ</div>
                      <div className="count-val">{item.NV ?? '—'}</div>
                    </div>
                  </div>

                  <div className="meta-grid mono">
                    <div className="meta-item">seq: {item.seq ?? '—'}</div>
                    <div className="meta-item">attempts: {item.attempts}</div>
                    <div className="meta-item" title={item.upstream ?? ''}>up: {item.upstream || '—'}</div>
                    <div className="meta-item" title={item.request_id ?? ''}>req: {item.request_id || '—'}</div>
                  </div>

                  {item.last_error && (
                    <div style={{ fontSize: '0.8rem', color: '#991b1b', background: '#fef2f2', padding: '6px 8px', borderRadius: 6 }}>
                      {item.last_error}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingItem && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="override-title">
          <div className="modal-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="override-title" style={{ margin: 0, fontSize: '1.15rem' }}>แก้สถานะผลการตรวจ</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingItem(null)}>
                ปิด
              </button>
            </div>

            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              ไฟล์: <span className="mono">{editingItem.item}</span> · สถานะเดิมของโมเดล:{' '}
              <strong>{editingItem.original_status ?? editingItem.status}</strong>
            </div>

            <form onSubmit={submitOverride}>
              <div className="field">
                <label className="field-label" htmlFor="override-status">สถานะใหม่</label>
                <select
                  id="override-status"
                  data-testid="override-status"
                  className="select"
                  value={overrideStatus}
                  onChange={(e) => setOverrideStatus(e.target.value)}
                >
                  {OVERRIDE_CHOICES.map((st) => (
                    <option key={st} value={st}>{statusLabel(st)}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="override-reason">เหตุผลการแก้ผล (อย่างน้อย 10 ตัวอักษร)</label>
                <textarea
                  id="override-reason"
                  data-testid="override-reason"
                  className="textarea"
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="ระบุเหตุผลที่แก้ผลอย่างน้อย 10 ตัวอักษร..."
                />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingItem(null)}>
                  ยกเลิก
                </button>
                <button type="submit" data-testid="override-submit" className="btn btn-primary" disabled={overrideBusy}>
                  {overrideBusy ? 'กำลังบันทึก...' : 'บันทึกการแก้ผล'}
                </button>
              </div>

              {overrideError && (
                <div data-testid="override-error" className="error-box" role="alert">
                  {overrideError}
                </div>
              )}
            </form>

            <div style={{ marginTop: 18, borderTop: '1px solid var(--border-light)', paddingTop: 12 }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 8 }}>ประวัติการแก้ผล</div>
              {historyLoading ? (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>กำลังโหลด...</div>
              ) : history.length === 0 ? (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>ยังไม่เคยมีการแก้ผล</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem' }}>
                  {history.map((h) => (
                    <li key={h.id} style={{ marginBottom: 6 }}>
                      <strong>{h.status_before}</strong> → <strong>{h.status_after}</strong> โดย{' '}
                      <span className="mono">{h.edited_by}</span> ({new Date(h.edited_at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })})
                      <div style={{ color: 'var(--text-muted)' }}>{h.reason}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
