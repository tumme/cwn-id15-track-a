"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell.js";

const MAX = 30;
const MAX_URG = 5;
const MAX_SIZE = 5 * 1024 * 1024;
const isImage = (f) => /\.(jpe?g|png)$/i.test(f.name) || ["image/jpeg", "image/png"].includes(f.type);
const mb = (b) => `${(b / 1048576).toFixed(1)} MB`;

export default function SubmitPage() {
  const router = useRouter();
  const fileRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [drag, setDrag] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const urls = files.map((f) => ({ name: f.name, size: f.size, img: isImage(f), url: URL.createObjectURL(f) }));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u.url));
  }, [files]);

  const lim = urgent ? MAX_URG : MAX;
  const n = files.length;
  const bad = files.filter((f) => f.size > MAX_SIZE).length;
  const notImg = files.filter((f) => !isImage(f)).length;
  const totalBytes = files.reduce((a, f) => a + f.size, 0);

  let clientErr = "";
  if (n > lim) clientErr = urgent ? `งานด่วนส่งได้ไม่เกิน ${MAX_URG} รูป · ลบออก ${n - lim} รูป หรือยกเลิกงานด่วน` : `ส่งได้ไม่เกิน ${MAX} รูปต่อชุด · ลบออก ${n - lim} รูป`;
  else if (bad > 0) clientErr = `มี ${bad} ไฟล์เกิน 5 MB (กรอบแดง) · กด × เพื่อลบออกก่อนส่ง`;
  else if (notImg > 0) clientErr = `มี ${notImg} ไฟล์ที่ไม่ใช่ JPG / PNG (กรอบแดง) · กด × เพื่อลบออกก่อนส่ง`;

  function addFiles(fileList) {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;
    setError("");
    setFiles((prev) => [...prev, ...arr]);
  }

  function removeAt(idx) {
    setError("");
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (files.length === 0) {
      setError("กรุณาเลือกไฟล์ภาพอย่างน้อย 1 ไฟล์ (G1)");
      return;
    }
    const fd = new FormData();
    fd.append("urgent", String(urgent));
    for (const f of files) fd.append("files", f);

    setSending(true);
    try {
      const res = await fetch("/api/batches", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `ส่งไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setFiles([]);
      router.push("/results");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ · ลองอีกครั้ง");
    } finally {
      setSending(false);
    }
  }

  return (
    <AppShell requiredRoles={["staff"]} narrow>
      <div className="page-head">
        <div>
          <small>ข้อ 7 · Track A · ภาพ</small>
          <h1>ส่งชุดภาพกล้องหน้าประตูไซต์</h1>
        </div>
      </div>

      <form onSubmit={onSubmit} className="layout">
        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="#1967d2" strokeWidth="2.4">
                <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
              </svg>
            </div>
            <h3>1. เลือกภาพ</h3>
            <span className="r">JPG / PNG</span>
          </div>
          <div className="t-sub">ระบบจะตรวจจับคนงานและอุปกรณ์เซฟตี้ (หมวก / หน้ากาก / เสื้อสะท้อนแสง) อัตโนมัติ</div>

          <label
            className={`drop ${drag ? "drag" : ""} ${n ? "compact" : ""}`}
            onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDrag(false); }}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              addFiles(e.dataTransfer.files);
            }}
          >
            <input
              ref={fileRef}
              data-testid="submit-files"
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              multiple
              style={{ position: "absolute", opacity: 0, width: 1, height: 1, pointerEvents: "none" }}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="drop-in">
              <div className="plus">+</div>
              <b>{n ? "เพิ่มภาพอีก" : "ลากรูปมาวาง หรือคลิกเพื่อเลือก"}</b>
              <span>สูงสุด {lim} ภาพต่อชุด · ไม่เกิน 5 MB ต่อไฟล์</span>
            </div>
          </label>

          {previews.length > 0 && (
            <>
              <div className="thumbs-head">
                <span>เลือกแล้ว {n} ภาพ · {mb(totalBytes)}</span>
                <button type="button" className="link-btn" onClick={() => { setFiles([]); setError(""); }}>
                  ล้างทั้งหมด
                </button>
              </div>
              <div className="thumbs">
                {previews.map((u, i) => (
                  <div key={i} className={`th ${u.size > MAX_SIZE || !u.img ? "bad" : ""}`} title={`${u.name} · ${mb(u.size)}`}>
                    {u.img ? <img src={u.url} alt={u.name} /> : <span className="noimg">{u.name}</span>}
                    <span className="sz">{!u.img ? "ไม่ใช่ภาพ" : u.size > MAX_SIZE ? "เกิน 5 MB" : mb(u.size)}</span>
                    <button type="button" className="x" aria-label={`ลบ ${u.name}`} onClick={(e) => { e.preventDefault(); removeAt(i); }}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="tile">
          <div className="t-head">
            <div className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="#1967d2" strokeWidth="2.4">
                <path d="M5 12l5 5L20 7" />
              </svg>
            </div>
            <h3>2. ตรวจแล้วส่ง</h3>
            <span className="r">สูงสุด {lim}</span>
          </div>

          <div className="counter">
            <b style={{ color: n > lim ? "var(--red)" : undefined }}>{n}</b>
            <span>/ {lim} ภาพ</span>
          </div>

          <div className="cbar">
            {Array.from({ length: lim }, (_, i) => (
              <i key={i} className={i < n ? (n > lim ? "over" : "on") : ""} />
            ))}
          </div>

          <div className="rules">
            <div>
              ขนาดรวม<b>{mb(totalBytes)}</b>
            </div>
            <div>
              ไฟล์เกิน 5 MB
              <b style={{ color: bad ? "var(--red)" : undefined }}>{bad}</b>
            </div>
          </div>

          <label className={`urgent ${urgent ? "on" : ""}`}>
            <input
              data-testid="submit-urgent"
              type="checkbox"
              checked={urgent}
              onChange={(e) => setUrgent(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "var(--red)", cursor: "pointer", flex: "none" }}
            />
            <div>
              <strong>งานด่วน · ลัดคิวก่อนงานปกติ</strong>
              <small>สำหรับไซต์ที่มีแจ้งเตือนความปลอดภัย · ไม่เกิน {MAX_URG} รูป (G3 · 4:1)</small>
            </div>
          </label>

          <div className="err" data-testid="submit-error" role="alert">
            {error || clientErr}
          </div>

          <button data-testid="submit-send" type="submit" className="go" disabled={sending || n === 0}>
            <span>
              {sending
                ? "กำลังส่ง…"
                : n > 0
                ? `ส่งชุดภาพ ${n} รูป${urgent ? " · ด่วน" : ""}`
                : "เลือกภาพก่อนส่ง"}
            </span>
            <span className="arr">→</span>
          </button>
          <div className="go-hint">ส่งแล้วจะพาไปหน้าผลการตรวจ ดูความคืบหน้าได้ทันที</div>
        </section>
      </form>
    </AppShell>
  );
}
