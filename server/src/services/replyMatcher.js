const BOUNCE_SENDER = /mailer-daemon|postmaster/i;
const BOUNCE_SUBJECT = /undeliverable|delivery status notification|returned mail|delivery failure|mail delivery failed/i;
const AUTO_REPLY_SUBJECT = /^(automatic reply|auto[- ]?reply|out of office)/i;

// Pure function: reads a parsed message and says what it is (reply, bounce, auto-reply) and which sent email it points to.
export function classifyMessage(msg) {
  const from = (msg.from?.value?.[0]?.address || "").toLowerCase();
  const subject = msg.subject || "";
  const isBounce = BOUNCE_SENDER.test(from) || BOUNCE_SUBJECT.test(subject);

  const autoSubmitted = String(msg.headers?.get?.("auto-submitted") || "").toLowerCase();
  const isAutoReply =
    !isBounce && ((autoSubmitted !== "" && autoSubmitted !== "no") || Boolean(msg.headers?.has?.("x-autoreply")) || AUTO_REPLY_SUBJECT.test(subject));

  const ids = new Set();
  const collect = (text) => {
    for (const id of String(text || "").match(/<[^<>\s]+>/g) || []) ids.add(id);
  };
  collect(msg.inReplyTo);
  collect(Array.isArray(msg.references) ? msg.references.join(" ") : msg.references);
  if (isBounce) collect(msg.text); // bounce notices quote the original Message-ID in their body

  return {
    from,
    isBounce,
    isAutoReply,
    messageIds: [...ids],
    subjectKey: subject.replace(/^((re|fwd?|aw):\s*)+/i, "").trim().toLowerCase(),
    text: msg.text || "",
  };
}
