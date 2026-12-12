"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import AppShell from "../../components/AppShell.js";

const BOX_COLORS = {
  car: "#22c55e",
  bus: "#f59e0b",
  truck: "#ee3b3b",
};

export default function VideoAnalyzePage() {
  const fileRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const busyRef = useRef(false);

  const [videoUrl, setVideoUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [drag, setDrag] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rateMs, setRateMs] = useState(250); // 4 FPS real-time detection
  const [live, setLive] = useState({
    car: 0,
    bus: 0,
    truck: 0,
    total: 0,
    status: "OK",
    boxes: [],
    width: 640,
    height: 360,
    upstream: "",
    latency_ms: 0,
    peak: 0,
    frames: 0,
  });
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  function loadVideoFile(file) {
    if (!file) return;
    setError("");
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setFileName(file.name);
    setLive({
      car: 0,
      bus: 0,
      truck: 0,
      total: 0,
      status: "OK",
      boxes: [],
      width: 640,
      height: 360,
      upstream: "",
      latency_ms: 0,
      peak: 0,
      frames: 0,
    });
  }

  const detectCurrentFrame = useCallback(async () => {
    const vid = videoRef.current;
    const cvs = canvasRef.current;
    if (!vid || !cvs || busyRef.current || vid.readyState < 2) return;
    if (!vid.videoWidth || !vid.videoHeight) return;

    busyRef.current = true;
    try {
      // Scale to max 640px width for blazing-fast real-time inference
      const scale = Math.min(1, 640 / vid.videoWidth);
      const w = Math.max(160, Math.round(vid.videoWidth * scale));
      const h = Math.max(90, Math.round(vid.videoHeight * scale));
      cvs.width = w;
      cvs.height = h;
      const ctx = cvs.getContext("2d");
      ctx.drawImage(vid, 0, 0, w, h);
      const dataUrl = cvs.toDataURL("image/jpeg", 0.78);
      const b64 = dataUrl.split(",")[1];

      const res = await fetch("/api/video/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_b64: b64, width: w, height: h, filename: fileName }),
      });
      if (!res.ok) return;
      const d = await res.json();
      setLive((prev) => ({
        car: d.car,
        bus: d.bus,
        truck: d.truck,
        total: d.total,
        status: d.status,
        boxes: d.boxes || [],
        width: d.width || w,
        height: d.height || h,
        upstream: d.upstream || prev.upstream,
        latency_ms: d.latency_ms || 0,
        peak: Math.max(prev.peak, d.total || 0),
        frames: prev.frames + 1,
      }));
    } catch {
      // ignore transient frame errors during seek
    } finally {
      busyRef.current = false;
    }
  }, [fileName]);

  useEffect(() => {
    if (!videoUrl || !playing) return;
    detectCurrentFrame();
    const id = setInterval(detectCurrentFrame, rateMs);
    return () => clearInterval(id);
  }, [videoUrl, playing, rateMs, detectCurrentFrame]);

  return (
    <AppShell requiredRoles={["staff", "reviewer"]}>
      <div className="page-head">
        <div>
          <small>ข้อ 1 · RoadCount · Real-Time Video Detection</small>
          <h1>นับรถในวิดีโอแบบ Real-Time</h1>
        </div>
        {videoUrl && (
          <div className="quick-bar">
            <select
              className="role-select"
              value={rateMs}
              onChange={(e) => setRateMs(Number(e.target.value))}
              title="ความถี่การตรวจจับ"
            >
              <option value={500}>2 FPS</option>
              <option value={250}>4 FPS (แนะนำ)</option>
              <option value={150}>6 FPS</option>
            </select>
            <button
              type="button"
              className="pill ghost"
              onClick={() => fileRef.current?.click()}
            >
              เปลี่ยนวิดีโอ
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        data-testid="video-file"
        type="file"
        accept=".mp4,.mov,.webm,.mkv,video/*"
        hidden
        onChange={(e) => {
          loadVideoFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {!videoUrl ? (
        <section className="tile" style={{ maxWidth: 820 }}>
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="#111">
                <path d="M4 5h12a2 2 0 0 1 2 2v2l4-2v10l-4-2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
              </svg>
            </div>
            <h3>อัปโหลดวิดีโอจราจร</h3>
            <span className="r">MP4 / MOV / WebM</span>
          </div>
          <div className="t-sub">
            เลือกหรือลากวางวิดีโอ ระบบจะเล่นพร้อมตีกรอบและนับรถ (Car / Bus / Truck) บนภาพแบบ Real-Time ทันที
          </div>
          <label
            className={`drop ${drag ? "drag" : ""}`}
            onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDrag(false); }}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              loadVideoFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileRef.current?.click()}
          >
            <div className="drop-in">
              <div className="plus">+</div>
              <b>ลากวิดีโอมาวาง หรือคลิกเพื่อเลือกไฟล์</b>
              <span>รองรับ .mp4 · .mov · .webm · .mkv (เล่นและนับสดทันทีไม่ต้องรอ)</span>
            </div>
          </label>
          {error && <div className="err">{error}</div>}
        </section>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {/* Live Metric Strip */}
          <div className="m-strip" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
            <div className="m-cell" style={{ background: "var(--card)" }}>
              <b style={{ fontSize: 34, color: "#15803d" }}>{live.car}</b>
              <span>Car (รถยนต์)</span>
            </div>
            <div className="m-cell" style={{ background: "var(--card)" }}>
              <b style={{ fontSize: 34, color: "#b45309" }}>{live.bus}</b>
              <span>Bus (รถบัส)</span>
            </div>
            <div className={`m-cell ${live.truck >= 8 ? "warn" : ""}`} style={{ background: live.truck >= 8 ? undefined : "var(--card)" }}>
              <b style={{ fontSize: 34, color: "var(--red)" }}>{live.truck}</b>
              <span>Truck (รถบรรทุก)</span>
            </div>
            <div className={`m-cell ${live.total >= 30 ? "warn" : ""}`} style={{ background: live.total >= 30 ? undefined : "var(--card)" }}>
              <b style={{ fontSize: 34 }}>{live.total}</b>
              <span>รวมในเฟรมนี้</span>
            </div>
            <div className="m-cell" style={{ background: "var(--card)" }}>
              <b style={{ fontSize: 34 }}>{live.peak}</b>
              <span>สูงสุดที่พบ</span>
            </div>
          </div>

          {/* Live Video + Real-Time Bounding Box Overlay */}
          <div className="panel" style={{ overflow: "hidden" }}>
            <div
              style={{
                position: "relative",
                background: "#000",
                width: "100%",
                lineHeight: 0,
              }}
            >
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                autoPlay
                muted
                loop
                playsInline
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onSeeked={() => detectCurrentFrame()}
                onLoadedData={() => detectCurrentFrame()}
                style={{ width: "100%", maxHeight: "68vh", display: "block", objectFit: "contain" }}
              />

              {/* Bounding Boxes SVG Overlay synced to video */}
              {live.boxes.length > 0 && (
                <svg
                  viewBox={`0 0 ${live.width} ${live.height}`}
                  preserveAspectRatio="xMidYMid meet"
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    pointerEvents: "none",
                  }}
                >
                  {live.boxes.map((b, idx) => {
                    const [x1, y1, x2, y2] = b.xyxy || [0, 0, 0, 0];
                    const color = BOX_COLORS[b.cls] || "#ee3b3b";
                    const bw = Math.max(2, x2 - x1);
                    const bh = Math.max(2, y2 - y1);
                    return (
                      <g key={idx}>
                        <rect x={x1} y={y1} width={bw} height={bh} fill="none" stroke={color} strokeWidth="2.5" />
                        <rect x={x1} y={Math.max(0, y1 - 16)} width={Math.min(live.width - x1, 78)} height="16" fill={color} fillOpacity="0.9" />
                        <text x={x1 + 4} y={Math.max(12, y1 - 4)} fill="#fff" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
                          {b.cls} {b.conf != null ? b.conf.toFixed(2) : ""}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}

              {/* Live HUD Overlay Top-Left */}
              <div
                style={{
                  position: "absolute",
                  top: 12,
                  left: 12,
                  background: "rgba(17,17,17,0.82)",
                  color: "#fff",
                  padding: "8px 14px",
                  borderRadius: 6,
                  fontFamily: "var(--mono)",
                  fontSize: 12,
                  lineHeight: 1.5,
                  pointerEvents: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span className="proc-dot" style={{ width: 8, height: 8, background: playing ? "var(--red)" : "#888" }} />
                  <b>{playing ? "LIVE" : "PAUSED"}</b>
                </span>
                <span>Car: {live.car}</span>
                <span>Bus: {live.bus}</span>
                <span>Truck: {live.truck}</span>
                <span className={`badge badge-${live.status}`}>{live.status}</span>
              </div>
            </div>

            <div className="rc-foot" style={{ padding: "12px 20px" }}>
              <div className="rc-legend" style={{ border: "none", padding: 0, background: "none" }}>
                <span><i style={{ background: "#22c55e" }} />car</span>
                <span><i style={{ background: "#f59e0b" }} />bus</span>
                <span><i style={{ background: "#ee3b3b" }} />truck</span>
              </div>
              <span className="up">
                {fileName} · {live.upstream || "YOLO11s"} · {live.latency_ms}ms/เฟรม · ตรวจแล้ว {live.frames} เฟรม
              </span>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
