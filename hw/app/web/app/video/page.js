"use client";
import { useState, useRef } from "react";
import AppShell from "../../components/AppShell.js";

export default function VideoAnalyzePage() {
  const fileRef = useRef(null);
  const [fps, setFps] = useState("1");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("กรุณาเลือกไฟล์วิดีโอ (.mp4, .mov, .webm, .mkv)");
      return;
    }

    const fd = new FormData();
    fd.append("video", file);
    fd.append("fps", fps);

    setLoading(true);
    try {
      const res = await fetch("/api/video/analyze", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `วิเคราะห์วิดีโอไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setResult(data);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell requiredRoles={["staff", "reviewer"]}>
      <div className="card" style={{ maxWidth: 760 }}>
        <h2 style={{ marginTop: 0 }}>🎬 วิเคราะห์วิดีโอจราจรและนับรถ (ฟีเจอร์แถม)</h2>
        <p style={{ color: "var(--muted)", fontSize: 13 }}>
          อัปโหลดวิดีโอ (.mp4 / .mov / .webm / .mkv ไม่เกิน 50 MB) ระบบจะแตกเฟรมด้วย <code>ffmpeg</code>{" "}
          (สูงสุด 30 เฟรม) แล้วยิงผ่าน NGINX ไปนับจำนวนรถ (car / bus / truck) และประเมินสถานะทีละเฟรม
        </p>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input
            ref={fileRef}
            data-testid="video-file"
            type="file"
            accept=".mp4,.mov,.webm,.mkv,video/*"
            className="input"
          />
          <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span>ความถี่การแตกเฟรม:</span>
            <select className="input" value={fps} onChange={(e) => setFps(e.target.value)}>
              <option value="0.5">0.5 เฟรม/วินาที (ทุก 2 วิ)</option>
              <option value="1">1 เฟรม/วินาที (ทุก 1 วิ)</option>
              <option value="2">2 เฟรม/วินาที (ทุก 0.5 วิ)</option>
            </select>
          </label>
          <button data-testid="video-submit" type="submit" className="btn" disabled={loading}>
            {loading ? "กำลังแตกเฟรมและนับรถ..." : "วิเคราะห์วิดีโอ"}
          </button>
          {error && <div className="error-box">{error}</div>}
        </form>
      </div>

      {result && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>
            สรุปผลวิดีโอ: {result.filename} ({result.frame_count} เฟรม)
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 20 }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>รถสูงสุดใน 1 เฟรม</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{result.summary.peak_vehicles_in_frame} คัน</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>เฉลี่ยต่อเฟรม</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{result.summary.avg_vehicles_per_frame} คัน</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>รวมทุกเฟรม (car/bus/truck)</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>
                {result.summary.total_car_detections} / {result.summary.total_bus_detections} /{" "}
                {result.summary.total_truck_detections}
              </div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>สถานะสูงสุดที่พบ</div>
              <div style={{ marginTop: 8 }}>
                <span className={`badge badge-${result.summary.worst_status}`}>
                  {result.summary.worst_status}
                </span>
              </div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>เฟรม</th>
                <th>วินาที</th>
                <th>Car</th>
                <th>Bus</th>
                <th>Truck</th>
                <th>รวม</th>
                <th>สถานะ</th>
                <th>Upstream</th>
              </tr>
            </thead>
            <tbody>
              {result.frames.map((f) => (
                <tr key={f.frame}>
                  <td>#{f.frame}</td>
                  <td>{f.sec}s</td>
                  <td>{f.car}</td>
                  <td>{f.bus}</td>
                  <td>{f.truck}</td>
                  <td><strong>{f.total}</strong></td>
                  <td><span className={`badge badge-${f.status}`}>{f.status}</span></td>
                  <td style={{ fontFamily: "monospace", fontSize: 12 }}>{f.upstream || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
