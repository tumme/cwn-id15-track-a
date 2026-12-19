export interface DetectionBox {
  cls: string;
  conf: number;
  xyxy: [number, number, number, number];
}

export interface RawDetection {
  boxes?: DetectionBox[];
  conf_threshold?: number;
  imgsz?: number;
}

export interface ItemSummary {
  id: string;
  item: string;
  unit: string;
  urgent: boolean;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  upstream: string | null;
  request_id: string | null;
  P: number | null;
  NH: number | null;
  NM: number | null;
  NV: number | null;
  last_error: string | null;
  received_at: string;
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'OK': return 'OK · ปกติ';
    case 'WARN': return 'WARN · เตือน';
    case 'ALERT': return 'ALERT · จัดการทันที';
    case 'INVALID': return 'INVALID · ใช้ไม่ได้';
    case 'ERROR': return 'ERROR · ล้มเหลว';
    case 'PROCESSING': return 'PROCESSING · กำลังตรวจ';
    case 'QUEUED': return 'QUEUED · รอคิว';
    default: return status;
  }
}

export function boxStyleForClass(clsName: string): { stroke: string; fill: string; textBg: string } {
  switch (clsName) {
    case 'Person':
      return { stroke: '#16a34a', fill: 'rgba(22, 163, 74, 0.10)', textBg: '#15803d' };
    case 'NO-Hardhat':
      return { stroke: '#dc2626', fill: 'rgba(220, 38, 38, 0.14)', textBg: '#b91c1c' };
    case 'NO-Mask':
      return { stroke: '#d97706', fill: 'rgba(217, 119, 6, 0.14)', textBg: '#b45309' };
    case 'NO-Safety Vest':
      return { stroke: '#ea580c', fill: 'rgba(234, 88, 12, 0.14)', textBg: '#c2410c' };
    default:
      return { stroke: '#0284c7', fill: 'rgba(2, 132, 199, 0.10)', textBg: '#0369a1' };
  }
}
