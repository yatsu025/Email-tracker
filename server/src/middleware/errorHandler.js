import { HttpError } from "../lib/errors.js";
import { log } from "../lib/logger.js";

export const apiNotFound = (req, res) => res.status(404).json({ error: "Not found." });

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid request body." });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "The request is too large." });
  log.error("Unexpected server error", { path: req.path, message: err.message, stack: err.stack });
  res.status(500).json({ error: "Something went wrong on the server." });
}
