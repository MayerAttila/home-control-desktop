import test from "node:test";
import https from "node:https";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { writeFileSync, unlinkSync } from "node:fs";
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create } from "../electron/paired-api.cjs";
import monitor from "../electron/jetson.cjs";
import bridge from "../electron/media-bridge.cjs";

test("Logout drops credentials immediately, even when the Jetson is offline", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hc-logout-"));
  const files = {
    host: "127.0.0.1",
    token: "a".repeat(64),
    "server.crt": "test",
    "client.crt": "test",
    "client.key": "test",
  };
  for (const [name, value] of Object.entries(files))
    writeFileSync(join(dir, name), value);
  t.after(() => {
    for (const name of Object.keys(files)) unlinkSync(join(dir, name));
    rmdirSync(dir);
  });
  const headers = [];
  let fail;
  t.mock.method(https, "request", (opts, callback) => {
    headers.push(opts.headers["X-HC-Session"]);
    const req = new EventEmitter();
    req.end = (data) => {
      const { op } = JSON.parse(data);
      if (op === "logout") {
        fail = () => req.emit("error", Error("offline"));
        return;
      }
      const res = Readable.from([
        Buffer.from(
          JSON.stringify(
            op === "login"
              ? { session: "test-session", user: { id: "1" } }
              : { user: null },
          ),
        ),
      ]);
      res.statusCode = 200;
      callback(res);
    };
    return req;
  });
  const client = create(dir);
  const request = (op) => client.request("identity", { op });
  assert.equal((await request("login")).session, undefined);
  const logout = request("logout");
  const rejected = assert.rejects(logout, /HTTPS/);
  await request("me");
  fail();
  await rejected;
  assert.deepEqual(headers, [undefined, "test-session", undefined]);
});

test("Paired reads, writes and history use the same API", async () => {
  const calls = [];

  const api = {
    configured: true,
    request: async (route) => {
      calls.push("api " + route);
      if (route === "media/targets") return { targets: [] };
      return { version: 1, total: 42, free: 17, cpu: 1, memory: 2, uptime: 3 };
    },
  };
  const client = api;
  assert.equal(
    (await monitor(client, true, () => assert.fail())).server.free,
    17,
  );
  const media = bridge(client);
  assert.deepEqual(await media({ action: "targets" }), { targets: [] });
  await media({ action: "add", input: {} });
  await client.request("media/transfers");
  assert.deepEqual(calls, [
    "api monitor/status",
    "api media/targets",
    "api media/downloads",
    "api media/transfers",
  ]);
});

test("An incomplete pairing never triggers a silent SSH retry", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hc-pair-"));
  t.after(() => rmdirSync(dir));
  const client = create(dir);
  await assert.rejects(client.request("media/targets"), /HTTPS/);
  await assert.rejects(create(dir).request("media/delete"), /engedélyezett/);
  await assert.rejects(client.request("monitor/status", {}), /engedélyezett/);
});
