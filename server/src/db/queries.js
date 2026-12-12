import { query } from "./pool.js";

const percent = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const countOf = (type) => `(select count(*) from events x where x.email_id = e.id and x.type = '${type}')::int`;

export async function listEmails(limit = 200) {
  const { rows } = await query(
    `select e.id, e.to_addr, e.subject, e.status, e.error, e.sent_at, e.created_at, a.email as from_email,
            ${countOf("open")} as open_count, ${countOf("click")} as click_count,
            exists(select 1 from events x where x.email_id = e.id and x.type = 'reply') as replied
     from emails e join email_accounts a on a.id = e.account_id
     order by e.created_at desc limit $1`,
    [limit]
  );
  return rows;
}

export async function getStats() {
  const has = (type) => `count(*) filter (where exists(select 1 from events x where x.email_id = emails.id and x.type = '${type}'))::int`;
  const { rows } = await query(
    `select count(*) filter (where status in ('sent','bounced'))::int as sent,
            count(*) filter (where status = 'failed')::int as failed,
            count(*) filter (where status = 'bounced')::int as bounced,
            ${has("open")} as opened, ${has("click")} as clicked, ${has("reply")} as replied
     from emails`
  );
  const t = rows[0];
  return { ...t, openRate: percent(t.opened, t.sent), clickRate: percent(t.clicked, t.sent), replyRate: percent(t.replied, t.sent) };
}

export async function getEmailDetail(id) {
  const { rows } = await query(
    `select e.id, e.to_addr, e.subject, e.status, e.error, e.message_id, e.sent_at, e.created_at, a.email as from_email
     from emails e join email_accounts a on a.id = e.account_id where e.id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  const events = await query(
    `select x.id, x.type, x.ip, x.user_agent, x.data, x.created_at, l.original_url
     from events x left join links l on l.id = x.link_id
     where x.email_id = $1 order by x.created_at asc, x.id asc`,
    [id]
  );
  const links = await query("select id, original_url from links where email_id = $1", [id]);
  return { email: rows[0], events: events.rows, links: links.rows };
}
