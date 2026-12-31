import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create, hybrid } from "../electron/paired-api.cjs";
import monitor from "../electron/jetson.cjs";
import bridge from "../electron/media-bridge.cjs";

test("Paired reads use HTTPS while writes and transfer history keep the original backend", async () => {
  const calls = [];
  const legacy = {
    configured: true,
    request: async (route) => calls.push("ssh " + route),
  };
  const api = {
    configured: true,
    request: async (route) => {
      calls.push("api " + route);
      if (route === "media/targets") return { targets: [] };
      return { version: 1, total: 42, free: 17, cpu: 1, memory: 2, uptime: 3 };
    },
  };
  const client = hybrid(legacy, api);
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
    "ssh media/downloads",
    "ssh media/transfers",
  ]);
  assert.equal(hybrid(legacy, null), legacy);
});

test("An incomplete pairing never triggers a silent SSH retry", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hc-pair-"));
  t.after(() => rmdirSync(dir));
  const client = hybrid({ request: () => assert.fail() }, create(dir));
  await assert.rejects(client.request("media/targets"), /HTTPS/);
  await assert.rejects(
    create(dir).request("media/downloads"),
    /állapotlekérdezés/,
  );
  await assert.rejects(
    client.request("monitor/status", {}),
    /állapotlekérdezés/,
  );
});
