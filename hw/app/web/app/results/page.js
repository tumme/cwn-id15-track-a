"use client";
import { useEffect, useState, useCallback } from "react";
import AppShell from "../../components/AppShell.js";

const CLS_COLORS = {
  car: "#22c55e",
  bus: "#eab308",
  truck: "#ef4444",
};

function AnnotatedImage({ item, maxWidth = 110, showLabels = false }) {
  const w = item.width || 640;
  const h = item.height || 640;
  const boxes = item.raw_json?.boxes || [];
  const confThr = item.raw_json?.conf_threshold ?? 0.25;
  const visibleBoxes = boxes.filter((b) => (b.conf ?? 1) >= confThr);

  if (!item.has_image) {
    return <span style={{ color: "var(--muted)", fontSize: 12 }}>ไม่มีภาพ</span>;
  }

  return (
    <div
      style={{
        position: "relative",
        display: "inline-block",
        width: maxWidth,
        maxWidth: "100%",
        borderRadius: 6,
        overflow: "hidden",
        border: "1px solid var(--border)",
        background: "#0b1120",
        lineHeight: 0,
      }}
    >
      <img
        src={`/api/results/${item.id}/image`}
        alt={item.item_name}
        style={{ width: "100%", height: "auto", display: "block" }}
      />
      {visibleBoxes.length > 0 && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
          }}
        >
          {visibleBoxes.map((b, idx) => {
            const [x1, y1, x2, y2] = b.xyxy || [0, 0, 0, 0];
            const color = CLS_COLORS[b.cls] || "#38bdf8";
            const bw = Math.max(1, x2 - x1);
            const bh = Math.max(1, y2 - y1);
            return (
              <g key={idx}>
                <rect
                  x={x1}
                  y={y1}
                  width={bw}
                  height={bh}
                  fill="none"
                  stroke={color}
                  strokeWidth={showLabels ? 3 : 6}
                />
                {showLabels && (
                  <>
                    <rect
                      x={x1}
                      y={Math.max(0, y1 - 18)}
                      width={Math.min(w - x1, 86)}
                      height={18}
                      fill={color}
                      fillOpacity="0.85"
                    />
                    <text
                      x={x1 + 4}
                      y={Math.max(13, y1 - 4)}
                      fill="#0f172a"
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="sans-serif"
                    >
                      {b.cls} {b.conf != null ? b.conf.toFixed(2) : ""}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export default function ResultsPage() {
  const [items, setItems] = useState([]);
  const [user, setUser] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [modalItem, setModalItem] = useState(null);
  const [ovStatus, setOvStatus] = useState("OK");
  const [ovReason, setOvReason] = useState("");
  const [ovError, setOvError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/results", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setItems(data.items || []);
    setUser(data.user || null);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 1000);
    return () => clearInterval(id);
  }, [load]);

  function openOverride(item) {
    setModalItem(item);
    setOvStatus(item.status === "OK" ? "WARN" : "OK");
    setOvReason("");
    setOvError("");
  }

  async function submitOverride(e) {
    e.preventDefault();
    setOvError("");
    const res = await fetch(`/api/results/${modalItem.id}/override`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: ovStatus, reason: ovReason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setOvError(data.error || "แก้ผลไม่สำเร็จ");
      return;
    }
    setModalItem(null);
    load();
  }

  return (
    <AppShell requiredRoles={["staff", "reviewer"]}>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">รายการทั้งหมด</div>
          <div className="kpi-val">{items.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">OK (ปกติ)</div>
          <div className="kpi-val" style={{ color: "#4ade80" }}>{items.filter((x) => x.status === "OK").length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">WARN (ต้องดู)</div>
          <div className="kpi-val" style={{ color: "#fbbf24" }}>{items.filter((x) => x.status === "WARN").length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">ALERT (จัดการทันที)</div>
          <div className="kpi-val" style={{ color: "#f87171" }}>{items.filter((x) => x.status === "ALERT").length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">INVALID / ERROR</div>
          <div className="kpi-val" style={{ color: "#cbd5e1" }}>{items.filter((x) => ["INVALID", "ERROR"].includes(x.status)).length}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>ผลการตรวจจราจร ({items.length} รายการ)</h2>
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
              สีกรอบ: <span style={{ color: CLS_COLORS.car }}>■ car</span> ·{" "}
              <span style={{ color: CLS_COLORS.bus }}>■ bus</span> ·{" "}
              <span style={{ color: CLS_COLORS.truck }}>■ truck</span> (คลิกที่ภาพเพื่อขยายดูกรอบ)
            </div>
          </div>
          <button className="btn-secondary" onClick={load}>
            รีเฟรช
          </button>
        </div>

        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>ลำดับ</th>
                <th>ภาพ + กรอบรถ</th>
                <th>ไฟล์</th>
                <th>เขต</th>
                <th>ด่วน</th>
                <th>ผลนับ (car/bus/truck)</th>
                <th>สถานะ</th>
                <th>ลอง</th>
                <th>Upstream</th>
                {user?.role === "reviewer" && <th>แก้ผล</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const ans = it.answer_json || {};
                const counts =
                  it.answer_json != null
                    ? `${ans.car ?? 0} / ${ans.bus ?? 0} / ${ans.truck ?? 0}`
                    : it.error_text || "—";
                return (
                  <tr
                    key={it.id}
                    data-testid="result-row"
                    data-item={it.item_name}
                    data-unit={it.unit}
                    data-urgent={String(Boolean(it.urgent))}
                    data-status={it.status}
                    data-original-status={it.original_status || ""}
                    data-seq={it.seq != null ? String(it.seq) : ""}
                    data-attempts={String(it.attempts ?? 0)}
                    data-upstream={it.upstream || ""}
                    data-request-id={it.request_id || ""}
                  >
                    <td>{it.seq ?? "—"}</td>
                    <td>
                      <div
                        style={{ cursor: it.has_image ? "pointer" : "default" }}
                        onClick={() => it.has_image && setPreviewItem(it)}
                        title="คลิกเพื่อขยายดูกรอบตรวจจับ"
                      >
                        <AnnotatedImage item={it} maxWidth={96} showLabels={false} />
                      </div>
                    </td>
                    <td>
                      <div>{it.item_name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>
                        {it.width}×{it.height}px
                      </div>
                    </td>
                    <td>{it.unit}</td>
                    <td>{it.urgent ? "ด่วน" : "ปกติ"}</td>
                    <td>{counts}</td>
                    <td>
                      <span className={`badge badge-${it.status}`}>{it.status}</span>
                      {it.original_status && it.original_status !== it.status && (
                        <span style={{ color: "var(--muted)", fontSize: 11, marginLeft: 6 }}>
                          (เดิม: {it.original_status})
                        </span>
                      )}
                    </td>
                    <td>{it.attempts}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{it.upstream || "—"}</td>
                    {user?.role === "reviewer" && (
                      <td>
                        <button
                          data-testid="override-open"
                          className="btn-secondary"
                          onClick={() => openOverride(it)}
                        >
                          แก้ผล
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {previewItem && (
        <div className="modal-backdrop" onClick={() => setPreviewItem(null)}>
          <div
            className="card"
            style={{ width: 720, maxWidth: "94vw", maxHeight: "92vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <strong>{previewItem.item_name}</strong>{" "}
                <span className={`badge badge-${previewItem.status}`} style={{ marginLeft: 8 }}>
                  {previewItem.status}
                </span>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  ขนาด {previewItem.width}×{previewItem.height}px · car={previewItem.answer_json?.car ?? 0} ·{" "}
                  bus={previewItem.answer_json?.bus ?? 0} · truck={previewItem.answer_json?.truck ?? 0} ·
                  กรอบที่แสดง {(previewItem.raw_json?.boxes || []).length} กรอบ
                </div>
              </div>
              <button className="btn-secondary" onClick={() => setPreviewItem(null)}>
                ปิด
              </button>
            </div>
            <div style={{ textAlign: "center" }}>
              <AnnotatedImage item={previewItem} maxWidth={660} showLabels={true} />
            </div>
          </div>
        </div>
      )}

      {modalItem && (
        <div className="modal-backdrop">
          <div className="card modal">
            <h3 style={{ marginTop: 0 }}>แก้ผล: {modalItem.item_name}</h3>
            <form onSubmit={submitOverride} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label>
                สถานะใหม่
                <select
                  data-testid="override-status"
                  className="input"
                  style={{ width: "100%", marginTop: 4 }}
                  value={ovStatus}
                  onChange={(e) => setOvStatus(e.target.value)}
                >
                  <option value="OK">OK</option>
                  <option value="WARN">WARN</option>
                  <option value="ALERT">ALERT</option>
                  <option value="INVALID">INVALID</option>
                </select>
              </label>
              <label>
                เหตุผล (อย่างน้อย 10 ตัวอักษร)
                <textarea
                  data-testid="override-reason"
                  className="input"
                  rows={3}
                  style={{ width: "100%", marginTop: 4 }}
                  value={ovReason}
                  onChange={(e) => setOvReason(e.target.value)}
                  placeholder="ระบุเหตุผลการแก้สถานะอย่างน้อย 10 ตัวอักษร"
                />
              </label>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn-secondary" onClick={() => setModalItem(null)}>
                  ยกเลิก
                </button>
                <button data-testid="override-submit" type="submit" className="btn">
                  บันทึกการแก้ผล
                </button>
              </div>
              {ovError && (
                <div data-testid="override-error" className="error-box">
                  {ovError}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
