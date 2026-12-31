import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create } from "../electron/paired-api.cjs";
import monitor from "../electron/jetson.cjs";
import bridge from "../electron/media-bridge.cjs";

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
