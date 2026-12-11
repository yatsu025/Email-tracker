import "dotenv/config";

function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

const encryptionKey = need("ENCRYPTION_KEY");
if (!/^[0-9a-f]{64}$/i.test(encryptionKey)) {
  throw new Error("ENCRYPTION_KEY must be exactly 64 hex characters. See .env.example for how to generate one.");
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: need("DATABASE_URL"),
  databaseSsl: process.env.DATABASE_SSL === "true",
  publicUrl: need("PUBLIC_URL").replace(/\/+$/, ""),
  appUsername: need("APP_USERNAME"),
  appPassword: need("APP_PASSWORD"),
  encryptionKey,
  pollMinutes: Number(process.env.POLL_MINUTES) || 3,
};
