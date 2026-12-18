// explainStatus (shown on /results) must agree with evaluateRules (what the dispatcher stores).
// Run: node --test hw/test/rules-explain.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// rules.js is ESM inside a non-module package, so load its source as a module directly.
const src = fs.readFileSync(new URL("../app/web/lib/rules.js", import.meta.url), "utf8");
const rules = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

const PID = 7;

const grid = (axes) =>
  Object.entries(axes).reduce((acc, [k, vals]) => acc.flatMap((o) => vals.map((v) => ({ ...o, [k]: v }))), [{}]);

const CASES = {
  7: () => grid({ P: [0, 1, 2, 15, 16], NH: [0, 1], NM: [0, 1, 2], NV: [0, 1, 2, 3] }),
};

function statusOf(reasons) {
  if (reasons.some((r) => r.level === "INVALID")) return "INVALID";
  if (reasons.some((r) => r.level === "ALERT")) return "ALERT";
  return reasons.length ? "WARN" : "OK";
}

test(`problem ${PID}: explainStatus agrees with evaluateRules`, () => {
  const cases = CASES[PID]();
  assert.ok(cases.length > 20);
  for (const c of cases) {
    const side = c.side ?? 640;
    const expected = rules.evaluateRules(c, side, false);
    const reasons = rules.explainStatus(c, side);
    assert.equal(statusOf(reasons), expected, JSON.stringify({ c, reasons }));
    for (const r of reasons) assert.match(r.rule, /^R[1-4]$/);
  }
});
