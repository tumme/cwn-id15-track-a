'use client';

import { useState, type ChangeEvent } from 'react';
import type { ReportRow } from '../../lib/rules';

export function ReportView({ initialDate, initialRows }: { initialDate: string; initialRows: ReportRow[] }) {
  const [date, setDate] = useState(initialDate);
  const [rows, setRows] = useState<ReportRow[]>(initialRows);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function onDateChange(event: ChangeEvent<HTMLInputElement>) {
    const nextDate = event.target.value;
    setDate(nextDate);
    if (!nextDate) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/report?date=${encodeURIComponent(nextDate)}`, { cache: 'no-store' });
      if (!response.ok) {
        setError('ไม่สามารถโหลดรายงานของวันที่เลือกได้');
        return;
      }
      setRows((await response.json()) as ReportRow[]);
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">รายงานรายวันแยกตามไซต์งาน</h1>
          <p className="page-subtitle">
            นับตามวันที่ส่ง (Asia/Bangkok) ใช้สถานะหลังการแก้ผล · อัตราปกติ &lt; 90.0% แสดงแถบสีแดง
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label htmlFor="report-date" style={{ fontWeight: 600, fontSize: '0.9rem' }}>วันที่:</label>
          <input
            id="report-date"
            data-testid="report-date"
            type="date"
            className="input"
            style={{ width: 'auto' }}
            value={date}
            onChange={onDateChange}
          />
          <a
            data-testid="report-export-csv"
            href={`/api/report/csv?date=${encodeURIComponent(date)}`}
            download={`sitegate-report-${date}.csv`}
            className="btn btn-primary"
          >
            ดาวน์โหลด CSV
          </a>
        </div>
      </div>

      {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>หน่วยงาน</th>
              <th>วันที่</th>
              <th>รวม (final)</th>
              <th>OK</th>
              <th>WARN</th>
              <th>ALERT</th>
              <th>INVALID</th>
              <th>ERROR</th>
              <th>อัตราปกติ (%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.unit}
                data-testid="report-row"
                data-unit={row.unit}
                data-ok-rate={row.ok_rate}
                data-alert={row.red ? 'red' : 'none'}
                data-total={String(row.total)}
                data-n-ok={String(row.ok)}
                data-n-warn={String(row.warn)}
                data-n-alert={String(row.alert)}
                data-n-invalid={String(row.invalid)}
                data-n-error={String(row.error)}
                className={row.red ? 'row-red' : ''}
              >
                <td><strong>{row.unit}</strong></td>
                <td className="mono">{row.date}</td>
                <td className="mono">{row.total}</td>
                <td className="mono">{row.ok}</td>
                <td className="mono">{row.warn}</td>
                <td className="mono">{row.alert}</td>
                <td className="mono">{row.invalid}</td>
                <td className="mono">{row.error}</td>
                <td className="mono">
                  <strong>{row.ok_rate === 'NA' ? 'NA' : `${row.ok_rate}%`}</strong>
                  {row.red && <span className="badge badge-ALERT" style={{ marginLeft: 8 }}>ต่ำกว่า 90.0%</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {loading && (
        <div style={{ marginTop: 10, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          กำลังโหลดรายงาน...
        </div>
      )}
    </div>
  );
}
