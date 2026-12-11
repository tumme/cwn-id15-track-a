"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function AppShell({ children, requiredRoles }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [stamp, setStamp] = useState(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setUser(d.user || null);
        setStamp(d.stamp || null);
        setChecked(true);
        if (requiredRoles) {
          if (!d.user) {
            router.replace("/login");
          } else if (!requiredRoles.includes(d.user.role)) {
            router.replace("/login");
          }
        }
      })
      .catch(() => setChecked(true));
    return () => {
      active = false;
    };
  }, [requiredRoles, router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <>
      <nav className="nav">
        <div className="nav-links">
          <strong>🚦 CoolerCheck</strong>
          {user?.role === "staff" && (
            <>
              <Link href="/submit">ส่งชุดภาพ</Link>
              <Link href="/results">ผลการตรวจ</Link>
              <Link href="/video">🎬 วิดีโอ (แถม)</Link>
            </>
          )}
          {user?.role === "reviewer" && (
            <>
              <Link href="/results">ผลการตรวจทั้งหมด</Link>
              <Link href="/report">รายงานรายวัน</Link>
              <Link href="/video">🎬 วิดีโอ (แถม)</Link>
            </>
          )}
          {user?.role === "admin" && <Link href="/telemetry">สถานะระบบ</Link>}
        </div>
        <div className="nav-links">
          {user ? (
            <>
              <span style={{ color: "var(--muted)", fontSize: 13 }}>
                {user.username} ({user.role}
                {user.unit ? ` · ${user.unit}` : ""})
              </span>
              <button className="btn-secondary" onClick={handleLogout}>
                ออกจากระบบ
              </button>
            </>
          ) : (
            <Link href="/login">เข้าสู่ระบบ</Link>
          )}
        </div>
      </nav>

      <main className="container">{checked ? children : <p>กำลังโหลด...</p>}</main>

      <footer className="footer-stamp" data-testid="build-stamp">
        <span>
          CoolerCheck (ข้อ 10) · tag={stamp?.tag || "hw-15a-000000"} · mode={stamp?.aiMode || "mock"} ·
          commit={stamp?.commit || "dev"}
          {stamp?.instanceId ? ` · instance=${stamp.instanceId}` : ""}
        </span>
        <span>UTC: {stamp?.utc || ""}</span>
      </footer>
    </>
  );
}
