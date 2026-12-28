import test from "node:test";
import assert from "node:assert/strict";
import create from "../electron/media-bridge.cjs";
test("Offline releases stay offline and are idempotent", async () => {
  const bridge = create({ configured: false, request: () => assert.fail() });
  const r = await bridge({
    action: "search",
    input: { id: "tv:42", title: "Example", season: 2, episode: 3 },
  });
  assert.ok(r.demo);
  assert.match(r.releases[0].name, /S02E03/);
  const input = { releaseId: r.releases[0].id, targetId: "series" };
  const job = await bridge({ action: "add", input });
  assert.ok(job.accepted);
  await bridge({ action: "add", input });
  await bridge({ action: "control", input: { action: "stop", id: job.id } });
  const { jobs } = await bridge({ action: "jobs" });
  assert.equal(jobs.length, 1);
  assert.ok(jobs[0].paused);
});
test("Live API uses fixed endpoints, no fallback on failure", async () => {
  let call;
  const api = create({
    configured: true,
    request: async (path, body) => {
      call = { path, body };
      throw Error("unavailable");
    },
  });
  const r = await api({ action: "add", input: {} });
  assert.deepEqual(call, { path: "media/downloads", body: {} });
  assert.ok(r.error && !r.demo && !r.accepted);
});
