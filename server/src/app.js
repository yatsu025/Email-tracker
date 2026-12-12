import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { config } from "./config.js";
import { apiNotFound, errorHandler } from "./middleware/errorHandler.js";
import { requireAuth } from "./middleware/auth.js";
import accountsRoutes from "./routes/accounts.routes.js";
import authRoutes from "./routes/auth.routes.js";
import emailsRoutes from "./routes/emails.routes.js";
import systemRoutes from "./routes/system.routes.js";
import trackingRoutes from "./routes/tracking.routes.js";

function securityHeaders(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "no-referrer",
  });
  next();
}

export function createApp() {
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");
  app.use(securityHeaders);

  // Public: recipients' email apps must be able to reach these.
  app.use(trackingRoutes);

  app.use(express.json({ limit: "1mb" }));
  app.get("/api/health", (req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes);

  // Everything below needs a signed-in session.
  app.use("/api", requireAuth);
  app.use("/api", systemRoutes);
  app.use("/api/accounts", accountsRoutes);
  app.use("/api/emails", emailsRoutes);
  app.use("/api", apiNotFound);

  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
