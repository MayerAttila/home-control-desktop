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
