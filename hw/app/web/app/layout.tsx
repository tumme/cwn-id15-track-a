import Link from 'next/link';
import type { ReactNode } from 'react';
import { LogoutButton } from '../components/LogoutButton';
import { getBuildStamp, getServerSession } from '../lib/server-ui';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'SiteGate · ตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์',
  description: 'ระบบตรวจจับ PPE หน้าประตูไซต์ก่อสร้าง (Track A · Problem 07)',
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await getServerSession().catch(() => null);
  const stamp = getBuildStamp();

  return (
    <html lang="th">
      <body>
        <div className="app-shell">
          <header className="topbar">
            <div className="topbar-inner">
              <Link href="/" className="brand">
                <span className="brand-mark">SG</span>
                <span>SiteGate</span>
              </Link>

              {session && (
                <nav className="nav-links" aria-label="เมนูหลัก">
                  {session.role === 'staff' && (
                    <Link href="/submit" className="nav-link">ส่งภาพเข้าตรวจ</Link>
                  )}
                  {(session.role === 'staff' || session.role === 'reviewer') && (
                    <>
                      <Link href="/results" className="nav-link">ผลการตรวจ</Link>
                      <Link href="/compare" className="nav-link">เปรียบเทียบผล</Link>
                    </>
                  )}
                  {session.role === 'reviewer' && (
                    <Link href="/report" className="nav-link">รายงานรายวัน</Link>
                  )}
                  {session.role === 'admin' && (
                    <Link href="/telemetry" className="nav-link">สถานะระบบ</Link>
                  )}
                </nav>
              )}

              <div className="user-pill">
                {session ? (
                  <>
                    <span className="user-badge">
                      {session.username} · {session.role}{session.unit ? ` (${session.unit})` : ''}
                    </span>
                    <LogoutButton />
                  </>
                ) : (
                  <Link href="/login" className="nav-link">เข้าสู่ระบบ</Link>
                )}
              </div>
            </div>
          </header>

          <main className="main-container">{children}</main>

          <footer className="build-stamp-footer">
            <div className="build-stamp-inner">
              <span>SiteGate PPE Inspection</span>
              <span className="mono" data-testid="build-stamp">{stamp}</span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
