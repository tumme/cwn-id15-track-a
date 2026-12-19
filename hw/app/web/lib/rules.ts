export type Status = 'QUEUED' | 'PROCESSING' | 'OK' | 'WARN' | 'ALERT' | 'INVALID' | 'ERROR';
export type FinalStatus = Extract<Status, 'OK' | 'WARN' | 'ALERT' | 'INVALID'>;

export const MAX_BATCH = 30;
export const MAX_URGENT_BATCH = 5;
export const MAX_FILE_BYTES = 5_242_880;
export const URGENT_STREAK_LIMIT = 4;
export const MAX_ATTEMPTS = 3;
export const QUEUE_CAP = 200;
export const AI_TIMEOUT_MS = 60_000;

export interface Counts {
  P: number;
  NH: number;
  NM: number;
  NV: number;
}

const bugMode = () => process.env.BUG_MODE === '1';

export function evaluateStatus({ P, NH, NM, NV }: Counts): FinalStatus {
  if (P === 0 || P >= (bugMode() ? 17 : 16)) return 'INVALID';

  const nvWarn = NV >= 1 && (bugMode() ? NV * 100 < 50 * P : NV * 100 <= 50 * P);
  const nvAlert = NV >= 1 && !nvWarn;
  if (NH >= 1 || NM >= 2 || nvAlert) return 'ALERT';
  if (NM === 1 || nvWarn) return 'WARN';
  return 'OK';
}

export function validAnswer(value: unknown): value is Counts {
  if (typeof value !== 'object' || value === null) return false;
  const answer = value as Record<string, unknown>;
  return (['P', 'NH', 'NM', 'NV'] as const).every((key) =>
    Number.isInteger(answer[key]) && Number(answer[key]) >= 0 && Number(answer[key]) <= 999,
  );
}

export interface BatchFile {
  name: string;
  size: number;
  type?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
  slice?(start?: number, end?: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export type BatchValidation =
  | { ok: true }
  | { ok: false; code: 'batch_empty' | 'batch_too_large' | 'urgent_too_large' | 'file_type' | 'file_too_large'; message: string };

export async function validateBatch(files: readonly BatchFile[], urgent: boolean): Promise<BatchValidation> {
  if (files.length < 1) return { ok: false, code: 'batch_empty', message: 'กรุณาเลือกภาพอย่างน้อย 1 ภาพ' };
  if (files.length > MAX_BATCH) return { ok: false, code: 'batch_too_large', message: `ส่งได้ไม่เกิน ${MAX_BATCH} ภาพต่อชุด` };
  const maxUrgent = bugMode() ? 4 : MAX_URGENT_BATCH;
  if (urgent && files.length > maxUrgent) return { ok: false, code: 'urgent_too_large', message: `งานด่วนส่งได้ไม่เกิน ${MAX_URGENT_BATCH} ภาพต่อชุด` };

  for (const file of files) {
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return { ok: false, code: 'file_too_large', message: `${file.name}: ขนาดภาพต้องไม่เกิน ${MAX_FILE_BYTES} ไบต์` };
    }
    const ext = file.name.toLowerCase().match(/\.(jpg|jpeg|png)$/)?.[1];
    const prefix = new Uint8Array(await (file.slice ? file.slice(0, 8).arrayBuffer() : file.arrayBuffer()));
    const jpeg = prefix.length >= 3 && prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff;
    const png = prefix.length >= 8 && prefix[0] === 0x89 && prefix[1] === 0x50 && prefix[2] === 0x4e && prefix[3] === 0x47 && prefix[4] === 0x0d && prefix[5] === 0x0a && prefix[6] === 0x1a && prefix[7] === 0x0a;
    if (!((ext === 'jpg' || ext === 'jpeg') && jpeg) && !(ext === 'png' && png)) {
      return { ok: false, code: 'file_type', message: `${file.name}: รองรับเฉพาะไฟล์ JPEG หรือ PNG ที่ถูกต้อง` };
    }
  }
  return { ok: true };
}

export function pickGroup(normalWaiting: boolean, urgentStreak: number): 'normal' | 'urgent' {
  return normalWaiting && urgentStreak >= URGENT_STREAK_LIMIT ? 'normal' : 'urgent';
}

export function shouldRetry(attempt: number): boolean {
  return attempt < MAX_ATTEMPTS;
}

export function admitNormal(pending: number, incoming: number): boolean {
  return pending + incoming <= QUEUE_CAP;
}

export function retryAfterSeconds(pending: number, incoming: number): number {
  return Math.max(60, Math.ceil((pending + incoming - QUEUE_CAP) / 8) * 60);
}

export function reasonOk(reason: string): boolean {
  return [...reason.trim()].length >= 10;
}

export interface OkRate { text: string; red: boolean }

export function okRate(ok: number, warn: number, alert: number): OkRate {
  const denominator = ok + warn + alert;
  if (denominator === 0) return { text: 'NA', red: false };
  const rate10 = Math.floor((2000 * ok + denominator) / (2 * denominator));
  return { text: (rate10 / 10).toFixed(1), red: rate10 < 900 };
}

export function bangkokDate(timestamp: Date | string | number): string {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

export interface ReportRow {
  date: string;
  unit: string;
  total: number;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
  ok_rate: string;
  red: boolean;
}

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function csvReport(rows: readonly ReportRow[]): string {
  const header = 'date,unit,total,ok,warn,alert,invalid,error,ok_rate';
  return [header, ...rows.map((row) =>
    [row.date, row.unit, row.total, row.ok, row.warn, row.alert, row.invalid, row.error, row.ok_rate].map(csvCell).join(','),
  )].join('\r\n') + '\r\n';
}
