import "./setup.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMessage, htmlToText, toPreviewHtml } from "../src/services/messageBuilder.js";

const PUBLIC = "https://track.example.com";
const ID = "11111111-1111-4111-8111-111111111111";
const build = (body, isHtml = false) => buildMessage({ body, isHtml, emailId: ID, publicUrl: PUBLIC });

describe("buildMessage (plain text)", () => {
  it("turns a pasted link into a clickable tracked link and keeps the visible text", () => {
    const m = build("Visit https://yash025.vercel.app today");
    assert.equal(m.links.length, 1);
    assert.equal(m.links[0].url, "https://yash025.vercel.app");
    assert.match(m.html, new RegExp(`<a href="${PUBLIC}/t/click/[0-9a-f-]{36}">https://yash025.vercel.app</a>`));
    assert.equal(m.text, "Visit https://yash025.vercel.app today");
  });

  it("does not swallow trailing punctuation into the link", () => {
    const m = build("See https://example.org/page.");
    assert.equal(m.links[0].url, "https://example.org/page");
  });

  it("tracks several links separately", () => {
    const m = build("A https://a.example.com and B https://b.example.com/x?y=1&z=2");
    assert.deepEqual(m.links.map((l) => l.url), ["https://a.example.com", "https://b.example.com/x?y=1&z=2"]);
    assert.notEqual(m.links[0].id, m.links[1].id);
  });

  it("escapes HTML so typed markup cannot inject anything", () => {
    const m = build("<script>alert(1)</script> hi");
    assert.ok(!m.html.includes("<script>"));
    assert.ok(m.html.includes("&lt;script&gt;"));
  });

  it("adds exactly one open pixel for the email id", () => {
    const m = build("hello");
    assert.equal(m.html.split(`/t/open/${ID}.gif`).length - 1, 1);
  });
});

describe("buildMessage (HTML)", () => {
  it("rewrites double- and single-quoted links and decodes &amp; in the stored URL", () => {
    const m = build(`<p><a href="https://a.com/?x=1&amp;y=2">A</a> <a class="b" href='https://b.com'>B</a></p>`, true);
    assert.deepEqual(m.links.map((l) => l.url), ["https://a.com/?x=1&y=2", "https://b.com"]);
    assert.ok(!m.html.includes("https://a.com"));
  });

  it("leaves mailto:, tel: and anchors alone and reports them as skipped", () => {
    const m = build(`<a href="mailto:a@b.co">m</a><a href="#top">t</a><a href="tel:123">c</a>`, true);
    assert.equal(m.links.length, 0);
    assert.deepEqual(m.skipped, ["mailto:a@b.co", "#top", "tel:123"]);
  });

  it("does not wrap a tracking link twice", () => {
    const m = build(`<a href="${PUBLIC}/t/click/${ID}">x</a>`, true);
    assert.equal(m.links.length, 0);
  });

  it("skips malformed URLs", () => {
    const m = build(`<a href="https://">x</a>`, true);
    assert.equal(m.links.length, 0);
    assert.equal(m.skipped.length, 1);
  });

  it("puts the pixel before </body> when there is a body tag", () => {
    const m = build("<html><body><p>Hi</p></body></html>", true);
    assert.match(m.html, /<img[^>]*\/t\/open\/[^>]*><\/body>/);
  });

  it("creates a readable text version that keeps link targets", () => {
    assert.equal(htmlToText(`<p>Hello <a href="https://x.com">our site</a></p><p>Bye</p>`), "Hello our site (https://x.com)\nBye");
  });
});

describe("toPreviewHtml", () => {
  it("removes the pixel and makes tracking links harmless", () => {
    const m = build("Go https://example.com now");
    const preview = toPreviewHtml(m.html, PUBLIC);
    assert.ok(!preview.includes("/t/open/"));
    assert.ok(!preview.includes("/t/click/"));
    assert.ok(preview.includes('href="#"'));
    assert.ok(preview.includes("https://example.com"));
  });
});
