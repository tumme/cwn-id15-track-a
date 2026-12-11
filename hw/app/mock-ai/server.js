const http = require("http");

const PORT = Number(process.env.PORT || 8101);
const DELAY_MS = Number(process.env.MOCK_DELAY_MS || 200);
const UPSTREAM_NAME = process.env.UPSTREAM_NAME || `mock-ai:${PORT}`;

// Track fail2 attempts across requests by item key
const fail2Counts = new Map();

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseRoadCountFilename(filename) {
  const base = String(filename || "").split(/[\\/]/).pop().replace(/\.[^.]*$/, "");
  const m = base.match(/c(\d+)_b(\d+)_t(\d+)/i);
  if (m) {
    return { car: Number(m[1]), bus: Number(m[2]), truck: Number(m[3]) };
  }
  // Fallback specified in 01_roadcount.md: c5_b0_t0
  return { car: 5, bus: 0, truck: 0 };
}

function buildBoxes(ans) {
  const boxes = [];
  let idx = 0;
  for (const [cls, count] of Object.entries(ans)) {
    for (let i = 0; i < count; i++) {
      const x1 = (idx * 23) % 520;
      const y1 = (idx * 31) % 520;
      boxes.push({
        cls,
        conf: 0.9123,
        xyxy: [x1, y1, x1 + 60, y1 + 40],
      });
      idx++;
    }
  }
  return boxes;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", upstream: UPSTREAM_NAME }));
    return;
  }

  if (req.method === "POST" && req.url === "/v1/reset-mock") {
    fail2Counts.clear();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === "POST" && req.url === "/v1/detect") {
    let body = "";
    for await (const chunk of req) body += chunk;
    let payload = {};
    try {
      payload = JSON.parse(body || "{}");
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "invalid json" }));
      return;
    }

    const filename = String(payload.filename || "");
    const itemKey = String(payload.item_id || filename);

    if (DELAY_MS > 0) await sleep(DELAY_MS);

    if (/poison/i.test(filename)) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "mock poison failure" }));
      return;
    }

    if (/fail2/i.test(filename)) {
      // Note: dispatcher passes attempt (1, 2, 3) so fail2 works even across load-balanced mock-ai-0 & mock-ai-1!
      const attempt = Number(payload.attempt || 0) || ((fail2Counts.get(itemKey) || 0) + 1);
      fail2Counts.set(itemKey, attempt);
      if (attempt <= 2) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: `mock fail2 transient error (attempt ${attempt})` }));
        return;
      }
    }

    const answer = parseRoadCountFilename(filename);
    const raw = {
      boxes: buildBoxes(answer),
      conf_threshold: 0.25,
      imgsz: 640,
    };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ raw, answer, upstream: UPSTREAM_NAME }));
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[mock-ai] ${UPSTREAM_NAME} listening on :${PORT} (delay=${DELAY_MS}ms)`);
});
