import Link from 'next/link';
import { ensureDatabase, query } from '../../lib/db';
import { okRate } from '../../lib/rules';
import { requirePageRole } from '../../lib/server-ui';
import { statusLabel } from '../../lib/ui';

export const dynamic = 'force-dynamic';

interface CompareRow {
  id: string;
  filename: string;
  unit_code: string;
  status: string;
  original_status: string | null;
  p_count: number | null;
  nh_count: number | null;
  nm_count: number | null;
  nv_count: number | null;
  x_upstream: string | null;
  last_reason: string | null;
  last_editor: string | null;
}

export default async function ComparePage() {
  const session = await requirePageRole(['reviewer', 'staff']);
  await ensureDatabase();

  const values = session.role === 'staff' ? [session.unit] : [];
  const result = await query<CompareRow>(
    `SELECT i.id::text AS id, i.filename, i.unit_code, i.status, i.original_status,
            i.p_count, i.nh_count, i.nm_count, i.nv_count, i.x_upstream,
            ov.reason AS last_reason, u.username AS last_editor
       FROM items i
       LEFT JOIN LATERAL (
         SELECT o.reason, o.edited_by
           FROM overrides o
          WHERE o.item_id = i.id
          ORDER BY o.edited_at DESC, o.id DESC
          LIMIT 1
       ) ov ON true
       LEFT JOIN users u ON u.id = ov.edited_by
      WHERE i.status IN ('OK','WARN','ALERT','INVALID','ERROR')
      ${session.role === 'staff' ? 'AND i.unit_code = $1' : ''}
      ORDER BY i.received_at DESC, i.id DESC`,
    values,
  );

  const rows = result.rows;
  const total = rows.length;
  const overridden = rows.filter((r) => r.original_status && r.original_status !== r.status).length;
  const unchanged = total - overridden;
  const agreementPct = total > 0 ? ((unchanged / total) * 100).toFixed(1) : 'NA';

  const origOk = rows.filter((r) => r.original_status === 'OK').length;
  const origWarn = rows.filter((r) => r.original_status === 'WARN').length;
  const origAlert = rows.filter((r) => r.original_status === 'ALERT').length;
  const origRate = okRate(origOk, origWarn, origAlert);

  const finalOk = rows.filter((r) => r.status === 'OK').length;
  const finalWarn = rows.filter((r) => r.status === 'WARN').length;
  const finalAlert = rows.filter((r) => r.status === 'ALERT').length;
  const finalRate = okRate(finalOk, finalWarn, finalAlert);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">เปรียบเทียบผลโมเดลกับผลหลังตรวจทาน</h1>
          <p className="page-subtitle">
            {session.role === 'reviewer' ? 'ทุกหน่วยงาน' : `หน่วยงาน ${session.unit ?? '-'}`} ·
            {' '}เปรียบเทียบสถานะตั้งต้นของระบบ (<span className="mono">original_status</span>) กับสถานะปัจจุบัน (<span className="mono">status</span>)
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href="/results" className="btn btn-secondary">กลับหน้าผลการตรวจ</Link>
          {session.role === 'reviewer' && (
            <Link href="/report" className="btn btn-primary">เปิดรายงานรายวัน</Link>
          )}
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">รายการที่ตรวจเสร็จแล้ว</div>
          <div className="kpi-value mono">{total}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">ตรงกับโมเดลตั้งต้น (Agreement)</div>
          <div className="kpi-value mono">{agreementPct === 'NA' ? 'NA' : `${agreementPct}%`}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">ถูกแก้ผลโดยผู้ตรวจทาน</div>
          <div className="kpi-value mono">{overridden}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">อัตราปกติ (ก่อนแก้ → หลังแก้)</div>
          <div className="kpi-value mono" style={{ fontSize: '1.35rem', marginTop: 8 }}>
            {origRate.text} → {finalRate.text}
          </div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ไฟล์</th>
              <th>ไซต์</th>
              <th>P / NH / NM / NV</th>
              <th>สถานะเดิม (AI)</th>
              <th>สถานะปัจจุบัน</th>
              <th>เหตุผลการแก้ผล</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
                  ยังไม่มีรายการที่ได้สถานะสุดท้าย
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const orig = row.original_status ?? row.status;
                const changed = orig !== row.status;
                return (
                  <tr key={row.id} style={changed ? { background: '#fffbeb' } : undefined}>
                    <td className="mono">{row.filename}</td>
                    <td><span className="badge badge-unit">{row.unit_code}</span></td>
                    <td className="mono">
                      {row.p_count ?? '-'} / {row.nh_count ?? '-'} / {row.nm_count ?? '-'} / {row.nv_count ?? '-'}
                    </td>
                    <td><span className={`badge badge-${orig}`}>{statusLabel(orig)}</span></td>
                    <td><span className={`badge badge-${row.status}`}>{statusLabel(row.status)}</span></td>
                    <td style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                      {row.last_reason ? `${row.last_reason} (${row.last_editor ?? '-'})` : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
