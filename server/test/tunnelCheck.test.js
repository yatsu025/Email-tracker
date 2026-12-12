import "./setup.js";
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { checkTunnel } from "../src/services/tunnelCheck.js";

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

describe("checkTunnel", () => {
  const servers = [];
  const start = async (handler) => {
    const s = await listen(handler);
    servers.push(s.server);
    return s.url;
  };
  after(() => servers.forEach((s) => s.close()));

  it("reports ok when the address answers like this server", async () => {
    const url = await start((req, res) => res.setHeader("Content-Type", "application/json").end(JSON.stringify({ service: "email-tracker", ok: true })));
    assert.equal((await checkTunnel(url, { allowLocal: true })).status, "ok");
  });

  it("detects an ngrok-style warning page", async () => {
    const url = await start((req, res) => res.setHeader("Content-Type", "text/html").end("<html><body>You are about to visit this site, served by ngrok.</body></html>"));
    const r = await checkTunnel(url, { allowLocal: true });
    assert.equal(r.status, "interstitial");
    assert.equal(r.ok, false);
  });

  it("detects an address that belongs to some other server", async () => {
    const url = await start((req, res) => {
      res.statusCode = 404;
      res.end("nope");
    });
    assert.equal((await checkTunnel(url, { allowLocal: true })).status, "wrong_target");
  });

  it("detects an address that is not reachable", async () => {
    const r = await checkTunnel("http://127.0.0.1:1", { allowLocal: true, timeoutMs: 2000 });
    assert.equal(r.status, "unreachable");
  });

  it("flags localhost addresses", async () => {
    assert.equal((await checkTunnel("http://localhost:4000")).status, "local");
  });
});
