import crypto from "node:crypto";
import "dotenv/config";

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigError";
  }
}

const PLACEHOLDER = /^(PASTE_|CHANGE_ME)/i;
const problems = [];

// Reads one setting. Problems are collected so the person sees ALL of them at once.
function read(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) {
    problems.push(`${name} is missing. Add it to server/.env (see server/.env.example).`);
    return "";
  }
  if (PLACEHOLDER.test(value)) {
    problems.push(`${name} still has its placeholder value. Replace it in server/.env.`);
    return "";
  }
  return value;
}

function readPublicUrl() {
  const raw = read("PUBLIC_URL");
  if (!raw) return "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    problems.push(`PUBLIC_URL must be one full address such as https://example.trycloudflare.com (got "${raw}").`);
    return "";
  }
  if (!["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search || url.hash) {
    problems.push("PUBLIC_URL must be only the address, with no path and no extra text (for example https://example.trycloudflare.com).");
    return "";
  }
  return url.origin;
}

function readEncryptionKey() {
  const value = read("ENCRYPTION_KEY");
  if (value && !/^[0-9a-f]{64}$/i.test(value)) {
    problems.push("ENCRYPTION_KEY must be exactly 64 hex characters. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
    return "";
  }
  return value;
}

const databaseUrl = read("DATABASE_URL");
const appUsername = read("APP_USERNAME");
const appPassword = read("APP_PASSWORD");
const publicUrl = readPublicUrl();
const encryptionKey = readEncryptionKey();

if (problems.length) {
  throw new ConfigError(problems.length === 1 ? problems[0] : `Please fix these settings in server/.env:\n  - ${problems.join("\n  - ")}`);
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl,
  databaseSsl: (process.env.DATABASE_SSL ?? "true").trim().toLowerCase() !== "false",
  publicUrl,
  appUsername,
  appPassword,
  encryptionKey,
  sessionKey: crypto.createHash("sha256").update(`session:${encryptionKey}`).digest(),
  pollMinutes: Math.max(1, Number(process.env.POLL_MINUTES) || 3),
  trustProxy: Number.isNaN(Number(process.env.TRUST_PROXY ?? 1)) ? 1 : Number(process.env.TRUST_PROXY ?? 1),
};
