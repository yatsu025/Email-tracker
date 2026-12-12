import "./setup.js";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { simpleParser } from "mailparser";
import { SMTPServer } from "smtp-server";

// These tests use a REAL Postgres database and a local fake SMTP server.
// Run them with:  TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/dbname npm test
// The tables of that database are emptied by the test, so never point it at real data.
const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe("end-to-end flow", { skip: !enabled && "TEST_DATABASE_URL is not set" }, () => {
  const BASE = "http://127.0.0.1:4010";
  const inbox = [];
  let smtp;
  let httpServer;
  let cookie = "";
  let db;
  let processMessage;

  const call = (path, { method = "GET", body, auth = true, redirect } = {}) =>
    fetch(BASE + path, {
      method,
      redirect: redirect ?? "follow",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(auth && cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  const json = async (path, options) => (await call(path, options)).json();
  const events = (type) => db.query("select count(*)::int as n from events where type = $1", [type]).then((r) => r.rows[0].n);

  before(async () => {
    const { createApp } = await import("../src/app.js");
    const { migrate } = await import("../src/db/migrate.js");
    const { encrypt } = await import("../src/lib/crypto.js");
    ({ processMessage } = await import("../src/services/imap.js"));
    db = await import("../src/db/pool.js");

    await migrate();
    await db.query("truncate email_accounts restart identity cascade");
    await db.query(
      `insert into email_accounts(from_name, email, smtp_host, smtp_port, smtp_user, smtp_pass_enc, imap_host, imap_port, imap_user, imap_pass_enc)
       values('Yash Test','me@test.com','127.0.0.1',2526,'me',$1,'127.0.0.1',1993,'me',$1)`,
      [encrypt("secret")]
    );

    smtp = new SMTPServer({
      authOptional: true,
      disabledCommands: ["STARTTLS"],
      onAuth: (auth, session, cb) => cb(null, { user: 1 }),
      onData(stream, session, cb) {
        const chunks = [];
        stream.on("data", (c) => chunks.push(c));
        stream.on("end", () => {
          inbox.push(Buffer.concat(chunks));
          cb();
        });
      },
    });
    await new Promise((resolve) => smtp.listen(2526, "127.0.0.1", resolve));
    httpServer = await new Promise((resolve) => {
      const s = createApp().listen(4010, "127.0.0.1", () => resolve(s));
    });
  });

  after(async () => {
    await new Promise((resolve) => httpServer?.close(resolve));
    await new Promise((resolve) => (smtp ? smtp.close(resolve) : resolve()));
    await db?.pool.end();
  });

  it("keeps the dashboard private but the tracking ping public", async () => {
    assert.equal((await call("/api/emails", { auth: false })).status, 401);
    assert.equal((await call("/api/accounts", { auth: false })).status, 401);
    assert.equal((await json("/t/ping", { auth: false })).service, "email-tracker");
    assert.equal((await call("/api/health", { auth: false })).status, 200);
  });

  it("rejects wrong credentials and accepts the right ones", async () => {
    const bad = await call("/api/auth/login", { method: "POST", body: { username: "tester", password: "wrong" }, auth: false });
    assert.equal(bad.status, 401);
    const ok = await call("/api/auth/login", { method: "POST", body: { username: "TESTER", password: "test-pass:word" }, auth: false });
    assert.equal(ok.status, 200);
    cookie = ok.headers.get("set-cookie").split(";")[0];
    assert.equal((await call("/api/auth/me")).status, 200);
  });

  it("never returns saved passwords", async () => {
    const text = JSON.stringify(await json("/api/accounts"));
    assert.ok(text.includes("me@test.com"));
    assert.ok(!/pass/i.test(text));
  });

  it("previews the message without creating tracking side effects", async () => {
    const p = await json("/api/emails/preview", { method: "POST", body: { body: "Look: https://yash025.vercel.app", isHtml: false } });
    assert.equal(p.links.length, 1);
    assert.equal(p.links[0].url, "https://yash025.vercel.app");
    assert.match(p.links[0].trackingUrl, /^http:\/\/localhost:4010\/t\/click\/[0-9a-f-]{36}$/);
    assert.ok(!p.html.includes("/t/open/"));
    assert.ok(p.html.includes('href="#"'));
    assert.equal(await events("click"), 0);
  });

  it("rejects invalid send requests", async () => {
    const send = (extra) => call("/api/emails", { method: "POST", body: { accountId: 1, to: "a@b.co", subject: "S", body: "B", ...extra } });
    assert.equal((await send({ to: "nope" })).status, 400);
    assert.equal((await send({ subject: "" })).status, 400);
    assert.equal((await send({ accountId: 999 })).status, 404);
  });

  let sent;
  it("sends tracked emails through SMTP", async () => {
    const res = await json("/api/emails", {
      method: "POST",
      body: { accountId: 1, to: "friend@test.com, second@test.com", subject: "Hello", body: "Check my portfolio https://yash025.vercel.app thanks", isHtml: false },
    });
    assert.deepEqual(res.results.map((r) => r.status), ["sent", "sent"]);
    assert.equal(inbox.length, 2);

    const mail = await simpleParser(inbox[0]);
    assert.equal(mail.to.text, "friend@test.com");
    assert.equal(mail.from.value[0].name, "Yash Test");
    assert.match(mail.html, /href="http:\/\/localhost:4010\/t\/click\/([0-9a-f-]{36})"/);
    assert.ok(!mail.html.includes('href="https://yash025.vercel.app"'));
    assert.ok(mail.text.includes("https://yash025.vercel.app"));
    sent = {
      clickId: mail.html.match(/\/t\/click\/([0-9a-f-]{36})/)[1],
      openId: mail.html.match(/\/t\/open\/([0-9a-f-]{36})\.gif/)[1],
    };
    assert.equal(res.results[0].emailId, sent.openId);
  });

  it("records an open when the pixel is loaded and ignores HEAD requests", async () => {
    await fetch(`${BASE}/t/open/${sent.openId}.gif`, { method: "HEAD" });
    assert.equal(await events("open"), 0);
    const res = await fetch(`${BASE}/t/open/${sent.openId}.gif`, { headers: { "User-Agent": "TestMailClient/1.0" } });
    assert.equal(res.headers.get("content-type"), "image/gif");
    assert.equal(res.headers.get("cache-control").includes("no-store"), true);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 3).toString(), "GIF");
    assert.equal(await events("open"), 1);
    assert.equal((await fetch(`${BASE}/t/open/not-a-uuid.gif`)).status, 200);
    assert.equal(await events("open"), 1);
  });

  it("records a click and redirects only to the stored URL", async () => {
    const res = await call(`/t/click/${sent.clickId}?url=https://evil.example`, { redirect: "manual", auth: false });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://yash025.vercel.app");
    assert.equal(await events("click"), 1);
    assert.equal((await call("/t/click/00000000-0000-4000-8000-000000000000", { auth: false })).status, 404);
    assert.equal((await call("/t/click/garbage", { auth: false })).status, 404);
  });

  it("detects replies, bounces and ignores out-of-office messages", async () => {
    const { rows } = await db.query("select id, to_addr, message_id from emails order by to_addr");
    const [friend, second] = rows;
    const account = (await db.query("select * from email_accounts")).rows[0];
    const parse = (raw) => simpleParser(raw.replace(/\n/g, "\r\n"));

    const reply = await parse(`From: Friend <friend@test.com>\nSubject: Re: Hello\nIn-Reply-To: ${friend.message_id}\nMessage-ID: <r1@x>\n\nSounds great!`);
    const bounce = await parse(`From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>\nSubject: Delivery Status Notification (Failure)\nMessage-ID: <b1@x>\n\nFailed.\nOriginal: ${second.message_id}`);
    const auto = await parse(`From: Friend <friend@test.com>\nSubject: Automatic reply: Hello\nAuto-Submitted: auto-replied\nMessage-ID: <a1@x>\n\nAway.`);
    const stranger = await parse(`From: Stranger <s@x.com>\nSubject: Hi\nMessage-ID: <s1@x>\n\nHello`);

    assert.equal(await processMessage(account, reply), "reply");
    assert.equal(await processMessage(account, bounce), "bounce");
    assert.equal(await processMessage(account, auto), "ignored");
    assert.equal(await processMessage(account, stranger), "unrelated");
  });

  it("shows correct numbers on the dashboard and a full timeline", async () => {
    const { stats, emails } = await json("/api/emails");
    assert.equal(stats.sent, 2);
    assert.equal(stats.opened, 1);
    assert.equal(stats.clicked, 1);
    assert.equal(stats.replied, 1);
    assert.equal(stats.bounced, 1);
    assert.equal(stats.openRate, 50);

    const friend = emails.find((e) => e.to_addr === "friend@test.com");
    assert.equal(friend.open_count, 1);
    assert.equal(friend.click_count, 1);
    assert.equal(friend.replied, true);
    assert.equal(emails.find((e) => e.to_addr === "second@test.com").status, "bounced");

    const detail = await json(`/api/emails/${friend.id}`);
    assert.deepEqual(detail.events.map((e) => e.type), ["open", "click", "reply"]);
    assert.equal(detail.events[1].original_url, "https://yash025.vercel.app");
    assert.equal((await call("/api/emails/not-a-uuid")).status, 404);
  });

  it("reports unreachable SMTP as a failed email with a clear reason", async () => {
    await db.query("update email_accounts set smtp_port = 1");
    const res = await json("/api/emails", { method: "POST", body: { accountId: 1, to: "x@test.com", subject: "S", body: "B" } });
    assert.equal(res.results[0].status, "failed");
    assert.match(res.results[0].error, /cannot be reached/);
    assert.equal((await json("/api/emails")).stats.failed, 1);
  });

  it("signs out", async () => {
    await call("/api/auth/logout", { method: "POST" });
    const afterLogout = await fetch(`${BASE}/api/emails`, { headers: { Cookie: "et_session=" } });
    assert.equal(afterLogout.status, 401);
  });
});
