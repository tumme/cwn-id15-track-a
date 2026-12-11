import crypto from "crypto";
import { cookies } from "next/headers";

const SECRET = process.env.SESSION_SECRET || "roadcount-cwn-id15-secret";
export const COOKIE_NAME = "rc_session";

function sign(payloadB64) {
  return crypto.createHmac("sha256", SECRET).update(payloadB64).digest("hex");
}

export function encodeSession(user) {
  const payload = Buffer.from(
    JSON.stringify({ username: user.username, role: user.role, unit: user.unit })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token) {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (sign(payload) !== sig) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export async function getSession() {
  const cookieStore = await cookies();
  const tok = cookieStore.get(COOKIE_NAME)?.value;
  return decodeSession(tok);
}
