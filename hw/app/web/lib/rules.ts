export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_SIZE = 30;
export const MAX_NORMAL_PENDING = 200;
export const OK_RATE_RED_THRESHOLD = 90.0; // G10 for RoadCount (< 70.0 -> red)

export function isBugMode() {
  return process.env.BUG_MODE === "1";
}

export function imageInfo(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { type: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: "jpeg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
    return { type: "jpeg", width: 0, height: 0 };
  }
  return null;
}

export function validateBatchMeta(count, urgent, bugMode = isBugMode()) {
  if (count < 1 || count > MAX_BATCH_SIZE) {
    return `ขนาดชุดต้องอยู่ระหว่าง 1–${MAX_BATCH_SIZE} รายการ (G1)`;
  }
  // G3: urgent max 5 (BUG-03 when BUG_MODE=1: allows 6)
  const urgentLimit = bugMode ? 6 : 5;
  if (urgent && count > urgentLimit) {
    return `ชุดด่วนส่งได้ไม่เกิน 5 รายการ (G3)`;
  }
  return null;
}

export function evaluateRoadCount(answer, _shortSide, bugMode = isBugMode()) {
  const P = Number(answer?.P ?? answer?.person ?? answer?.["Person"] ?? 0);
  const NH = Number(answer?.NH ?? answer?.no_hardhat ?? answer?.["NO-Hardhat"] ?? 0);
  const NM = Number(answer?.NM ?? answer?.no_mask ?? answer?.["NO-Mask"] ?? 0);
  const NV = Number(answer?.NV ?? answer?.no_vest ?? answer?.["NO-Safety Vest"] ?? 0);

  // R4: P == 0 || P >= 16 -> INVALID (BUG-02: P >= 17)
  const pMax = bugMode ? 17 : 16;
  if (P === 0 || P >= pMax) return "INVALID";

  let rank = 0; // OK=0, WARN=1, ALERT=2
  // R1: NH >= 1 -> ALERT
  if (NH >= 1) rank = Math.max(rank, 2);
  // R2: NM == 1 -> WARN, NM >= 2 -> ALERT
  if (NM >= 2) rank = Math.max(rank, 2);
  else if (NM === 1) rank = Math.max(rank, 1);
  // R3: NV >= 1 -> WARN; NV * 100 > 50 * P -> ALERT (BUG-01: >= 50 * P)
  if (NV >= 1) {
    rank = Math.max(rank, 1);
    if (bugMode ? NV * 100 >= 50 * P : NV * 100 > 50 * P) rank = Math.max(rank, 2);
  }
  return ["OK", "WARN", "ALERT"][rank];
}

export function unicodeLength(str) {
  return Array.from(String(str || "").trim()).length;
}

export function computeOkRate(ok, warn, alert) {
  const denom = ok + warn + alert;
  if (denom === 0) return "NA";
  // Half-up rounding to 1 decimal place
  const scaled = Math.floor((ok * 1000) / denom + 0.5);
  return (scaled / 10).toFixed(1);
}

export function isReportRed(okRateStr) {
  if (okRateStr === "NA") return false;
  // Compare as integer tenths to avoid float drift (70.0 -> 700)
  const tenths = Math.round(Number(okRateStr) * 10);
  return tenths < Math.round(OK_RATE_RED_THRESHOLD * 10);
}

export function bangkokToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// Which R1–R4 rules this answer triggers, for the results page. Mirrors evaluateRoadCount (without BUG_MODE).
export function explainStatus(answer) {
  const P = Number(answer?.P ?? answer?.person ?? answer?.["Person"] ?? 0);
  const NH = Number(answer?.NH ?? answer?.no_hardhat ?? answer?.["NO-Hardhat"] ?? 0);
  const NM = Number(answer?.NM ?? answer?.no_mask ?? answer?.["NO-Mask"] ?? 0);
  const NV = Number(answer?.NV ?? answer?.no_vest ?? answer?.["NO-Safety Vest"] ?? 0);
  if (P === 0 || P >= 16) return [{ rule: "R4", level: "INVALID", text: P === 0 ? "ไม่พบคน (P = 0)" : `คน ${P} ≥ 16` }];
  const out = [];
  if (NH >= 1) out.push({ rule: "R1", level: "ALERT", text: `ไม่สวมหมวก ${NH} คน` });
  if (NM >= 2) out.push({ rule: "R2", level: "ALERT", text: `ไม่สวมหน้ากาก ${NM} คน ≥ 2` });
  else if (NM === 1) out.push({ rule: "R2", level: "WARN", text: "ไม่สวมหน้ากาก 1 คน" });
  if (NV >= 1) {
    const over = NV * 100 > 50 * P;
    out.push({ rule: "R3", level: over ? "ALERT" : "WARN", text: `ไม่สวมเสื้อ ${NV}/${P} ${over ? "เกิน" : "ไม่เกิน"} 50%` });
  }
  return out;
}
