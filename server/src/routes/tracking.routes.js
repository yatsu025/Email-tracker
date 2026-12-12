import { Router } from "express";
import { query } from "../db/pool.js";
import { log } from "../lib/logger.js";
import { isUuid } from "../lib/validate.js";
import { rateLimit } from "../middleware/rateLimit.js";

const router = Router();
const limiter = rateLimit({ windowMs: 60_000, max: 600 });
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const userAgent = (req) => String(req.get("user-agent") || "").slice(0, 300);

// Lets the dashboard confirm that PUBLIC_URL really reaches this server.
router.get("/t/ping", (req, res) => {
  res.set("Cache-Control", "no-store").json({ service: "email-tracker", ok: true });
});

// Open tracking: records an "open" and answers with a transparent 1x1 GIF.
router.get("/t/open/:id.gif", limiter, async (req, res) => {
  const id = req.params.id;
  if (req.method === "GET" && isUuid(id)) {
    try {
      const result = await query(
        `insert into events(email_id, type, ip, user_agent)
         select $1, 'open', $2, $3 where exists(select 1 from emails where id = $1)`,
        [id, req.ip, userAgent(req)]
      );
      if (result.rowCount) log.info("Open recorded", { emailId: id });
    } catch (err) {
      log.error("Could not record open", { message: err.message });
    }
  }
  res.set({
    "Content-Type": "image/gif",
    "Content-Length": PIXEL.length,
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  });
  res.end(PIXEL);
});

// Click tracking: the destination comes ONLY from our database, never from the request.
router.get("/t/click/:id", limiter, async (req, res) => {
  if (!isUuid(req.params.id)) return res.status(404).send("Not found");
  let link;
  try {
    const { rows } = await query("select id, email_id, original_url from links where id = $1", [req.params.id]);
    link = rows[0];
  } catch (err) {
    log.error("Click lookup failed", { message: err.message });
    return res.status(500).send("Something went wrong.");
  }
  if (!link) return res.status(404).send("Not found");

  if (req.method === "GET") {
    try {
      await query("insert into events(email_id, type, link_id, ip, user_agent) values($1, 'click', $2, $3, $4)", [
        link.email_id,
        link.id,
        req.ip,
        userAgent(req),
      ]);
      log.info("Click recorded", { emailId: link.email_id });
    } catch (err) {
      log.error("Could not record click", { message: err.message });
    }
  }
  res.set("Cache-Control", "no-store").redirect(302, link.original_url);
});

router.use("/t", (req, res) => res.status(404).send("Not found"));

export default router;
