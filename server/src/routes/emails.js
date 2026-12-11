import { Router } from "express";
import { query } from "../db.js";
import { runPoll } from "../services/imap.js";
import { deliver } from "../services/mailer.js";
import { EMAIL_RE, HttpError, isUuid, wrap } from "../utils.js";

const router = Router();
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

const count = (type) => `(select count(*) from events x where x.email_id = e.id and x.type = '${type}')::int`;

router.post("/", wrap(async (req, res) => {
  const b = req.body || {};
  const accountId = Number.parseInt(b.accountId, 10);
  const subject = String(b.subject || "").trim();
  const body = String(b.body || "");
  const recipients = [...new Set(String(b.to || "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];

  if (!Number.isInteger(accountId)) throw new HttpError(400, "Please choose an account to send from.");
  if (recipients.length === 0) throw new HttpError(400, "Please enter at least one recipient.");
  if (recipients.length > 20) throw new HttpError(400, "You can send to at most 20 recipients at a time.");
  const invalid = recipients.filter((r) => !EMAIL_RE.test(r));
  if (invalid.length) throw new HttpError(400, `Invalid email address: ${invalid.join(", ")}`);
  if (!subject || subject.length > 200) throw new HttpError(400, "Please enter a subject (up to 200 characters).");
  if (!body.trim() || body.length > 200000) throw new HttpError(400, "Please enter a message body.");

  const { rows: accounts } = await query("select * from email_accounts where id=$1", [accountId]);
  if (!accounts[0]) throw new HttpError(404, "That account no longer exists.");

  const results = [];
  for (const to of recipients) {
    const { rows } = await query(
      "insert into emails(account_id, to_addr, subject, body, is_html) values($1,$2,$3,$4,$5) returning *",
      [accounts[0].id, to, subject, body, b.isHtml === true]
    );
    results.push({ to, ...(await deliver(accounts[0], rows[0])) });
  }
  res.json({ results });
}));

router.get("/", wrap(async (req, res) => {
  const [list, totals] = await Promise.all([
    query(
      `select e.id, e.to_addr, e.subject, e.status, e.error, e.sent_at, e.created_at, a.email as from_email,
              ${count("open")} as open_count, ${count("click")} as click_count,
              exists(select 1 from events x where x.email_id = e.id and x.type = 'reply') as replied
       from emails e join email_accounts a on a.id = e.account_id
       order by e.created_at desc limit 200`
    ),
    query(
      `select
         count(*) filter (where status in ('sent','bounced'))::int as sent,
         count(*) filter (where status = 'failed')::int as failed,
         count(*) filter (where status = 'bounced')::int as bounced,
         count(*) filter (where exists(select 1 from events x where x.email_id = emails.id and x.type = 'open'))::int as opened,
         count(*) filter (where exists(select 1 from events x where x.email_id = emails.id and x.type = 'click'))::int as clicked,
         count(*) filter (where exists(select 1 from events x where x.email_id = emails.id and x.type = 'reply'))::int as replied
       from emails`
    ),
  ]);
  const t = totals.rows[0];
  res.json({
    emails: list.rows,
    stats: { ...t, openRate: pct(t.opened, t.sent), clickRate: pct(t.clicked, t.sent), replyRate: pct(t.replied, t.sent) },
  });
}));

router.post("/check-replies", wrap(async (req, res) => {
  await runPoll();
  res.json({ ok: true });
}));

router.get("/:id", wrap(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(404, "Email not found.");
  const { rows } = await query(
    `select e.id, e.to_addr, e.subject, e.status, e.error, e.message_id, e.sent_at, e.created_at, a.email as from_email
     from emails e join email_accounts a on a.id = e.account_id where e.id = $1`,
    [req.params.id]
  );
  if (!rows[0]) throw new HttpError(404, "Email not found.");
  const events = await query(
    `select x.id, x.type, x.ip, x.user_agent, x.data, x.created_at, l.original_url
     from events x left join links l on l.id = x.link_id
     where x.email_id = $1 order by x.created_at asc, x.id asc`,
    [req.params.id]
  );
  res.json({ email: rows[0], events: events.rows });
}));

export default router;
