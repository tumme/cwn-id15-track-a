import { NextResponse } from "next/server";
import crypto from "crypto";
import { getSession } from "../../../../lib/auth.js";
import { evaluateRoadCount } from "../../../../lib/rules.js";

const AI_BASE_URL = (process.env.AI_BASE_URL || "http://nginx:8080").replace(/\/$/, "");
const AI_API_KEY = process.env.AI_API_KEY || "mock-dev-key";

export async function POST(req) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (!["staff", "reviewer"].includes(user.role)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานหน้าวิเคราะห์วิดีโอ" }, { status: 403 });
  }

  const t0 = Date.now();
  const body = await req.json().catch(() => ({}));
  const imageB64 = body.image_b64;
  const width = Number(body.width) || 640;
  const height = Number(body.height) || 360;
  if (!imageB64) {
    return NextResponse.json({ error: "missing image_b64" }, { status: 400 });
  }

  try {
    const resp = await fetch(`${AI_BASE_URL}/v1/detect`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        item_id: `rt-${crypto.randomBytes(3).toString("hex")}`,
        filename: body.filename || "live_frame.jpg",
        attempt: 1,
        image_b64: imageB64,
      }),
    });

    const upstream = resp.headers.get("x-upstream") || "";
    if (!resp.ok) {
      return NextResponse.json({ error: `AI error (${resp.status})` }, { status: 502 });
    }

    const data = await resp.json();
    const ans = data.answer || { car: 0, bus: 0, truck: 0 };
    const car = Number(ans.car || 0);
    const bus = Number(ans.bus || 0);
    const truck = Number(ans.truck || 0);
    const total = car + bus + truck;
    const shortSide = Math.min(width, height);
    const status = evaluateRoadCount({ car, bus, truck }, shortSide);
    const confThr = data.raw?.conf_threshold ?? 0.35;
    const boxes = (data.raw?.boxes || []).filter((b) => (b.conf ?? 1) >= confThr);

    return NextResponse.json({
      car,
      bus,
      truck,
      total,
      status,
      boxes,
      conf_threshold: confThr,
      width,
      height,
      upstream,
      latency_ms: Date.now() - t0,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err.message || err) }, { status: 500 });
  }
}
