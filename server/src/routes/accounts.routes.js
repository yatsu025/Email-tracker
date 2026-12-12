import { Router } from "express";
import { query } from "../db/pool.js";
import { encrypt } from "../lib/crypto.js";
import { asyncHandler, HttpError } from "../lib/errors.js";
import { parseAccountInput } from "../lib/validate.js";
import { verifyImap } from "../services/imap.js";
import { friendlyError, verifySmtp } from "../services/mailer.js";

const router = Router();
const PUBLIC_COLUMNS = "id, from_name, email, smtp_host, smtp_port, imap_host, imap_port, created_at";

async function findProblems(account) {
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

router.get("/", asyncHandler(async (req, res) => {
  const { rows } = await query(`select ${PUBLIC_COLUMNS} from email_accounts order by id`);
  res.json({ accounts: rows });
}));

router.post("/test", asyncHandler(async (req, res) => {
  const problems = await findProblems(parseAccountInput(req.body));
  if (problems.length) throw new HttpError(400, problems.join(" "));
  res.json({ ok: true, message: "Both the SMTP and IMAP connections work." });
}));

router.post("/", asyncHandler(async (req, res) => {
  const a = parseAccountInput(req.body);
  const problems = await findProblems(a);
  if (problems.length) throw new HttpError(400, `Account not saved. ${problems.join(" ")}`);
  const { rows } = await query(
    `insert into email_accounts(from_name, email, smtp_host, smtp_port, smtp_user, smtp_pass_enc, imap_host, imap_port, imap_user, imap_pass_enc)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning ${PUBLIC_COLUMNS}`,
    [a.fromName, a.email, a.smtp.host, a.smtp.port, a.smtp.user, encrypt(a.smtp.pass), a.imap.host, a.imap.port, a.imap.user, encrypt(a.imap.pass)]
  );
  res.status(201).json({ account: rows[0] });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) throw new HttpError(400, "Invalid account id.");
  const result = await query("delete from email_accounts where id=$1", [id]);
  if (result.rowCount === 0) throw new HttpError(404, "Account not found.");
  res.json({ ok: true });
}));

export default router;
