const path = require("node:path");
const { createReadStream } = require("node:fs");
const { createHash } = require("node:crypto");
module.exports = function remote(jellyfin, files) {
  let previewOwner;
  async function profile() {
    const { active } = await jellyfin.request("profile");
    if (!active) throw Error("Válassz Jellyfin-profilt.");
    return active;
  }
  async function call(owner, op, input = {}) {
    const result = await jellyfin.request("libraryUpload", {
      owner,
      op,
      ...input,
    });
    if (result.error) throw Error(result.error);
    return result;
  }
  async function transfer(action, p, selection, progress, confirm) {
    const owner = await profile();
    if (action === "import" && owner !== previewOwner)
      throw Error("Új előnézet szükséges.");
    const rows = p.rows.map((r) => {
      const src = selection?.get(r.key);
      if (!src) throw Error("Válaszd ki újra a fájlokat.");
      return { ...r, file: path.basename(src.file), bytes: src.bytes };
    });
    const { paths } = await call(owner, "preview", { rows });
    const preview = rows.map((r, i) => ({
      source: selection.get(r.key).file,
      dest: paths[i],
    }));
    if (action === "preview") {
      previewOwner = owner;
      return { paths: preview };
    }
    if (
      !Array.isArray(p.paths) ||
      preview.length !== p.paths.length ||
      preview.some(
        (x, i) =>
          x.source !== p.paths[i]?.source || x.dest !== p.paths[i]?.dest,
      )
    )
      throw Error("Megváltozott az előnézet.");
    const answer = await confirm({
      type: "question",
      title: "Importálás",
      message: rows.length + " fájl feltöltése a távoli médiatárba?",
      detail: "A PC-n az eredetik megmaradnak. Meglévő fájlt nem írunk felül.",
      buttons: ["Mégse", "Feltöltés"],
      defaultId: 0,
      cancelId: 0,
    });
    if (answer.response !== 1) return {};
    const finished = [];
    let error = "",
      refreshed = true;
    for (const [i, row] of rows.entries()) {
      let id;
      try {
        const source = selection.get(row.key);
        async function check() {
          if (
            (await files.fingerprint(source.file)).identity !== source.identity
          )
            throw Error("A forrás megváltozott.");
        }
        await check();
        progress(i, rows.length, row.file);
        id = (await call(owner, "begin", { row, dest: paths[i] })).id;
        const hash = createHash("sha256");
        let offset = 0,
          last = 0;
        for await (const part of createReadStream(source.file, {
          highWaterMark: 524288,
        })) {
          hash.update(part);
          const result = await call(owner, "chunk", {
            id,
            offset,
            data: part.toString("base64"),
          });
          offset += part.length;
          if (result.offset !== offset)
            throw Error("Hibás feltöltési pozíció.");
          if (Date.now() - last > 500) {
            last = Date.now();
            progress(
              i,
              rows.length,
              row.file + " · " + Math.floor((offset * 100) / row.bytes) + "%",
            );
          }
        }
        await check();
        progress(i, rows.length, row.file + " · Ellenőrzés a szerveren");
        const result = await call(owner, "finish", {
          id,
          digest: hash.digest("hex"),
        });
        if (!result.ok)
          throw Error("Ellenőrizd a szerveren az import eredményét.");
        if (!result.refreshed) refreshed = false;
        finished.push(row.key);
        selection.delete(row.key);
      } catch (e) {
        if (id) await call(owner, "abort", { id }).catch(() => {});
        error = "Az import megállt. " + e.message;
        break;
      }
    }
    progress(finished.length, rows.length, "");
    return {
      finished,
      message: [
        finished.length +
          " / " +
          rows.length +
          " fájl feltöltve. Az eredetik megmaradtak.",
        error,
        refreshed ? "" : "A Jellyfin frissítése nem sikerült.",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }
  return { transfer, storage: async () => call(await profile(), "storage") };
};
