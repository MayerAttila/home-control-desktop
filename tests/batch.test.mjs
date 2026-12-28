import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import f from "../../../services/media/jellyfin/importer.cjs";
import b from "../../../services/media/jellyfin/batch.cjs";
test("Read matching movie folder and nested season names", () => {
  assert.equal(
    f.suggest(
      path.join("Example.Movie.2018.720p", "examplemovie-720p-release.mkv"),
    ).title,
    "Example Movie (2018)",
  );
  assert.deepEqual(f.suggest(path.join("Demo", "Season 02", "03.mkv")), {
    title: "Demo",
    season: 2,
    episode: 3,
    type: "tvshows",
  });
  assert.equal(f.suggest("Demo.2x04.mkv").episode, 4);
});
test("Batch import validates the entire selection, sorts episodes, preserves unrelated files and reports partial results", async (t) => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "hc-batch-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const folder = path.join(root, "Demo", "Season 1"),
    location = path.join(root, "Target");
  await fs.mkdir(folder, { recursive: true });
  await fs.mkdir(location);
  const paths = ["10.mkv", "2.mkv", "1.mkv", "note.txt"].map((s) =>
    path.join(folder, s),
  );
  for (const p of paths) await fs.writeFile(p, path.basename(p));
  assert.equal(
    (await b.collect([paths[1], paths[2], paths[1]])).choices.length,
    2,
  );
  const { choices, sources } = await b.collect([path.join(root, "Demo")], true);
  assert.deepEqual(
    choices.map((c) => c.episode),
    [1, 2, 10],
  );
  const rows = choices.map((c) => ({ ...c, location })),
    folders = [{ type: "tvshows", location }];
  await assert.rejects(
    b.prepare(
      [...rows.slice(0, 2), { ...rows[2], episode: 2 }],
      sources,
      folders,
    ),
    /azonos/,
  );
  const plans = await b.prepare(rows, sources, folders);
  await fs.mkdir(path.dirname(plans[2].dest), { recursive: true });
  await fs.writeFile(plans[2].dest, "existing");
  await assert.rejects(b.prepare(rows, sources, folders), /létezik/);
  assert.equal(await fs.readFile(paths[2], "utf8"), "1.mkv");
  const result = await b.execute(plans);
  assert.equal(result.finished.length, 2);
  assert.match(result.error, /10.mkv/);
  assert.equal(await fs.readFile(plans[2].dest, "utf8"), "existing");
  assert.equal(await fs.readFile(plans[0].dest, "utf8"), "1.mkv");
  assert.equal(await fs.readFile(paths[0], "utf8"), "10.mkv");
  assert.equal(await fs.readFile(paths[3], "utf8"), "note.txt");
});
