import { Router } from "express";
import { encrypt } from "../crypto.js";
import { query } from "../db.js";
import { verifyImap } from "../services/imap.js";
import { friendlyError, verifySmtp } from "../services/mailer.js";
import { EMAIL_RE, HttpError, wrap } from "../utils.js";

const router = Router();

function parse(body = {}) {
  const text = (key) => String(body[key] ?? "").trim();
  const account = {
    fromName: text("fromName"),
    email: text("email").toLowerCase(),
    smtp: { host: text("smtpHost"), port: Number(body.smtpPort), user: text("smtpUser"), pass: String(body.smtpPass ?? "") },
    imap: { host: text("imapHost"), port: Number(body.imapPort), user: text("imapUser"), pass: String(body.imapPass ?? "") },
  };
  const validPort = (p) => Number.isInteger(p) && p > 0 && p < 65536;
  if (!account.fromName || account.fromName.length > 100) throw new HttpError(400, "Please enter a From name (up to 100 characters).");
  if (!EMAIL_RE.test(account.email)) throw new HttpError(400, "Please enter a valid email address.");
  for (const [label, c] of [["SMTP", account.smtp], ["IMAP", account.imap]]) {
    if (!c.host) throw new HttpError(400, `Please enter the ${label} host.`);
    if (!validPort(c.port)) throw new HttpError(400, `Please enter a valid ${label} port.`);
    if (!c.user) throw new HttpError(400, `Please enter the ${label} username.`);
    if (!c.pass) throw new HttpError(400, `Please enter the ${label} password.`);
  }
  return account;
}

async function problemsWith(account) {
  const problems = [];
  try {
    await verifySmtp(account.smtp);
  } catch (err) {
    problems.push(friendlyError(err, "SMTP"));
  }
  try {
    await verifyImap(account.imap);
  } catch (err) {
    problems.push(friendlyError(err, "IMAP"));
  }
  return problems;
}

router.get("/", wrap(async (req, res) => {
  const { rows } = await query(
    "select id, from_name, email, smtp_host, smtp_port, imap_host, imap_port, created_at from email_accounts order by id"
  );
  res.json({ accounts: rows });
}));

router.post("/test", wrap(async (req, res) => {
  const problems = await problemsWith(parse(req.body));
  if (problems.length) throw new HttpError(400, problems.join(" "));
  res.json({ ok: true, message: "Both SMTP and IMAP connections work." });
}));

router.post("/", wrap(async (req, res) => {
  const a = parse(req.body);
  const problems = await problemsWith(a);
  if (problems.length) throw new HttpError(400, `Account not saved. ${problems.join(" ")}`);
  const { rows } = await query(
    `insert into email_accounts(from_name, email, smtp_host, smtp_port, smtp_user, smtp_pass_enc, imap_host, imap_port, imap_user, imap_pass_enc)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     returning id, from_name, email, smtp_host, smtp_port, imap_host, imap_port, created_at`,
    [a.fromName, a.email, a.smtp.host, a.smtp.port, a.smtp.user, encrypt(a.smtp.pass), a.imap.host, a.imap.port, a.imap.user, encrypt(a.imap.pass)]
  );
  res.status(201).json({ account: rows[0] });
}));

router.delete("/:id", wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) throw new HttpError(400, "Invalid account id.");
  const result = await query("delete from email_accounts where id=$1", [id]);
  if (result.rowCount === 0) throw new HttpError(404, "Account not found.");
  res.json({ ok: true });
}));

export default router;
