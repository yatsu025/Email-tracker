import crypto from "node:crypto";
import { config } from "../config.js";

const COOKIE = "et_session";
const TTL_SECONDS = 12 * 60 * 60;

const digest = (value) => crypto.createHash("sha256").update(String(value)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const hmac = (body) => crypto.createHmac("sha256", config.sessionKey).update(body).digest("base64url");

export const credentialsMatch = (username, password) =>
  safeEqual(String(username).trim().toLowerCase(), config.appUsername.toLowerCase()) && safeEqual(password, config.appPassword);

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${hmac(body)}`;
}

function verify(token) {
  const [body, signature] = String(token || "").split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(hmac(body));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

function readCookie(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index > -1 && part.slice(0, index).trim() === COOKIE) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

export function startSession(req, res, username) {
  const token = sign({ sub: username, exp: Math.floor(Date.now() / 1000) + TTL_SECONDS });
  const secure = req.secure ? "; Secure" : "";
  res.append("Set-Cookie", `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL_SECONDS}${secure}`);
}

export function endSession(res) {
  res.append("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function getSession(req) {
  return verify(readCookie(req));
}

export function requireAuth(req, res, next) {
  const session = getSession(req);
  if (!session) return res.status(401).json({ error: "Please sign in to continue." });
  req.user = session.sub;
  next();
}
