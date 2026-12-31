import test from "node:test";
import assert from "node:assert/strict";
import jetson from "../electron/jetson.cjs";
test("Jetson ignores unexpected URLs and shows offline on malformed data", async () => {
  assert.ok(
    (await jetson({ configured: true, request: async () => ({}) })).error,
  );
  let route;
  const r = await jetson({
    configured: true,
    request: async (path) => {
      route = path;
      return {
        version: 1,
        total: 0,
        free: 0,
        cpu: 1,
        memory: 2,
        uptime: 30,
        remote: "https://invalid.example",
      };
    },
  });
  assert.equal(route, "monitor/status");
  assert.equal(r.server.remote, "");
});

test("Only a paired local desktop reads the paired monitor", async () => {
  let calls = 0;
  const read = async () => {
    calls++;
    return {
      version: 1,
      cpu: 0,
      memory: 16,
      total: 100,
      free: 90,
      uptime: 30,
      gpu: 0,
      services: { Jellyfin: true },
    };
  };
  const local = { configured: false };
  assert.ok((await jetson(local, false, read)).error);
  const { server } = await jetson(local, true, read);
  assert.equal(server.services[0].online, true);
  assert.equal(server.gpu, 0);
  assert.equal(server.temp, null);
  assert.ok(
    (await jetson({ configured: true, request: async () => ({}) }, true, read))
      .error,
  );
  assert.equal(calls, 1);
});
