import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import f from "../../../services/media/jellyfin/importer.cjs";
test("Classify video and audio, preserve episode numbering and reject invalid names", () => {
  const file = "Teszt.S02E04.1080p.mkv";
  const p = f.suggest(file);
  assert.equal(p.title, "Teszt");
  assert.equal(
    f.plan(file, { type: p.type, location: "Series" }, p),
    path.join("Series", "Teszt", "Season 02", "Teszt S02E04.mkv"),
  );
  assert.equal(f.suggest("Teszt.mp3").type, "music");
  assert.equal(f.suggest("Film.2024.1080p.mp4").type, "movies");
  for (const title of ["..", "CON", "../file", "x\\y", "a:", "a.", "b "])
    assert.throws(() =>
      f.plan(file, { type: "movies", location: "target" }, { title }),
    );
  assert.throws(() =>
    f.plan(
      "track.wav",
      { type: "movies", location: "target" },
      { title: "test" },
    ),
  );
});
test("Verified move, no overwrites, changed source and one disk for multiple libraries", async (t) => {
  const temp = await fs.mkdtemp(path.join(tmpdir(), "hc-import-"));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const config = path.join(temp, "libraries"),
    movies = path.join(temp, "movies"),
    series = path.join(temp, "series");
  for (const [type, dir] of [
    ["movies", movies],
    ["tvshows", series],
  ]) {
    const meta = path.join(config, type);
    await fs.mkdir(meta, { recursive: true });
    await fs.mkdir(dir);
    await fs.writeFile(path.join(meta, type + ".collection"), "");
    await fs.writeFile(path.join(meta, "test.mblink"), dir);
  }
  const folders = await f.libraries(config);
  const source = path.join(temp, "Test.mp4");
  const dest = f.plan(
    source,
    folders.find((x) => x.type === "movies"),
    f.suggest(source),
  );
  await fs.writeFile(source, "original");
  assert.equal(
    await f.move(source, (await f.fingerprint(source)).identity, movies, dest),
    true,
  );
  await assert.rejects(fs.stat(source), { code: "ENOENT" });
  assert.equal(await fs.readFile(dest, "utf8"), "original");
  await fs.writeFile(source, "second");
  const { identity } = await f.fingerprint(source);
  await assert.rejects(f.move(source, identity, movies, dest), {
    code: "EEXIST",
  });
  assert.equal(await fs.readFile(dest, "utf8"), "original");
  assert.equal(await fs.readFile(source, "utf8"), "second");
  await fs.appendFile(source, "changed");
  await assert.rejects(
    f.move(source, identity, movies, dest + "2"),
    /megváltozott/,
  );
  assert.equal(await fs.readFile(source, "utf8"), "secondchanged");
  const stats = await f.storage(folders);
  assert.equal(stats.disks.length, 1);
  assert.equal(stats.disks[0].used, 8);
});
