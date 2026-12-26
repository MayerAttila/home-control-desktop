import { share } from "../electron/media/server.cjs";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
test("Only the selected receiver can seek in a shared file until stopped", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "media-test-"));
  const file = join(dir, "test.mp4");
  await writeFile(file, "0123456789");
  const host = "127.0.0.1";
  const session = await share(file, host, host);
  t.after(async () => {
    session.stop();
    await rm(dir, { recursive: true });
  });
  const url = session.url + "file";
  assert.match(await (await fetch(session.url)).text(), /<video/);
  assert.equal(
    (await fetch(url, { method: "HEAD" })).headers.get("content-length"),
    "10",
  );
  assert.equal(session.status().fetched, false);
  for (const [range, text] of [
    ["bytes=2-4", "234"],
    ["bytes=-3", "789"],
    ["bytes=7-", "789"],
  ]) {
    const r = await fetch(url, { headers: { Range: range } });
    assert.equal(r.status, 206);
    assert.equal(await r.text(), text);
  }
  assert.equal(session.status().fetched, true);
  assert.equal(
    (await fetch(url, { headers: { Range: "bytes=11-" } })).status,
    416,
  );
  assert.equal((await fetch(new URL("/file", url))).status, 404);
  assert.equal(await (await fetch(url)).text(), "0123456789");
  session.stop();
  await assert.rejects(fetch(url));
  const denied = await share(file, host, "127.0.0.2");
  try {
    assert.equal((await fetch(denied.url)).status, 403);
  } finally {
    denied.stop();
  }
});
