import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { config } from "../config.js";
import { decrypt } from "../crypto.js";
import { query } from "../db.js";

export const imapFromAccount = (a) => ({ host: a.imap_host, port: a.imap_port, user: a.imap_user, pass: decrypt(a.imap_pass_enc) });

function makeClient(cfg) {
  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 993,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
  client.on("error", () => {}); // errors are reported through the rejected promises
  return client;
}

async function closeClient(client) {
  try {
    await client.logout();
  } catch {
    client.close();
  }
}

export async function verifyImap(cfg) {
  const client = makeClient(cfg);
  try {
    await client.connect();
  } finally {
    await closeClient(client);
  }
}

const BOUNCE_SENDER = /mailer-daemon|postmaster/i;
const BOUNCE_SUBJECT = /undeliverable|delivery status notification|returned mail|delivery failure/i;

export async function handleMessage(account, msg) {
  const from = (msg.from?.value?.[0]?.address || "").toLowerCase();
  const isBounce = BOUNCE_SENDER.test(from) || BOUNCE_SUBJECT.test(msg.subject || "");

  const ids = new Set();
  const collect = (text) => {
    for (const id of String(text || "").match(/<[^<>\s]+>/g) || []) ids.add(id);
  };
  collect(msg.inReplyTo);
  collect(Array.isArray(msg.references) ? msg.references.join(" ") : msg.references);
  if (isBounce) collect(msg.text); // bounce messages quote the original Message-ID in their body

  let emailId = null;
  if (ids.size) {
    const found = await query(
      "select id from emails where account_id=$1 and message_id = any($2) order by sent_at desc limit 1",
      [account.id, [...ids]]
    );
    emailId = found.rows[0]?.id || null;
  }

  // Fallback for servers that rewrite the Message-ID: same sender, same subject.
  if (!emailId && !isBounce && from) {
    const subject = (msg.subject || "").replace(/^((re|fwd?|aw):\s*)+/i, "").trim().toLowerCase();
    const found = await query(
      "select id from emails where account_id=$1 and status='sent' and lower(to_addr)=$2 and lower(subject)=$3 order by sent_at desc limit 1",
      [account.id, from, subject]
    );
    emailId = found.rows[0]?.id || null;
  }
  if (!emailId) return;

  if (isBounce) {
    await query("update emails set status='bounced' where id=$1", [emailId]);
    await query("insert into events(email_id, type, data) values($1, 'bounce', $2)", [emailId, (msg.text || "").slice(0, 2000)]);
  } else {
    await query("insert into events(email_id, type, data) values($1, 'reply', $2)", [emailId, (msg.text || "").slice(0, 5000)]);
  }
}

export async function checkAccount(account) {
  const client = makeClient(imapFromAccount(account));
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const uids = await client.search({ since }, { uid: true });
      if (!uids || uids.length === 0) return;

      const metas = [];
      for await (const m of client.fetch(uids, { envelope: true }, { uid: true })) {
        metas.push({ uid: m.uid, key: m.envelope?.messageId || `uid:${m.uid}` });
      }
      const seenRows = await query("select message_id from processed_messages where account_id=$1 and message_id = any($2)", [
        account.id,
        metas.map((m) => m.key),
      ]);
      const seen = new Set(seenRows.rows.map((r) => r.message_id));

      for (const meta of metas.filter((m) => !seen.has(m.key)).slice(0, 200)) {
        const message = await client.fetchOne(meta.uid, { source: true }, { uid: true });
        await handleMessage(account, await simpleParser(message.source));
        await query("insert into processed_messages(account_id, message_id) values($1, $2) on conflict do nothing", [account.id, meta.key]);
      }
    } finally {
      lock.release();
    }
  } finally {
    await closeClient(client);
  }
}

let running = false;

export async function runPoll() {
  if (running) return;
  running = true;
  try {
    const { rows } = await query("select * from email_accounts");
    for (const account of rows) {
      try {
        await checkAccount(account);
      } catch (err) {
        console.error(`[imap] ${account.email} failed:`, err.message);
      }
    }
  } finally {
    running = false;
  }
}

export function startPoller() {
  setTimeout(runPoll, 5000);
  setInterval(runPoll, config.pollMinutes * 60 * 1000);
}
