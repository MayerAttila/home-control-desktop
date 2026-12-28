import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import api from "../electron/api-client.cjs";
import local from "../electron/media/batch.cjs";
test("Explicit local and remote modes never fall through on incomplete config", async () => {
  const token = "x".repeat(40);
  const fail = () => assert.fail("Network access");
  const local = api.create({ HC_MODE: "local", HC_API_TOKEN: token }, fail);
  assert.equal(local.configured, false);
  await assert.rejects(local.request("monitor/status"));
  for (const mode of ["remote", "invalid"]) {
    const client = api.create({ HC_MODE: mode }, fail);
    assert.equal(client.configured, true);
    await assert.rejects(client.request("monitor/status"));
  }
});
test("Local Media worker scans, plans and moves a verified fixture", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "hc-worker-"));
  t.after(() => fs.rm(dir, { force: true, recursive: true }));
  const root = path.join(dir, "root"),
    lib = path.join(root, "TV"),
    location = path.join(dir, "Shows");
  await fs.mkdir(lib, { recursive: true });
  await fs.mkdir(location);
  await fs.writeFile(path.join(lib, "tvshows.collection"), "");
  await fs.writeFile(path.join(lib, "tv.mblink"), location);
  const file = path.join(dir, "Series.S01E02.mkv");
  await fs.writeFile(file, "sample");
  const { choices, sources } = await local("collect", { paths: [file] });
  const plans = await local("prepare", {
    root,
    selection: sources,
    rows: choices.map((c) => ({ ...c, location })),
  });
  const progress = [];
  const result = await local("execute", { plans }, (n) => progress.push(n));
  assert.equal(result.finished.length, 1);
  assert.deepEqual(progress, [1]);
  assert.equal((await local("storage", { root })).folders[0].bytes, 6);
});
