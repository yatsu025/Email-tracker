import "./setup.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decrypt, encrypt } from "../src/lib/crypto.js";

describe("crypto", () => {
  it("round-trips text, including special characters", () => {
    const secret = "p@ss w0rd ✓ #!*";
    assert.equal(decrypt(encrypt(secret)), secret);
  });
  it("uses a fresh IV every time and never stores plain text", () => {
    const a = encrypt("same");
    assert.notEqual(a, encrypt("same"));
    assert.ok(!a.includes("same"));
  });
  it("rejects tampered data", () => {
    const parts = encrypt("secret").split(":");
    parts[2] = Buffer.from("tampered!").toString("base64");
    assert.throws(() => decrypt(parts.join(":")));
  });
});
