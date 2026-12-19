// node hw/test/mock-boxes.test.mjs — mock AI: box counts always equal the file-name counts; known photos get real dataset boxes.
import assert from "assert";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const HW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const F = path.join(HW, "test/e2e/fixtures");
const PORT = 18999;
const srv = spawn("node", [path.join(HW, "app/mock-ai/server.js")], { env: { ...process.env, PORT: String(PORT), MOCK_DELAY_MS: "0" } });
await new Promise((r) => setTimeout(r, 500));
const post = async (filename, buf) => (await (await fetch(`http://127.0.0.1:${PORT}/v1/detect`, {
  method: "POST", body: JSON.stringify({ filename, image_b64: buf && buf.toString("base64") }) })).json()).raw.boxes;
const counts = (bx) => ["person", "no_hardhat", "no_mask", "no_vest"].map((c) => bx.filter((b) => b.cls === c).length).join();
const SYNTH0 = [0, 0, 60, 80];
try {
  for (const [name, fix] of [["p3_nh1_nm0_nv0.png", "site4.png"], ["p4_nh0_nm0_nv3.png", "site8.png"], ["p17_nh0_nm0_nv0.png", "site11.png"],
    ["p0_nh0_nm0_nv0.jpg", "site1.jpg"], ["p3_nh1_nm1_nv0.jpg", "site5.jpg"], ["p25_nh2_nm1_nv1.png", "site10.png"], ["p3_nh2_nm0_nv0.png", null]]) {
    const bx = await post(name, fix && fs.readFileSync(path.join(F, fix)));
    assert.strictEqual(counts(bx), name.match(/p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)/).slice(1).join(), name);
    if (fix && bx.length) assert.notDeepStrictEqual(bx[0].xyxy, SYNTH0, `${name}: expected real box`);
    if (!fix) assert.deepStrictEqual(bx[0].xyxy, SYNTH0, `${name}: unknown image keeps synthetic boxes`);
  }
  const png = fs.readFileSync(path.join(F, "site1.png"));
  assert.deepStrictEqual(await post("p3_nh0_nm0_nv0_5mib.png", Buffer.concat([png, Buffer.alloc(1000)])), await post("p3_nh0_nm0_nv0.png", png));
  console.log("mock-boxes: ok");
} finally { srv.kill(); }
