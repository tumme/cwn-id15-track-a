'use client';

import { useState } from 'react';

export function LogoutButton() {
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.assign('/login');
    }
  }

  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout} disabled={busy}>
      {busy ? 'กำลังออก...' : 'ออกจากระบบ'}
    </button>
  );
}
