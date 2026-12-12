import crypto from "node:crypto";
import { config } from "../config.js";

const key = Buffer.from(config.encryptionKey, "hex");

// AES-256-GCM. Stored as "iv:authTag:ciphertext" (each part base64).
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64")).join(":");
}

export function decrypt(payload) {
  const [iv, tag, data] = String(payload).split(":").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
