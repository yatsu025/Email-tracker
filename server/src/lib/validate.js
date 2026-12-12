import { HttpError } from "./errors.js";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const LIMITS = { recipients: 20, subject: 200, body: 200_000, name: 100 };

export const isUuid = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value));

const isEmail = (value) => EMAIL_RE.test(value) && value.length <= 254;

export function parseRecipients(input) {
  const all = [...new Set(String(input ?? "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
  return { valid: all.filter(isEmail), invalid: all.filter((e) => !isEmail(e)) };
}

export function parseMessageInput(body) {
  const text = String(body?.body ?? "");
  if (!text.trim()) throw new HttpError(400, "Please write a message.");
  if (text.length > LIMITS.body) throw new HttpError(400, "The message is too long.");
  return { text, isHtml: body?.isHtml === true };
}

export function parseSendInput(body) {
  const accountId = Number.parseInt(body?.accountId, 10);
  if (!Number.isInteger(accountId)) throw new HttpError(400, "Please choose an account to send from.");

  const { valid, invalid } = parseRecipients(body?.to);
  if (invalid.length) throw new HttpError(400, `Invalid email address: ${invalid.join(", ")}`);
  if (valid.length === 0) throw new HttpError(400, "Please enter at least one recipient.");
  if (valid.length > LIMITS.recipients) throw new HttpError(400, `You can send to at most ${LIMITS.recipients} recipients at a time.`);

  const subject = String(body?.subject ?? "").trim();
  if (!subject || subject.length > LIMITS.subject) throw new HttpError(400, `Please enter a subject (up to ${LIMITS.subject} characters).`);

  const { text, isHtml } = parseMessageInput(body);
  return { accountId, recipients: valid, subject, body: text, isHtml };
}

export function parseAccountInput(body = {}) {
  const text = (key) => String(body[key] ?? "").trim();
  const account = {
    fromName: text("fromName"),
    email: text("email").toLowerCase(),
    smtp: { host: text("smtpHost"), port: Number(body.smtpPort), user: text("smtpUser"), pass: String(body.smtpPass ?? "") },
    imap: { host: text("imapHost"), port: Number(body.imapPort), user: text("imapUser"), pass: String(body.imapPass ?? "") },
  };
  const validPort = (p) => Number.isInteger(p) && p > 0 && p < 65536;
  if (!account.fromName || account.fromName.length > LIMITS.name) throw new HttpError(400, `Please enter a From name (up to ${LIMITS.name} characters).`);
  if (!isEmail(account.email)) throw new HttpError(400, "Please enter a valid email address.");
  for (const [label, c] of [["SMTP", account.smtp], ["IMAP", account.imap]]) {
    if (!c.host) throw new HttpError(400, `Please enter the ${label} host.`);
    if (!validPort(c.port)) throw new HttpError(400, `Please enter a valid ${label} port.`);
    if (!c.user) throw new HttpError(400, `Please enter the ${label} username.`);
    if (!c.pass) throw new HttpError(400, `Please enter the ${label} password.`);
  }
  return account;
}
