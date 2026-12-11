import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { getSession } from "../../../../lib/auth.js";
import { evaluateRoadCount, imageInfo } from "../../../../lib/rules.js";

const execFileAsync = promisify(execFile);
const AI_BASE_URL = (process.env.AI_BASE_URL || "http://nginx:8080").replace(/\/$/, "");
const AI_API_KEY = process.env.AI_API_KEY || "mock-dev-key";
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB bonus limit

export async function POST(req) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  if (!["staff", "reviewer"].includes(user.role)) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานหน้าวิเคราะห์วิดีโอ" }, { status: 403 });
  }

  const form = await req.formData();
  const file = form.get("video");
  const fps = Math.min(2, Math.max(0.2, Number(form.get("fps") || 1)));

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "กรุณาเลือกไฟล์วิดีโอ (.mp4, .mov, .webm, .mkv)" }, { status: 400 });
  }
  if (!/\.(mp4|mov|webm|mkv)$/i.test(file.name)) {
    return NextResponse.json({ error: "รองรับเฉพาะไฟล์วิดีโอ .mp4, .mov, .webm, .mkv" }, { status: 400 });
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return NextResponse.json({ error: "ไฟล์วิดีโอใหญ่เกิน 50 MB" }, { status: 400 });
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "rc-video-"));
  const inPath = path.join(tmpDir, "input" + path.extname(file.name).toLowerCase());
  const framesDir = path.join(tmpDir, "frames");

  try {
    await fs.mkdir(framesDir, { recursive: true });
    const buf = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(inPath, buf);

    // Extract up to 30 frames at chosen fps
    await execFileAsync("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inPath,
      "-vf",
      `fps=${fps}`,
      "-frames:v",
      "30",
      path.join(framesDir, "frame_%04d.jpg"),
    ]);

    const files = (await fs.readdir(framesDir)).filter((f) => f.endsWith(".jpg")).sort();
    if (files.length === 0) {
      return NextResponse.json({ error: "ไม่สามารถแตกเฟรมจากวิดีโอได้" }, { status: 400 });
    }

    const baseName = file.name.replace(/\.[^.]*$/, "");
    const frames = [];
    const rankOrder = { OK: 0, WARN: 1, ALERT: 2, INVALID: 3 };
    let worstStatus = "OK";
    let sumCar = 0,
      sumBus = 0,
      sumTruck = 0,
      maxTotal = 0;

    for (let idx = 0; idx < files.length; idx++) {
      const fpath = path.join(framesDir, files[idx]);
      const fbuf = await fs.readFile(fpath);
      const info = imageInfo(fbuf) || { width: 640, height: 640 };
      const shortSide = Math.min(info.width, info.height);
      const pseudoName = `${baseName}_f${idx + 1}.jpg`;

      const resp = await fetch(`${AI_BASE_URL}/v1/detect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${AI_API_KEY}`,
        },
        body: JSON.stringify({
          item_id: `vid-${crypto.randomBytes(4).toString("hex")}`,
          filename: pseudoName,
          attempt: 1,
          image_b64: fbuf.toString("base64"),
        }),
      });

      const upstream = resp.headers.get("x-upstream") || "";
      const requestId = resp.headers.get("x-request-id") || "";
      if (!resp.ok) {
        frames.push({
          frame: idx + 1,
          sec: Number((idx / fps).toFixed(1)),
          car: 0,
          bus: 0,
          truck: 0,
          total: 0,
          status: "ERROR",
          upstream,
          request_id: requestId,
        });
        continue;
      }

      const data = await resp.json();
      const ans = data.answer || { car: 0, bus: 0, truck: 0 };
      const total = (ans.car || 0) + (ans.bus || 0) + (ans.truck || 0);
      const status = evaluateRoadCount(ans, shortSide);

      sumCar += ans.car || 0;
      sumBus += ans.bus || 0;
      sumTruck += ans.truck || 0;
      if (total > maxTotal) maxTotal = total;
      if ((rankOrder[status] ?? 0) > (rankOrder[worstStatus] ?? 0)) {
        worstStatus = status;
      }

      frames.push({
        frame: idx + 1,
        sec: Number((idx / fps).toFixed(1)),
        car: ans.car || 0,
        bus: ans.bus || 0,
        truck: ans.truck || 0,
        total,
        status,
        upstream,
        request_id: requestId,
      });
    }

    const n = frames.length;
    return NextResponse.json({
      filename: file.name,
      fps,
      frame_count: n,
      summary: {
        total_car_detections: sumCar,
        total_bus_detections: sumBus,
        total_truck_detections: sumTruck,
        total_all_detections: sumCar + sumBus + sumTruck,
        avg_vehicles_per_frame: Number(((sumCar + sumBus + sumTruck) / n).toFixed(1)),
        peak_vehicles_in_frame: maxTotal,
        worst_status: worstStatus,
      },
      frames,
    });
  } catch (err) {
    return NextResponse.json({ error: `ประมวลผลวิดีโอล้มเหลว: ${err.message || err}` }, { status: 500 });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
