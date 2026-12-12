import fs from "node:fs";
import { pool } from "./pool.js";

// The schema only uses "create ... if not exists", so it is safe to run on every start.
export async function migrate() {
  const sql = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  await pool.query(sql);
}
