import { randomUUID } from "node:crypto";

// Matches <a ... href="..."> or <a ... href='...'>. Groups: 1 = everything before the quote, 2 = double-quoted value, 3 = single-quoted value.
const ANCHOR_HREF = /(<a\b[^>]*?\shref\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi;
const HTTP_URL = /^https?:\/\//i;
export const PREVIEW_EMAIL_ID = "00000000-0000-4000-8000-000000000000";

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const decodeEntities = (text) =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");

export function textToHtml(text) {
  const body = escapeHtml(text)
    .replace(/(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g, (url) => `<a href="${url}">${url}</a>`)
    .replace(/\r?\n/g, "<br>");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1f2937">${body}</div>`;
}

export function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
      .replace(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (m, dq, sq, label) => {
        const href = dq ?? sq;
        const text = label.replace(/<[^>]+>/g, "").trim();
        return text && text !== href ? `${text} (${href})` : href;
      })
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Builds the message that is really sent:
 *  - plain text is converted to HTML (links become clickable)
 *  - every http(s) link is replaced by a tracking link
 *  - an invisible 1x1 image is added for open tracking
 */
export function buildMessage({ body, isHtml, emailId, publicUrl }) {
  const links = [];
  const skipped = [];
  const ownPrefix = `${publicUrl}/t/`;

  let html = isHtml ? body : textToHtml(body);
  html = html.replace(ANCHOR_HREF, (match, before, doubleQuoted, singleQuoted) => {
    const quote = doubleQuoted !== undefined ? '"' : "'";
    const url = decodeEntities((doubleQuoted ?? singleQuoted).trim());

    let valid = HTTP_URL.test(url) && url.length <= 2048;
    if (valid) {
      try {
        new URL(url);
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      skipped.push(url);
      return match;
    }
    if (url.startsWith(ownPrefix)) return match;

    const id = randomUUID();
    const trackingUrl = `${publicUrl}/t/click/${id}`;
    links.push({ id, url, trackingUrl });
    return `${before}${quote}${trackingUrl}${quote}`;
  });

  const pixel = `<img src="${publicUrl}/t/open/${emailId}.gif" width="1" height="1" alt="" style="border:0;width:1px;height:1px">`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${pixel}</body>`) : html + pixel;

  return { html, text: isHtml ? htmlToText(body) : body, links, skipped };
}

// Makes the final HTML safe to show in the dashboard: tracking links go nowhere and the pixel is removed,
// so previewing never records a fake click or open.
export function toPreviewHtml(html, publicUrl) {
  const base = escapeRegex(publicUrl);
  return html
    .replace(new RegExp(`(href\\s*=\\s*["'])${base}/t/click/[0-9a-f-]{36}(["'])`, "gi"), "$1#$2")
    .replace(new RegExp(`<img\\b[^>]*${base}/t/open/[^>]*>`, "gi"), "");
}
