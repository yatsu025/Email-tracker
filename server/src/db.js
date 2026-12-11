import fs from "node:fs";
import pg from "pg";
import { config } from "./config.js";

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

pool.on("error", (err) => console.error("[db] idle client error:", err.message));

export const query = (text, params) => pool.query(text, params);

export async function initDb() {
  const sql = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  await pool.query(sql);
}
