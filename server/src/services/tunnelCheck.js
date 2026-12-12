const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

/**
 * Checks that the PUBLIC_URL really reaches THIS server when a browser-like client asks for it.
 * This catches the two most common reasons why opens and clicks stay at zero:
 * a localhost address, and a tunnel (such as free ngrok) that shows a warning page instead of our response.
 */
export async function checkTunnel(publicUrl, { timeoutMs = 8000, allowLocal = false } = {}) {
  const host = new URL(publicUrl).hostname;
  if (!allowLocal && (LOCAL_HOSTS.has(host) || host.endsWith(".local"))) {
    return {
      status: "local",
      ok: false,
      message: "PUBLIC_URL points to this computer. Other people's email apps cannot reach it, so opens and clicks will not be recorded. Use a tunnel address (see the README).",
    };
  }
  try {
    const response = await fetch(`${publicUrl}/t/ping`, {
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // not JSON
    }
    if (response.ok && json?.service === "email-tracker") {
      return { status: "ok", ok: true, message: "Tracking address is reachable from the internet." };
    }
    if (/ngrok/i.test(text) && /<html/i.test(text)) {
      return {
        status: "interstitial",
        ok: false,
        message: "Your ngrok address shows a warning page to browsers, which can block the open-tracking image. Use a Cloudflare tunnel (cloudflared) instead.",
      };
    }
    return {
      status: "wrong_target",
      ok: false,
      message: `PUBLIC_URL answered with HTTP ${response.status}, but it is not this server. Check that the tunnel points to port ${new URL(publicUrl).port || "of this server"} and the address in .env is current.`,
    };
  } catch (err) {
    return {
      status: "unreachable",
      ok: false,
      message: `PUBLIC_URL cannot be reached (${err.cause?.code || err.name}). Is the tunnel running, and is the address in server/.env the current one?`,
    };
  }
}
