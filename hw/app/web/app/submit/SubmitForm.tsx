'use client';

import Link from 'next/link';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';

interface BatchResult {
  batch_id: string;
  count: number;
  urgent: boolean;
}

export function SubmitForm({ unit, username }: { unit: string; username: string }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<BatchResult | null>(null);
  const [busy, setBusy] = useState(false);

  function onFilesChange(event: ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files ?? []));
    setError('');
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess(null);
    setBusy(true);

    try {
      const form = new FormData();
      for (const file of files) {
        form.append('files', file);
      }
      form.append('urgent', urgent ? 'true' : 'false');

      const response = await fetch('/api/batches', {
        method: 'POST',
        body: form,
      });

      const retryAfter = response.headers.get('retry-after');
      const data = (await response.json().catch(() => ({}))) as {
        batch_id?: string;
        items?: Array<{ id: string; item: string }>;
        message?: string;
        retry_after?: number;
      };

      if (!response.ok) {
        const baseMsg = data.message || `ส่งชุดภาพไม่สำเร็จ (HTTP ${response.status})`;
        const suffix = retryAfter && !baseMsg.includes('Retry-After') ? ` (Retry-After: ${retryAfter}s)` : '';
        setError(`${baseMsg}${suffix}`);
        return;
      }

      const acceptedCount = data.items?.length ?? files.length;
      setSuccess({
        batch_id: data.batch_id ?? '-',
        count: acceptedCount,
        urgent,
      });
      setFiles([]);
      setUrgent(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อส่งชุดภาพได้');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">ส่งภาพเข้าตรวจอุปกรณ์ความปลอดภัย</h1>
          <p className="page-subtitle">
            ผู้ส่งงาน: <span className="mono">{username}</span> · หน่วยงาน <span className="badge badge-unit">{unit}</span>
          </p>
        </div>
        <Link href="/results" className="btn btn-secondary">ดูผลการตรวจ</Link>
      </div>

      <div className="card">
        <form onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label" htmlFor="submit-files">
              เลือกไฟล์ภาพ (JPG หรือ PNG · ชุดปกติ 1–30 ภาพ · ชุดด่วน 1–5 ภาพ · ไม่เกิน 5 MB/ภาพ)
            </label>
            <input
              ref={fileInputRef}
              id="submit-files"
              data-testid="submit-files"
              className="input"
              type="file"
              multiple
              accept="image/jpeg,image/png"
              onChange={onFilesChange}
            />
          </div>

          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              id="submit-urgent"
              data-testid="submit-urgent"
              type="checkbox"
              checked={urgent}
              onChange={(e) => setUrgent(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <label htmlFor="submit-urgent" style={{ fontWeight: 600, cursor: 'pointer' }}>
              งานด่วน (ทีมคนงานรอเข้าประตูหน้าไซต์ · สูงสุด 5 ภาพต่อชุด)
            </label>
          </div>

          {files.length > 0 && (
            <div className="field" style={{ background: 'var(--surface-muted)', border: '1px solid var(--border-light)', borderRadius: 8, padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: 6 }}>
                เลือกแล้ว {files.length} ไฟล์
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: 'var(--text-muted)', maxHeight: 160, overflowY: 'auto' }}>
                {files.map((file, idx) => (
                  <li key={`${file.name}-${idx}`} className="mono">
                    {file.name} ({file.size.toLocaleString()} bytes)
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="submit"
            data-testid="submit-send"
            className="btn btn-primary"
            disabled={busy}
          >
            {busy ? 'กำลังอัปโหลด...' : 'ส่งชุดภาพเข้าคิวตรวจ'}
          </button>

          {error && (
            <div data-testid="submit-error" className="error-box" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="success-box" role="status">
              รับชุดภาพ #{success.batch_id} จำนวน <strong>{success.count}</strong> ภาพเข้าคิวแล้ว
              {success.urgent ? ' (งานด่วน)' : ' (งานปกติ)'} ·{' '}
              <Link href="/results" style={{ fontWeight: 700 }}>เปิดหน้าผลการตรวจ</Link>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
