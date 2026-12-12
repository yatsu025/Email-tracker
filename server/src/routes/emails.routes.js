import { Router } from "express";
import { getEmailDetail, getStats, listEmails } from "../db/queries.js";
import { query } from "../db/pool.js";
import { asyncHandler, HttpError } from "../lib/errors.js";
import { isUuid, parseMessageInput, parseSendInput } from "../lib/validate.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { previewMessage, sendEmails } from "../services/emailService.js";
import { runPoll } from "../services/imap.js";

const router = Router();
const sendLimiter = rateLimit({ windowMs: 60_000, max: 20, message: "You are sending too fast. Please wait a minute." });

router.post("/preview", asyncHandler(async (req, res) => {
  const { text, isHtml } = parseMessageInput(req.body);
  res.json(previewMessage({ body: text, isHtml }));
}));

router.post("/", sendLimiter, asyncHandler(async (req, res) => {
  const input = parseSendInput(req.body);
  const { rows } = await query("select * from email_accounts where id=$1", [input.accountId]);
  if (!rows[0]) throw new HttpError(404, "That account no longer exists.");
  res.json({ results: await sendEmails({ account: rows[0], ...input }) });
}));

router.get("/", asyncHandler(async (req, res) => {
  const [emails, stats] = await Promise.all([listEmails(), getStats()]);
  res.json({ emails, stats });
}));

router.post("/check-replies", asyncHandler(async (req, res) => {
  await runPoll();
  res.json({ ok: true });
}));

router.get("/:id", asyncHandler(async (req, res) => {
  const detail = isUuid(req.params.id) ? await getEmailDetail(req.params.id) : null;
  if (!detail) throw new HttpError(404, "Email not found.");
  res.json(detail);
}));

export default router;
