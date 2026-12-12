import { config } from "../config.js";
import { query } from "../db/pool.js";
import { buildMessage, PREVIEW_EMAIL_ID, toPreviewHtml } from "./messageBuilder.js";
import { deliver } from "./mailer.js";

// What the person will see, plus the list of links that will be tracked. Nothing is sent or stored.
export function previewMessage({ body, isHtml }) {
  const built = buildMessage({ body, isHtml, emailId: PREVIEW_EMAIL_ID, publicUrl: config.publicUrl });
  return {
    html: toPreviewHtml(built.html, config.publicUrl),
    text: built.text,
    links: built.links.map(({ url, trackingUrl }) => ({ url, trackingUrl })),
    skipped: built.skipped,
  };
}

export async function sendEmails({ account, recipients, subject, body, isHtml }) {
  const results = [];
  for (const to of recipients) {
    const { rows } = await query(
      "insert into emails(account_id, to_addr, subject, body, is_html) values($1,$2,$3,$4,$5) returning *",
      [account.id, to, subject, body, isHtml]
    );
    results.push({ to, emailId: rows[0].id, ...(await deliver(account, rows[0])) });
  }
  return results;
}
