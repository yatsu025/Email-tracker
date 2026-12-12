export const formatDate = (value) =>
  value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "-";

export function timeAgo(value) {
  if (!value) return "-";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const units = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

// Turns a raw User-Agent into something a human can read.
export function describeClient(userAgent) {
  const ua = userAgent || "";
  if (/GoogleImageProxy/i.test(ua)) return "Gmail (image proxy)";
  if (/YahooMailProxy/i.test(ua)) return "Yahoo Mail (image proxy)";
  if (/Outlook|Microsoft/i.test(ua)) return "Outlook";
  if (/iPhone|iPad/i.test(ua)) return "iPhone / iPad";
  if (/Android/i.test(ua)) return "Android device";
  if (/Edg\//i.test(ua)) return "Edge browser";
  if (/Chrome\//i.test(ua)) return "Chrome browser";
  if (/Firefox\//i.test(ua)) return "Firefox browser";
  if (/Safari\//i.test(ua)) return "Safari browser";
  return ua ? ua.slice(0, 40) : "Unknown client";
}
