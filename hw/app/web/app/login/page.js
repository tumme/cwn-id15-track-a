"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell.js";

const QUICK_USERS = [
  { u: "staff1", label: "staff1 (U1)" },
  { u: "staff2", label: "staff2 (U2)" },
  { u: "reviewer1", label: "reviewer1" },
  { u: "admin1", label: "admin1" },
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "เข้าสู่ระบบไม่สำเร็จ");
      return;
    }
    const role = data.user?.role;
    if (role === "staff") router.push("/submit");
    else if (role === "reviewer") router.push("/results");
    else if (role === "admin") router.push("/telemetry");
    else router.push("/");
  }

  return (
    <AppShell>
      <div className="card" style={{ maxWidth: 440, margin: "48px auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 28 }}>🦺</span>
          <div>
            <h2 style={{ margin: 0, fontSize: 20 }}>SiteGate</h2>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>ระบบตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์</div>
          </div>
        </div>

        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 20 }}>
          <label style={{ fontSize: 13, fontWeight: 500 }}>
            ชื่อผู้ใช้
            <input
              data-testid="login-username"
              className="input"
              style={{ width: "100%", marginTop: 6 }}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="staff1 / staff2 / reviewer1 / admin1"
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 500 }}>
            รหัสผ่าน
            <input
              data-testid="login-password"
              type="password"
              className="input"
              style={{ width: "100%", marginTop: 6 }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Hw-test-pass"
            />
          </label>
          <button data-testid="login-submit" type="submit" className="btn" style={{ marginTop: 4 }}>
            เข้าสู่ระบบ
          </button>
          {error && <div data-testid="login-error" className="error-box">{error}</div>}
        </form>

        <div style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 8 }}>
            คลิกเพื่อกรอกบัญชีทดสอบเร็ว (รหัส <code>Hw-test-pass</code>):
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {QUICK_USERS.map((q) => (
              <button
                key={q.u}
                type="button"
                className="role-chip"
                onClick={() => { setUsername(q.u); setPassword("Hw-test-pass"); }}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
