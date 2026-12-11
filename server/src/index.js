import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { basicAuth } from "./auth.js";
import { config } from "./config.js";
import { initDb } from "./db.js";
import accountsRouter from "./routes/accounts.js";
import emailsRouter from "./routes/emails.js";
import trackRouter from "./routes/track.js";
import { startPoller } from "./services/imap.js";
import { HttpError } from "./utils.js";

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");

// Tracking endpoints must stay public so recipients' email apps can reach them.
app.use(trackRouter);

// Everything else (dashboard + API) needs the dashboard login.
app.use(basicAuth);
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (req, res) => res.json({ ok: true, publicUrl: config.publicUrl }));
app.use("/api/accounts", accountsRouter);
app.use("/api/emails", emailsRouter);
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid request body." });
  console.error("[server] unexpected error:", err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

try {
  await initDb();
} catch (err) {
  console.error("Could not connect to the database. Check DATABASE_URL and DATABASE_SSL.\n", err.message);
  process.exit(1);
}

app.listen(config.port, () => {
  console.log(`Email Tracker running on http://localhost:${config.port}`);
  console.log(`Public tracking address: ${config.publicUrl}`);
  startPoller();
});
