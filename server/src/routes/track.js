import { Router } from "express";
import { query } from "../db.js";
import { isUuid } from "../utils.js";

const router = Router();
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

// Open tracking: records an "open" event and returns a transparent 1x1 GIF.
router.get("/t/open/:id.gif", async (req, res) => {
  try {
    if (isUuid(req.params.id)) {
      await query(
        `insert into events(email_id, type, ip, user_agent)
         select $1, 'open', $2, $3 where exists(select 1 from emails where id = $1)`,
        [req.params.id, req.ip, String(req.get("user-agent") || "").slice(0, 300)]
      );
    }
  } catch (err) {
    console.error("[track] open failed:", err.message);
  }
  res.set({
    "Content-Type": "image/gif",
    "Content-Length": PIXEL.length,
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  });
  res.end(PIXEL);
});

// Click tracking: the destination comes ONLY from our database, never from the URL.
router.get("/t/click/:id", async (req, res) => {
  if (!isUuid(req.params.id)) return res.status(404).send("Not found");
  let link;
  try {
    const { rows } = await query("select id, email_id, original_url from links where id = $1", [req.params.id]);
    link = rows[0];
  } catch (err) {
    console.error("[track] click lookup failed:", err.message);
    return res.status(500).send("Something went wrong.");
  }
  if (!link) return res.status(404).send("Not found");
  try {
    await query("insert into events(email_id, type, link_id, ip, user_agent) values($1, 'click', $2, $3, $4)", [
      link.email_id,
      link.id,
      req.ip,
      String(req.get("user-agent") || "").slice(0, 300),
    ]);
  } catch (err) {
    console.error("[track] click save failed:", err.message);
  }
  res.redirect(302, link.original_url);
});

export default router;
