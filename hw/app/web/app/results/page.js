"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import AppShell from "../../components/AppShell.js";

const CATS = ["person", "no_hardhat", "no_mask", "no_vest"];
const CAT_COLORS = ["#111111", "#ee3b3b", "#9aa0a0", "#c9b9ad", "#555555", "#8c8c8c"];
const BOX_COLORS = {
  car: "#111111", bus: "#c98a12", truck: "#ee3b3b",
  RBC: "#ee3b3b", WBC: "#111111", Platelets: "#c98a12",
  person: "#111111", no_hardhat: "#ee3b3b", no_mask: "#c98a12", no_vest: "#ee3b3b",
  cola: "#ee3b3b", fanta: "#c98a12", sprite: "#111111",
};

function extractItemView(it) {
  const ans = it.answer_json || {};
  const pid = 7;
  if (pid === 1) {
    const c = ans.car ?? 0, b = ans.bus ?? 0, t = ans.truck ?? 0;
    const tot = c + b + t;
    const top = c >= b && c >= t ? "car" : b >= t ? "bus" : "truck";
    return { cat: tot > 0 ? top : "car", metric: tot, detail: `car:${c} · bus:${b} · truck:${t}`, counts: { car: c, bus: b, truck: t } };
  }
  if (pid === 2) {
    return { cat: ans.label || "neu", metric: ans.conf_pct ?? 0, detail: `${ans.label ?? "-"} · conf ${ans.conf_pct ?? 0}%` };
  }
  if (pid === 3) {
    const mh = ans.missing_headers ?? 0;
    const score = Math.max(0, 100 - mh * 25);
    return { cat: it.status, metric: score, detail: `net:${ans.net_c ?? "-"} · vat:${ans.vat_c ?? "-"} · gross:${ans.gross_c ?? "-"}` };
  }
  if (pid === 4) {
    return { cat: ans.category || "Apparel", metric: ans.conf_pct ?? 0, sub: `${ans.desc_len ?? 0} ตัวอักษร`, detail: `${ans.category ?? "-"} (${ans.conf_pct ?? 0}% · L=${ans.desc_len ?? 0})` };
  }
  if (pid === 5) {
    const c = CATS.includes(ans.category) ? ans.category : "OTHER";
    return { cat: c, metric: ans.conf_pct ?? 0, sub: `${ans.reply_len ?? 0} ตัวอักษร`, detail: `${ans.category ?? "-"} (${ans.conf_pct ?? 0}% · reply=${ans.reply_len ?? 0})` };
  }
  if (pid === 6) {
    return { cat: ans.label || "no_damage", metric: ans.p_pct ?? 0, detail: `${ans.label ?? "-"} (p=${ans.p_pct ?? 0}%)` };
  }
  if (pid === 7) {
    const P = ans.P ?? 0, NH = ans.NH ?? 0, NM = ans.NM ?? 0, NV = ans.NV ?? 0;
    const top = NH > 0 ? "no_hardhat" : NM > 0 ? "no_mask" : NV > 0 ? "no_vest" : "person";
    return { cat: top, metric: P, detail: `P:${P} · NH:${NH} · NM:${NM} · NV:${NV}`, counts: { person: P, no_hardhat: NH, no_mask: NM, no_vest: NV } };
  }
  if (pid === 8) {
    return { cat: it.status, metric: ans.items_count ?? 0, detail: `I:${ans.items_count ?? 0} · S:${ans.items_sum ?? 0} · T:${ans.total ?? "-"}` };
  }
  if (pid === 9) {
    const r = ans.rbc ?? 0, w = ans.wbc ?? 0, pl = ans.plt ?? 0;
    const top = r >= w && r >= pl ? "RBC" : w >= pl ? "WBC" : "Platelets";
    return { cat: top, metric: r + w + pl, detail: `RBC:${r} · WBC:${w} · PLT:${pl}`, counts: { RBC: r, WBC: w, Platelets: pl } };
  }
  const co = ans.cola ?? 0, fa = ans.fanta ?? 0, sp = ans.sprite ?? 0;
  const top = co >= fa && co >= sp ? "cola" : fa >= sp ? "fanta" : "sprite";
  return { cat: top, metric: co + fa + sp, detail: `Cola:${co} · Fanta:${fa} · Sprite:${sp}`, counts: { cola: co, fanta: fa, sprite: sp } };
}

function AnnotatedImage({ item, maxWidth = 52, showLabels = false }) {
  const w = item.width || 640;
  const h = item.height || 640;
  const boxes = item.raw_json?.boxes || [];
  const confThr = item.raw_json?.conf_threshold ?? 0.25;
  const visibleBoxes = boxes.filter((b) => (b.conf ?? 1) >= confThr);

  if (!item.has_image) {
    return <span style={{ color: "var(--muted)", fontSize: 11 }}>TXT</span>;
  }

  return (
    <div style={{ position: "relative", display: "inline-block", width: maxWidth, maxWidth: "100%", lineHeight: 0 }}>
      <img src={`/api/results/${item.id}/image`} alt={item.item_name} style={{ width: "100%", height: "auto", display: "block" }} />
      {visibleBoxes.length > 0 && (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          {visibleBoxes.map((b, idx) => {
            const [x1, y1, x2, y2] = b.xyxy || [0, 0, 0, 0];
            const color = BOX_COLORS[b.cls] || "#ee3b3b";
            return (
              <g key={idx}>
                <rect x={x1} y={y1} width={Math.max(1, x2 - x1)} height={Math.max(1, y2 - y1)} fill="none" stroke={color} strokeWidth={showLabels ? 3 : 6} />
                {showLabels && (
                  <>
                    <rect x={x1} y={Math.max(0, y1 - 18)} width={Math.min(w - x1, 90)} height={18} fill={color} fillOpacity="0.9" />
                    <text x={x1 + 4} y={Math.max(13, y1 - 4)} fill="#fff" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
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

function SemiGauge({ pct }) {
  const cx = 120, cy = 120, R = 96;
  const arc = (r) => `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const ticks = [];
  for (let i = 0; i <= 60; i++) {
    const a = Math.PI * (1 - i / 60);
    const c = Math.cos(a), s = Math.sin(a);
    ticks.push(
      <line key={i} x1={cx + c * 112} y1={cy - s * 112} x2={cx + c * (i % 5 ? 106 : 102)} y2={cy - s * (i % 5 ? 106 : 102)} stroke={i % 5 ? "#c8c8c4" : "#888"} strokeWidth="1" />
    );
  }
  return (
    <div style={{ flex: 1, position: "relative" }}>
      <svg className="gauge" viewBox="0 0 240 130">
        {ticks}
        <path d={arc(R - 12)} fill="none" stroke="var(--grey)" strokeWidth="22" />
        <path className="arc" d={arc(R - 12)} fill="none" stroke="var(--red)" strokeWidth="22" pathLength="100" strokeDasharray={`${pct} 100`} />
      </svg>
      <div className="g-val">
        <b>{pct}</b>
        <span>%</span>
      </div>
    </div>
  );
}

function LollipopChart({ counts }) {
  const keys = Object.keys(counts);
  const vals = keys.map((k) => counts[k] || 0);
  const max = Math.max(...vals, 1);
  const total = vals.reduce((a, b) => a + b, 0);
  const avg = keys.length ? total / keys.length : 0;
  const topIdx = vals.indexOf(Math.max(...vals));
  const topKey = keys[topIdx] || "—";
  const W = 400, H = 170, base = 140;
  const h = (v) => (v / max) * 100;
  const gap = W / Math.max(keys.length, 1);

  return (
    <svg className="lolli" viewBox="0 0 400 170" preserveAspectRatio="none">
      <line x1="0" y1={base - h(avg)} x2={W} y2={base - h(avg)} stroke="#999" strokeDasharray="3 4" strokeWidth="1" />
      <rect x="0" y={base - h(avg) - 9} width="64" height="18" rx="4" fill="#111" />
      <text x="32" y={base - h(avg) + 4} fontSize="10" fill="#fff" textAnchor="middle" fontFamily="Inter">
        เฉลี่ย {avg.toFixed(1)}
      </text>
      {keys.map((k, i) => {
        const x = gap * i + gap / 2;
        const isTop = k === topKey && vals[i] > 0;
        const y = base - h(vals[i]);
        return (
          <g key={k}>
            <line x1={x} y1={y} x2={x} y2={base} stroke={isTop ? "var(--red)" : "#555"} strokeWidth={isTop ? 2 : 1.4} />
            {isTop ? (
              <g>
                <circle cx={x} cy={y} r="9" fill="var(--red)" />
                <text x={x} y={y + 3.5} fontSize="9.5" fill="#fff" textAnchor="middle" fontFamily="Inter" fontWeight="600">
                  {vals[i]}
                </text>
              </g>
            ) : (
              <circle cx={x} cy={y} r="3.5" fill="#555" />
            )}
            <text x={x} y={H - 8} fontSize="10" fill="#8c8c8c" textAnchor="middle" fontFamily="Inter">
              {k} · {vals[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Sparkline({ values }) {
  if (!values.length) return <div className="dots" />;
  const W = 300, H = 150;
  const max = Math.max(...values, 100);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const pts = values.map((v, i) => [
    values.length === 1 ? W / 2 : (i / (values.length - 1)) * W,
    H - 16 - ((v - min) / span) * (H - 32),
  ]);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2;
    d += ` C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`;
  }
  const pk = pts.reduce((a, b) => (b[1] < a[1] ? b : a), pts[0]);
  return (
    <div className="dots">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <path d={d} fill="none" stroke="var(--red)" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        <circle cx={pk[0]} cy={pk[1]} r="5" fill="var(--red)" />
      </svg>
    </div>
  );
}

export default function ResultsPage() {
  const [items, setItems] = useState([]);
  const [user, setUser] = useState(null);
  const [fStatus, setFStatus] = useState("all");
  const [fCat, setFCat] = useState("all");
  const [q, setQ] = useState("");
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
    const id = setInterval(load, 1500);
    return () => clearInterval(id);
  }, [load]);

  const enriched = useMemo(
    () => items.map((it) => ({ ...it, _v: extractItemView(it) })),
    [items]
  );

  const doneItems = enriched.filter((x) => !["PENDING", "PROCESSING"].includes(x.status));
  const okCount = doneItems.filter((x) => x.status === "OK").length;
  const okPct = doneItems.length ? Math.round((okCount / doneItems.length) * 100) : 0;
  const urgentCount = enriched.filter((x) => x.urgent).length;

  const catCounts = useMemo(() => {
    const map = Object.fromEntries(CATS.map((c) => [c, 0]));
    for (const it of doneItems) {
      if (it._v.counts) {
        for (const [k, v] of Object.entries(it._v.counts)) {
          if (k in map) map[k] += v;
        }
      } else if (it._v.cat in map) {
        map[it._v.cat] += 1;
      }
    }
    return map;
  }, [doneItems]);

  const topCat = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
  const metricVals = doneItems.slice().reverse().map((x) => Number(x._v.metric) || 0);
  const avgMetric = metricVals.length ? Math.round(metricVals.reduce((a, b) => a + b, 0) / metricVals.length) : 0;

  const statusRows = [
    ["OK", "ปกติ", "var(--ink)"],
    ["WARN", "ต้องดู", "#c98a12"],
    ["ALERT", "จัดการทันที", "var(--red)"],
    ["INVALID", "ไม่ผ่านเงื่อนไข", "var(--muted)"],
    ["PENDING", "กำลังประมวลผล", "var(--red)"],
  ];

  const filtered = enriched.filter((it) => {
    if (fStatus !== "all") {
      if (fStatus === "PENDING") {
        if (!["PENDING", "PROCESSING"].includes(it.status)) return false;
      } else if (fStatus === "INVALID") {
        if (!["INVALID", "ERROR"].includes(it.status)) return false;
      } else if (it.status !== fStatus) return false;
    }
    if (fCat !== "all" && it._v.cat !== fCat) return false;
    if (q.trim() && !String(it.item_name || "").toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });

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

  const needAction = enriched.filter((x) => x.status === "WARN" || x.status === "ALERT").length;

  return (
    <AppShell requiredRoles={["staff", "reviewer"]}>
      <div className="page-head">
        <div>
          <small>ข้อ 7 · Track A · ภาพ</small>
          <h1>ผลการตรวจอุปกรณ์ความปลอดภัย</h1>
        </div>
        <button className="pill" onClick={load}>
          ↻ รีเฟรช
        </button>
      </div>

      <div className="tiles">
        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.4">
                <path d="M4 12a8 8 0 0 1 16 0" />
                <path d="M12 12l4-4" />
              </svg>
            </div>
            <h3>ภาพรวม</h3>
            <span className="r">{items.length} รายการ</span>
          </div>
          <div className="t-sub">สัดส่วนรายการที่ผ่านเกณฑ์ (OK) ในชุดล่าสุด</div>
          <div className="t-body">
            <div className="side-stats">
              <div><b>{doneItems.length}</b>ตรวจแล้ว</div>
              <div><b>{items.length - doneItems.length}</b>กำลังประมวลผล</div>
              <div><b>{urgentCount}</b>งานด่วน</div>
            </div>
            <SemiGauge pct={okPct} />
          </div>
          <div className="t-foot">
            <span>{items[0]?.upstream || "AI Pipeline"}</span>
            <span>เกณฑ์สีแดง &lt; 90%</span>
          </div>
        </section>

        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="#111">
                <rect x="4" y="11" width="3" height="9" />
                <rect x="10.5" y="5" width="3" height="15" />
                <rect x="17" y="8" width="3" height="12" />
              </svg>
            </div>
            <h3>คลาสความปลอดภัย</h3>
            <span className="r">{topCat}</span>
          </div>
          <div className="t-sub">{CATS.length} กลุ่ม · พบมากที่สุดคือ {topCat}</div>
          <div className="t-body">
            <LollipopChart counts={catCounts} />
          </div>
        </section>

        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.4">
                <path d="M3 17l6-6 4 4 8-8" />
              </svg>
            </div>
            <h3>ผู้ปฏิบัติงานเฉลี่ยต่อภาพ</h3>
            <span className="r">เกณฑ์ 0 ฝ่าฝืน</span>
          </div>
          <div className="t-sub">แนวโน้มค่าจากโมเดล เรียงตามลำดับที่ส่ง</div>
          <div className="t-body">
            <div className="big">{avgMetric}</div>
            <Sparkline values={metricVals} />
          </div>
          <div className="t-foot">
            <span>
              {metricVals.length
                ? `ต่ำสุด ${Math.min(...metricVals)} · สูงสุด ${Math.max(...metricVals)} คน`
                : "ยังไม่มีข้อมูล"}
            </span>
            <span className="pill" style={{ cursor: "default", padding: "4px 10px", fontSize: 11 }}>
              {okPct >= 90 ? "✓ อยู่ในเกณฑ์" : "! ต่ำกว่าเกณฑ์"}
            </span>
          </div>
        </section>

        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="#111">
                <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
              </svg>
            </div>
            <h3>สถานะ</h3>
            <span className="r">{needAction ? `${needAction} ต้องจัดการ` : "ไม่มีงานค้าง"}</span>
          </div>
          <div className="t-sub">กดเพื่อกรองรายการในตารางด้านล่าง</div>
          <div className="t-body">
            <div className="slist">
              {statusRows.map(([k, th, col]) => {
                const cnt =
                  k === "PENDING"
                    ? enriched.filter((x) => ["PENDING", "PROCESSING"].includes(x.status)).length
                    : k === "INVALID"
                    ? enriched.filter((x) => ["INVALID", "ERROR"].includes(x.status)).length
                    : enriched.filter((x) => x.status === k).length;
                const w = items.length ? (cnt / items.length) * 100 : 0;
                return (
                  <button
                    key={k}
                    className={`srow ${fStatus === k ? "active" : ""}`}
                    onClick={() => setFStatus(fStatus === k ? "all" : k)}
                  >
                    <span className="n">{cnt}</span>
                    <span className="sl">{k} · {th}</span>
                    <span className="bar">
                      <i style={{ width: `${w}%`, background: col }} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <div className="panel">
        <div className="toolbar">
          <h3>รายการทั้งหมด ({filtered.length})</h3>
          <div className="chips">
            {["all", ...CATS].map((c) => (
              <button key={c} className={`chip ${fCat === c ? "active" : ""}`} onClick={() => setFCat(c)}>
                {c === "all" ? "ทุกหมวด" : c}
              </button>
            ))}
          </div>
          <div className="search">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#8c8c8c" strokeWidth="2.5">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อไฟล์" />
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>รายการ</th>
                <th>ผลวิเคราะห์</th>
                <th className="hide-md">ตัวชี้วัด</th>
                <th>สถานะ</th>
                <th className="hide-md">upstream</th>
                {user?.role === "reviewer" && <th>แก้ผล</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const isProc = ["PENDING", "PROCESSING"].includes(it.status);
                const catIdx = Math.max(0, CATS.indexOf(it._v.cat));
                const tickOn = Math.min(20, Math.round((Number(it._v.metric) || 0) / 5));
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
                    <td className="idx">{it.seq != null ? String(it.seq).padStart(2, "0") : "—"}</td>
                    <td>
                      <div className="item-cell">
                        <div className="thumb-box" onClick={() => it.has_image && setPreviewItem(it)} title="คลิกเพื่อขยายดูภาพ">
                          <AnnotatedImage item={it} maxWidth={52} showLabels={false} />
                        </div>
                        <div>
                          <div className="fname">{it.item_name}</div>
                          <div className="fmeta">
                            {it.unit} · {it.urgent ? <span className="urg">ด่วน</span> : "ปกติ"}
                            {it.width ? ` · ${it.width}×${it.height}px` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {isProc ? (
                        <span style={{ color: "var(--muted)" }}>กำลังวิเคราะห์…</span>
                      ) : (
                        <div>
                          <span className="cat-dot">
                            <i style={{ background: CAT_COLORS[catIdx % CAT_COLORS.length] }} />
                            {it._v.detail}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="hide-md">
                      {!isProc && (
                        <div className="conf-wrap">
                          <b style={{ fontWeight: 300, fontSize: 15, minWidth: 36 }}>
                            {it._v.metric}
                          </b>
                          <div className="ticks">
                            {Array.from({ length: 20 }, (_, i) => (
                              <i key={i} className={i < tickOn ? "on" : ""} />
                            ))}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`st ${it.status}`}>{it.status}</span>
                      {it.original_status && it.original_status !== it.status && (
                        <span style={{ color: "var(--muted)", fontSize: 11, marginLeft: 6 }}>
                          (เดิม: {it.original_status})
                        </span>
                      )}
                    </td>
                    <td className="hide-md up">
                      {it.upstream || "—"}
                      <br />
                      ลอง {it.attempts} ครั้ง
                    </td>
                    {user?.role === "reviewer" && (
                      <td>
                        <button data-testid="override-open" className="btn-secondary" onClick={() => openOverride(it)}>
                          แก้ผล
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && <div className="empty">ไม่พบรายการที่ตรงกับตัวกรอง</div>}
        </div>
      </div>

      {previewItem && (
        <div className="modal-backdrop" onClick={() => setPreviewItem(null)}>
          <div className="card" style={{ width: 720, maxWidth: "94vw", maxHeight: "92vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <strong>{previewItem.item_name}</strong>
                <span className={`badge badge-${previewItem.status}`} style={{ marginLeft: 8 }}>
                  {previewItem.status}
                </span>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  ขนาด {previewItem.width}×{previewItem.height}px · ผลลัพธ์: {JSON.stringify(previewItem.answer_json || {})}
                </div>
              </div>
              <button className="btn-secondary" onClick={() => setPreviewItem(null)}>ปิด</button>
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
            <h3 style={{ marginBottom: 12 }}>แก้ผล: {modalItem.item_name}</h3>
            <form onSubmit={submitOverride} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label>
                สถานะใหม่
                <select data-testid="override-status" className="input" style={{ marginTop: 4 }} value={ovStatus} onChange={(e) => setOvStatus(e.target.value)}>
                  <option value="OK">OK</option>
                  <option value="WARN">WARN</option>
                  <option value="ALERT">ALERT</option>
                  <option value="INVALID">INVALID</option>
                </select>
              </label>
              <label>
                เหตุผล (อย่างน้อย 10 ตัวอักษร)
                <textarea data-testid="override-reason" className="input" rows={3} style={{ marginTop: 4 }} value={ovReason} onChange={(e) => setOvReason(e.target.value)} placeholder="ระบุเหตุผลการแก้สถานะอย่างน้อย 10 ตัวอักษร" />
              </label>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn-secondary" onClick={() => setModalItem(null)}>ยกเลิก</button>
                <button data-testid="override-submit" type="submit" className="btn">บันทึกการแก้ผล</button>
              </div>
              {ovError && <div data-testid="override-error" className="error-box">{ovError}</div>}
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
