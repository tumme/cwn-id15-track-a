"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/AppShell.js";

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
      <div className="card" style={{ maxWidth: 420, margin: "40px auto" }}>
        <h2 style={{ marginTop: 0 }}>เข้าสู่ระบบ CoolerCheck</h2>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label>
            ชื่อผู้ใช้
            <input
              data-testid="login-username"
              className="input"
              style={{ width: "100%", marginTop: 4 }}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="staff1 / staff2 / reviewer1 / admin1"
            />
          </label>
          <label>
            รหัสผ่าน
            <input
              data-testid="login-password"
              type="password"
              className="input"
              style={{ width: "100%", marginTop: 4 }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Hw-test-pass"
            />
          </label>
          <button data-testid="login-submit" type="submit" className="btn">
            เข้าสู่ระบบ
          </button>
          {error && (
            <div data-testid="login-error" className="error-box">
              {error}
            </div>
          )}
        </form>
        <p style={{ color: "var(--muted)", fontSize: 12, marginTop: 16 }}>
          บัญชีทดสอบ (รหัสผ่าน <code>Hw-test-pass</code>): <code>staff1</code> (U1) ·{" "}
          <code>staff2</code> (U2) · <code>reviewer1</code> · <code>admin1</code>
        </p>
      </div>
    </AppShell>
  );
}
