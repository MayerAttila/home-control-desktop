import test from "node:test";
import assert from "node:assert/strict";
import create from "../electron/media-bridge.cjs";
test("Offline releases stay offline and are idempotent", async () => {
  const bridge = create("", () => assert.fail());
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
  const api = create("test", async (url, opts) => {
    assert.equal(url, "http://127.0.0.1:8787/media/downloads");
    assert.equal(opts.headers.Authorization, "Bearer test");
    assert.equal(opts.redirect, "error");
    throw Error("unavailable");
  });
  const r = await api({ action: "add", input: {} });
  assert.ok(r.error && !r.demo && !r.accepted);
});
