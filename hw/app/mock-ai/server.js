const http = require("http");
const PORT = Number(process.env.PORT || 8101);
const DELAY_MS = Number(process.env.MOCK_DELAY_MS || 200);
const UPSTREAM_NAME = process.env.UPSTREAM_NAME || `mock-ai:${PORT}`;
const fail2Counts = new Map();
const crypto = require("crypto");
const fs = require("fs");
// Real dataset boxes for the test photos (hw/test/e2e/fixtures), keyed by sha256 of the uploaded bytes.
let FIXTURE_BOXES = {};
try { FIXTURE_BOXES = JSON.parse(fs.readFileSync(__dirname + "/fixture_boxes.json", "utf8")); } catch { /* none: synthetic boxes only */ }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseFilename(filename) {
  const base = String(filename || "").split(/[\\/]/).pop().replace(/\.[^.]*$/, "");
  const m = base.match(/p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)/i);
  if (m) return { P: Number(m[1]), NH: Number(m[2]), NM: Number(m[3]), NV: Number(m[4]) };
  return { P: 3, NH: 0, NM: 0, NV: 0 };
}

// PNG padded after IEND (G2 size tests) still maps to its photo: hash only up to the end of IEND.
function lookupFixture(b64) {
  if (!b64) return null;
  const buf = Buffer.from(b64, "base64");
  const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
  if (FIXTURE_BOXES[sha(buf)]) return FIXTURE_BOXES[sha(buf)];
  const iend = buf.indexOf("IEND");
  return iend > 0 ? FIXTURE_BOXES[sha(buf.subarray(0, iend + 8))] || null : null;
}

// Counts still come from the file name; positions come from the photo's labelled people.
// A violation with too few labelled boxes is drawn on the matching body part of a labelled person.
function buildRealBoxes(ans, ref) {
  const part = { no_hardhat: [0.15, 0, 0.85, 0.22], no_mask: [0.3, 0.08, 0.7, 0.24], no_vest: [0.1, 0.25, 0.9, 0.6] };
  const people = ref.person.slice(0, ans.P);
  // varied but repeatable scores (0.55–0.94) so tags look like a detector's; all stay above conf_threshold 0.25
  const confOf = ([x1, y1]) => Math.round((0.55 + ((x1 * 7 + y1 * 13) % 40) / 100) * 10000) / 10000;
  const boxes = people.map((xyxy) => ({ cls: "person", conf: confOf(xyxy), xyxy }));
  const synth = buildBoxes({ P: ans.P - people.length, NH: 0, NM: 0, NV: 0 });
  boxes.push(...synth);
  for (const [cls, count] of [["no_hardhat", ans.NH], ["no_mask", ans.NM], ["no_vest", ans.NV]]) {
    const own = ref[cls].slice(0, count);
    for (let i = 0; own.length < count; i++) {
      if (!people.length) { own.push(...buildBoxes({ P: 0, NH: cls === "no_hardhat" ? count - own.length : 0, NM: cls === "no_mask" ? count - own.length : 0, NV: cls === "no_vest" ? count - own.length : 0 }).map((b) => b.xyxy)); break; }
      const [x1, y1, x2, y2] = people[i % people.length]; const [a, b, c, d] = part[cls];
      const w = x2 - x1, h = y2 - y1;
      own.push([Math.round(x1 + a * w), Math.round(y1 + b * h), Math.round(x1 + c * w), Math.round(y1 + d * h)]);
    }
    boxes.push(...own.map((xyxy) => ({ cls, conf: confOf(xyxy), xyxy })));
  }
  return boxes;
}

function buildBoxes(ans) {
  const boxes = [];
  const map = { person: ans.P, no_hardhat: ans.NH, no_mask: ans.NM, no_vest: ans.NV };
  let idx = 0;
  for (const [cls, count] of Object.entries(map)) {
    for (let i = 0; i < count; i++) {
      const x1 = (idx * 29) % 520, y1 = (idx * 37) % 520;
      boxes.push({ cls, conf: 0.9123, xyxy: [x1, y1, x1 + 60, y1 + 80] });
      idx++;
    }
  }
  return boxes;
}

http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ status: "ok", upstream: UPSTREAM_NAME }));
  }
  if (req.method === "POST" && req.url === "/v1/detect") {
    let body = "";
    for await (const c of req) body += c;
    const payload = JSON.parse(body || "{}");
    const filename = String(payload.filename || "");
    const itemKey = String(payload.item_id || filename);
    if (DELAY_MS > 0) await sleep(DELAY_MS);
    if (/poison/i.test(filename)) {
      res.writeHead(500, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "mock poison failure" }));
    }
    if (/fail2/i.test(filename)) {
      const attempt = Number(payload.attempt || 0) || ((fail2Counts.get(itemKey) || 0) + 1);
      fail2Counts.set(itemKey, attempt);
      if (attempt <= 2) {
        res.writeHead(500, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: `mock fail2 (attempt ${attempt})` }));
      }
    }
    const answer = parseFilename(filename);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ raw: { boxes: (ref => ref ? buildRealBoxes(answer, ref) : buildBoxes(answer))(lookupFixture(payload.image_b64)), conf_threshold: 0.25, imgsz: 640 }, answer, upstream: UPSTREAM_NAME }));
  }
  res.writeHead(404); res.end();
}).listen(PORT, "0.0.0.0", () => console.log(`[mock-ai SiteGate] ${UPSTREAM_NAME} :${PORT}`));
