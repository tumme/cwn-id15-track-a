"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell.js";

export default function SubmitPage() {
  const router = useRouter();
  const fileRef = useRef(null);
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [sending, setSending] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    const files = fileRef.current?.files;
    if (!files || files.length === 0) {
      setError("กรุณาเลือกไฟล์ภาพอย่างน้อย 1 ไฟล์ (G1)");
      return;
    }

    const fd = new FormData();
    fd.append("urgent", String(urgent));
    for (const f of files) {
      fd.append("files", f);
    }

    setSending(true);
    try {
      const res = await fetch("/api/batches", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `ส่งไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setInfo(`รับชุดงานแล้ว (${data.count} รายการ · batch ${data.batch_id})`);
      if (fileRef.current) fileRef.current.value = "";
      router.push("/results");
    } finally {
      setSending(false);
    }
  }

  return (
    <AppShell requiredRoles={["staff"]}>
      <div className="card" style={{ maxWidth: 640 }}>
        <h2 style={{ marginTop: 0 }}>ส่งชุดภาพกล้องหน้าประตูไซต์ (SiteGate)</h2>
        <p style={{ color: "var(--muted)", fontSize: 13 }}>
          ส่งได้ชุดละ 1–30 ภาพ (JPG/PNG ไม่เกิน 5 MB ต่อไฟล์) · งานด่วน (อุบัติเหตุ) ไม่เกิน 5 ภาพต่อชุด
        </p>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input
            ref={fileRef}
            data-testid="submit-files"
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            className="input"
          />
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              data-testid="submit-urgent"
              type="checkbox"
              checked={urgent}
              onChange={(e) => setUrgent(e.target.checked)}
            />
            <span>งานด่วน (ไซต์ที่มีแจ้งเตือนความปลอดภัย · ไม่เกิน 5 รายการ)</span>
          </label>
          <button data-testid="submit-send" type="submit" className="btn" disabled={sending}>
            {sending ? "กำลังส่ง..." : "ส่งชุดภาพ"}
          </button>
          {error && (
            <div data-testid="submit-error" className="error-box">
              {error}
            </div>
          )}
          {info && <div style={{ color: "var(--ok)" }}>{info}</div>}
        </form>
      </div>
    </AppShell>
  );
}
