import { Router } from "express";
import { asyncHandler, HttpError } from "../lib/errors.js";
import { credentialsMatch, endSession, getSession, startSession } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: "Too many sign-in attempts. Please try again in a few minutes." });

router.post("/login", loginLimiter, asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password || !credentialsMatch(username, password)) {
    throw new HttpError(401, "Incorrect username or password.");
  }
  startSession(req, res, String(username).trim());
  res.json({ user: String(username).trim() });
}));

router.post("/logout", (req, res) => {
  endSession(res);
  res.json({ ok: true });
});

router.get("/me", (req, res) => {
  const session = getSession(req);
  if (!session) return res.status(401).json({ error: "Not signed in." });
  res.json({ user: session.sub });
});

export default router;
