import "./setup.js";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const serverDir = fileURLToPath(new URL("..", import.meta.url));

function loadConfigWith(overrides) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", "await import('./src/config.js')"], {
    cwd: serverDir,
    env: { ...process.env, ...overrides },
    encoding: "utf8",
  });
}

describe("config validation", () => {
  it("loads with a complete valid configuration", () => {
    assert.equal(loadConfigWith({}).status, 0);
  });
  it("rejects a PUBLIC_URL with extra text such as the ngrok arrow", () => {
    const r = loadConfigWith({ PUBLIC_URL: "https://abc.ngrok-free.dev -> http://localhost:4000" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /PUBLIC_URL/);
  });
  it("rejects a PUBLIC_URL that contains a path", () => {
    const r = loadConfigWith({ PUBLIC_URL: "https://abc.example.com/app" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /no path/);
  });
  it("rejects values that are still placeholders", () => {
    const r = loadConfigWith({ DATABASE_URL: "PASTE_YOUR_DATABASE_URL_HERE" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /placeholder/);
  });
  it("rejects a bad encryption key", () => {
    const r = loadConfigWith({ ENCRYPTION_KEY: "short" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /64 hex/);
  });
});
