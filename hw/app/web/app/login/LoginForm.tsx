'use client';

import { useState, type FormEvent } from 'react';

export function LoginForm({ denied }: { denied: boolean }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; redirect?: string; message?: string };
      if (!response.ok) {
        setError(data.message || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        return;
      }
      window.location.assign(data.redirect || '/');
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 440, margin: '36px auto' }}>
      <div className="card">
        <h1 className="page-title" style={{ marginBottom: 6 }}>เข้าสู่ระบบ SiteGate</h1>
        <p className="page-subtitle" style={{ marginBottom: 18 }}>
          ระบบตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์ก่อสร้าง
        </p>

        {denied && (
          <div className="warn-box" role="status">
            บัญชีปัจจุบันไม่มีสิทธิ์เข้าถึงหน้านั้น กรุณาเข้าสู่ระบบด้วยบัญชีที่ถูกต้อง
          </div>
        )}

        <form onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label" htmlFor="login-username">ชื่อผู้ใช้</label>
            <input
              id="login-username"
              data-testid="login-username"
              className="input"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น staff1, reviewer1, admin1"
              required
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="login-password">รหัสผ่าน</label>
            <input
              id="login-password"
              data-testid="login-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            data-testid="login-submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={busy}
          >
            {busy ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>

          {error && (
            <div data-testid="login-error" className="error-box" role="alert">
              {error}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
