import "./setup.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUuid, parseAccountInput, parseRecipients, parseSendInput } from "../src/lib/validate.js";

const good = { accountId: 1, to: "a@b.co, C@D.io", subject: "Hi", body: "Hello" };

describe("parseRecipients", () => {
  it("splits, lowercases, de-duplicates and separates invalid addresses", () => {
    const r = parseRecipients("A@b.co; a@b.co,  nope, c@d.io\nx@y");
    assert.deepEqual(r.valid, ["a@b.co", "c@d.io"]);
    assert.deepEqual(r.invalid, ["nope", "x@y"]);
  });
});

describe("parseSendInput", () => {
  it("accepts good input", () => {
    const r = parseSendInput(good);
    assert.deepEqual(r.recipients, ["a@b.co", "c@d.io"]);
    assert.equal(r.isHtml, false);
  });
  it("rejects bad input with a helpful message", () => {
    assert.throws(() => parseSendInput({ ...good, accountId: "x" }), /choose an account/);
    assert.throws(() => parseSendInput({ ...good, to: "bad" }), /Invalid email address: bad/);
    assert.throws(() => parseSendInput({ ...good, to: "" }), /at least one recipient/);
    assert.throws(() => parseSendInput({ ...good, subject: " " }), /subject/);
    assert.throws(() => parseSendInput({ ...good, body: "  " }), /message/);
    const many = Array.from({ length: 21 }, (_, i) => `u${i}@t.co`).join(",");
    assert.throws(() => parseSendInput({ ...good, to: many }), /at most 20/);
  });
});

describe("parseAccountInput", () => {
  const account = {
    fromName: "Yash", email: "Me@Test.com",
    smtpHost: "smtp.gmail.com", smtpPort: "587", smtpUser: "me@test.com", smtpPass: "p",
    imapHost: "imap.gmail.com", imapPort: "993", imapUser: "me@test.com", imapPass: "p",
  };
  it("normalises valid input", () => {
    const a = parseAccountInput(account);
    assert.equal(a.email, "me@test.com");
    assert.equal(a.smtp.port, 587);
  });
  it("rejects missing or invalid fields", () => {
    assert.throws(() => parseAccountInput({ ...account, smtpPort: "99999" }), /SMTP port/);
    assert.throws(() => parseAccountInput({ ...account, imapPass: "" }), /IMAP password/);
    assert.throws(() => parseAccountInput({ ...account, email: "x" }), /valid email/);
  });
});

describe("isUuid", () => {
  it("only accepts real UUIDs", () => {
    assert.ok(isUuid("11111111-1111-4111-8111-111111111111"));
    assert.ok(!isUuid("not-a-uuid"));
    assert.ok(!isUuid("1; drop table emails"));
  });
});
