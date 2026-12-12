import nodemailer from "nodemailer";
import { config } from "../config.js";
import { decrypt } from "../lib/crypto.js";
import { log } from "../lib/logger.js";
import { query } from "../db/pool.js";
import { buildMessage } from "./messageBuilder.js";

export function friendlyError(err, label) {
  const code = err?.code || "";
  const message = String(err?.message || "Unknown error");
  if (err?.authenticationFailed || code === "EAUTH" || /invalid credentials|authentication failed|AUTHENTICATIONFAILED/i.test(message)) {
    return `${label} login failed. Check the username and password (Gmail needs an App Password).`;
  }
  const unreachable = ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "ENOTFOUND", "ECONNREFUSED", "EDNS", "ETIMEOUT", "ECONNRESET"];
  if (unreachable.includes(code) || /timeout|ENOTFOUND|ECONNREFUSED/i.test(message)) {
    return `${label} server cannot be reached. Check the host and port (some hosting providers block SMTP).`;
  }
  return `${label} error: ${message.slice(0, 200)}`;
}

export const smtpFromAccount = (account) => ({
  host: account.smtp_host,
  port: account.smtp_port,
  user: account.smtp_user,
  pass: decrypt(account.smtp_pass_enc),
});

function createTransport(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    requireTLS: cfg.port === 587,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

export async function verifySmtp(cfg) {
  const transport = createTransport(cfg);
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}

// Sends one stored email and records the result (status + Message-ID) in the database.
export async function deliver(account, email) {
  const message = buildMessage({ body: email.body, isHtml: email.is_html, emailId: email.id, publicUrl: config.publicUrl });
  const transport = createTransport(smtpFromAccount(account));
  try {
    for (const link of message.links) {
      await query("insert into links(id, email_id, original_url) values($1, $2, $3)", [link.id, email.id, link.url]);
    }
    const info = await transport.sendMail({
      from: { name: account.from_name, address: account.email },
      to: email.to_addr,
      subject: email.subject,
      text: message.text,
      html: message.html,
    });
    await query("update emails set status='sent', message_id=$2, sent_at=now(), error=null where id=$1", [email.id, info.messageId]);
    log.info("Email sent", { to: email.to_addr, links: message.links.length });
    return { status: "sent", links: message.links.length };
  } catch (err) {
    const error = friendlyError(err, "SMTP");
    await query("update emails set status='failed', error=$2 where id=$1", [email.id, error]);
    log.warn("Email failed", { to: email.to_addr, error });
    return { status: "failed", error };
  } finally {
    transport.close();
  }
}
