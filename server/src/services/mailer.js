import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { config } from "../config.js";
import { decrypt } from "../crypto.js";
import { query } from "../db.js";

export function friendlyError(err, label) {
  const code = err?.code || "";
  const msg = String(err?.message || "Unknown error");
  if (err?.authenticationFailed || code === "EAUTH" || /invalid credentials|authentication failed|AUTHENTICATIONFAILED/i.test(msg)) {
    return `${label} login failed. Check the username and password (Gmail needs an App Password).`;
  }
  if (
    ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "ENOTFOUND", "ECONNREFUSED", "EDNS", "ETIMEOUT", "ECONNRESET"].includes(code) ||
    /timeout|ENOTFOUND|ECONNREFUSED/i.test(msg)
  ) {
    return `${label} server cannot be reached. Check the host and port.`;
  }
  return `${label} error: ${msg.slice(0, 200)}`;
}

export const smtpFromAccount = (a) => ({ host: a.smtp_host, port: a.smtp_port, user: a.smtp_user, pass: decrypt(a.smtp_pass_enc) });

function transport(cfg) {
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
  const t = transport(cfg);
  try {
    await t.verify();
  } finally {
    t.close();
  }
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function textToHtml(text) {
  const safe = esc(text)
    .replace(/(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g, (u) => `<a href="${u}">${u}</a>`)
    .replace(/\r?\n/g, "<br>");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5">${safe}</div>`;
}

const htmlToText = (html) =>
  html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").trim();

// Rewrites every http(s) link to a tracking link and appends the 1x1 open pixel.
export function buildTrackedHtml(emailId, body, isHtml) {
  const links = [];
  let html = isHtml ? body : textToHtml(body);
  html = html.replace(/(<a\b[^>]*?\shref\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi, (match, before, quote, url) => {
    const id = randomUUID();
    links.push({ id, url: url.replace(/&amp;/g, "&") });
    return `${before}${quote}${config.publicUrl}/t/click/${id}${quote}`;
  });
  const pixel = `<img src="${config.publicUrl}/t/open/${emailId}.gif" width="1" height="1" alt="" style="border:0">`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${pixel}</body>`) : html + pixel;
  return { html, links };
}

export async function deliver(account, email) {
  const { html, links } = buildTrackedHtml(email.id, email.body, email.is_html);
  const t = transport(smtpFromAccount(account));
  try {
    for (const link of links) {
      await query("insert into links(id, email_id, original_url) values($1, $2, $3)", [link.id, email.id, link.url]);
    }
    const info = await t.sendMail({
      from: { name: account.from_name, address: account.email },
      to: email.to_addr,
      subject: email.subject,
      text: email.is_html ? htmlToText(email.body) : email.body,
      html,
    });
    await query("update emails set status='sent', message_id=$2, sent_at=now(), error=null where id=$1", [email.id, info.messageId]);
    return { status: "sent" };
  } catch (err) {
    const error = friendlyError(err, "SMTP");
    await query("update emails set status='failed', error=$2 where id=$1", [email.id, error]);
    return { status: "failed", error };
  } finally {
    t.close();
  }
}
