import pg from "pg";
import { config } from "../config.js";
import { log } from "../lib/logger.js";

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 5,
  connectionTimeoutMillis: 15000,
});

pool.on("error", (err) => log.error("Idle database client error", { message: err.message }));

export const query = (text, params) => pool.query(text, params);
