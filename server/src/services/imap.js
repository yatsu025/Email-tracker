import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { config } from "../config.js";
import { decrypt } from "../lib/crypto.js";
import { log } from "../lib/logger.js";
import { query } from "../db/pool.js";
import { classifyMessage } from "./replyMatcher.js";

export const imapFromAccount = (account) => ({
  host: account.imap_host,
  port: account.imap_port,
  user: account.imap_user,
  pass: decrypt(account.imap_pass_enc),
});

function createClient(cfg) {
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
  client.on("error", () => {}); // failures surface through the rejected promises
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
  const client = createClient(cfg);
  try {
    await client.connect();
  } finally {
    await closeClient(client);
  }
}

async function findEmailId(account, info) {
  if (info.messageIds.length) {
    const found = await query(
      "select id from emails where account_id=$1 and message_id = any($2) order by sent_at desc limit 1",
      [account.id, info.messageIds]
    );
    if (found.rows[0]) return found.rows[0].id;
  }
  // Fallback for servers that rewrite the Message-ID: same sender and same subject.
  if (!info.isBounce && info.from) {
    const found = await query(
      "select id from emails where account_id=$1 and status='sent' and lower(to_addr)=$2 and lower(subject)=$3 order by sent_at desc limit 1",
      [account.id, info.from, info.subjectKey]
    );
    if (found.rows[0]) return found.rows[0].id;
  }
  return null;
}

export async function processMessage(account, parsed) {
  const info = classifyMessage(parsed);
  if (info.isAutoReply) return "ignored";
  const emailId = await findEmailId(account, info);
  if (!emailId) return "unrelated";

  if (info.isBounce) {
    await query("update emails set status='bounced' where id=$1", [emailId]);
    await query("insert into events(email_id, type, data) values($1, 'bounce', $2)", [emailId, info.text.slice(0, 2000)]);
    return "bounce";
  }
  await query("insert into events(email_id, type, data) values($1, 'reply', $2)", [emailId, info.text.slice(0, 5000)]);
  return "reply";
}

export async function checkAccount(account) {
  const client = createClient(imapFromAccount(account));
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
        const outcome = await processMessage(account, await simpleParser(message.source));
        if (outcome === "reply" || outcome === "bounce") log.info("Inbox message matched", { account: account.email, outcome });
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
        log.warn("Inbox check failed", { account: account.email, message: err.message });
      }
    }
  } finally {
    running = false;
  }
}

export function startPoller() {
  const first = setTimeout(runPoll, 5000);
  const timer = setInterval(runPoll, config.pollMinutes * 60 * 1000);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
