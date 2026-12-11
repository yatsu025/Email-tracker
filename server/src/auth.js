import crypto from "node:crypto";
import { config } from "./config.js";

const same = (a, b) =>
  crypto.timingSafeEqual(
    crypto.createHash("sha256").update(String(a)).digest(),
    crypto.createHash("sha256").update(String(b)).digest()
  );

export function basicAuth(req, res, next) {
  const [scheme, encoded] = (req.headers.authorization || "").split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const index = decoded.indexOf(":");
    const user = decoded.slice(0, index);
    const pass = decoded.slice(index + 1);
    if (index > -1 && same(user, config.appUsername) && same(pass, config.appPassword)) return next();
  }
  res.set("WWW-Authenticate", 'Basic realm="Email Tracker"');
  res.status(401).send("Authentication required.");
}
