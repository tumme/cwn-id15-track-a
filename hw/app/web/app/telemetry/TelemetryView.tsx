'use client';

import { useCallback, useEffect, useState } from 'react';

export interface UpstreamRow {
  upstream: string;
  state: 'up' | 'down';
  count: number;
  last_response_at: string | null;
}

export interface TelemetrySnapshot {
  pending_normal: number;
  paused: boolean;
  upstreams: UpstreamRow[];
}

export function TelemetryView({ initial }: { initial: TelemetrySnapshot }) {
  const [data, setData] = useState<TelemetrySnapshot>(initial);

  const poll = useCallback(async () => {
    try {
      const response = await fetch('/api/telemetry', { cache: 'no-store' });
      if (!response.ok) return;
      setData((await response.json()) as TelemetrySnapshot);
    } catch {
      // Keep polling across transient network hiccups.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      void poll();
    }, 2000);
    return () => clearInterval(timer);
  }, [poll]);

  const totalResponses = data.upstreams.reduce((sum, u) => sum + u.count, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">สถานะระบบและ Upstream AI</h1>
          <p className="page-subtitle">
            อัปเดตอัตโนมัติทุก 2 วินาที · เฉพาะผู้ดูแลระบบ (admin)
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">รายการปกติค้างในคิว (QUEUED + PROCESSING)</div>
          <div className="kpi-value mono" data-testid="telemetry-pending">{data.pending_normal}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">สถานะ Dispatcher</div>
          <div className="kpi-value" style={{ fontSize: '1.35rem', marginTop: 10 }}>
            <span className={`badge ${data.paused ? 'badge-WARN' : 'badge-OK'}`}>
              {data.paused ? 'PAUSED · หยุดหยิบงาน' : 'ACTIVE · กำลังทำงาน'}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">คำตอบรวมจาก Upstream ตั้งแต่ reset</div>
          <div className="kpi-value mono">{totalResponses}</div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Upstream Address</th>
              <th>สถานะ</th>
              <th>จำนวนคำตอบ</th>
              <th>ตอบกลับล่าสุด</th>
            </tr>
          </thead>
          <tbody>
            {data.upstreams.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                  ยังไม่มีคำขอที่ส่งถึง upstream ตั้งแต่ reset ล่าสุด
                </td>
              </tr>
            ) : (
              data.upstreams.map((u) => (
                <tr
                  key={u.upstream}
                  data-testid="upstream-row"
                  data-upstream={u.upstream}
                  data-state={u.state}
                  data-count={String(u.count)}
                >
                  <td className="mono"><strong>{u.upstream}</strong></td>
                  <td>
                    <span className={`badge ${u.state === 'up' ? 'badge-up' : 'badge-down'}`}>
                      {u.state.toUpperCase()}
                    </span>
                  </td>
                  <td className="mono">{u.count}</td>
                  <td className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {u.last_response_at ? new Date(u.last_response_at).toISOString() : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
