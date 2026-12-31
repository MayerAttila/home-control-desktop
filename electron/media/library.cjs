const remote = require("./upload-client.cjs")(
  require("./jellyfin-client.cjs"),
  require("./importer.cjs"),
);
const local = require("./batch.cjs");

const { app, dialog, shell } = require("electron");
const path = require("node:path");
const files = require("./importer.cjs");
const jellyfin = require("./jellyfin-client.cjs");
const direct = require("./paired-import.cjs")(jellyfin, files);
let selection,
  moving = false;
const root = path.join(
  process.env.LOCALAPPDATA || app.getPath("appData"),
  "HomeControl",
  "Jellyfin",
  "data",
  "root",
  "default",
);
async function library(win, action, p = {}, progress) {
  try {
    if (action === "acquisitionStatus" || action === "acquisitionRequest") {
      const submit = action === "acquisitionRequest";
      if (!jellyfin.directImport())
        return submit ? { error: "A Jetson nincs párosítva." } : {};
      if (p.episode != null || (submit && p.confirmed !== true))
        return { error: "Erősítsd meg a film vagy évad igénylését." };
      const { owner, allowed } = await jellyfin.request("importAccess");
      if (!owner || !allowed)
        return { error: "A Seerrhez kapcsolt Jellyfin-adminprofil szükséges." };
      return await require("../paired-api.cjs")
        .required()
        .request(
          submit ? "media/acquisition/request" : "media/acquisition/status",
          { id: p.id, season: p.season, owner, confirmed: submit },
        );
    }
    if (action === "identity" && p?.op === "webSession")
      return { error: "Tiltott művelet." };
    if (action === "identity")
      return jellyfin.directImport()
        ? await require("../paired-api.cjs").required().request("identity", p)
        : { local: true };
    if (action === "household")
      return jellyfin.directImport()
        ? await require("../paired-api.cjs").required().request("household", p)
        : {};
    if (action === "profile") {
      try {
        return {
          ...(await jellyfin.request(action, p)),
          managed: jellyfin.managed,
        };
      } catch {
        return {
          error: "A Jellyfin nem érhető el.",
          managed: jellyfin.managed,
        };
      }
    }
    if (jellyfin.managed && action === "storage")
      return { ...(await remote.storage()), managed: true };
    if (action === "web")
      return await jellyfin.open(p.id, p.quickConnect === true);
    if (action === "trailer") {
      const url = new URL(p.url);
      if (
        url.protocol !== "https:" ||
        !["youtube.com", "www.youtube.com", "youtu.be"].includes(
          url.hostname,
        ) ||
        url.username ||
        url.password ||
        url.port
      )
        throw Error("Nem támogatott előzetes.");
      await shell.openExternal(url.href);
      return {};
    }
    if (
      ["discover", "tmdbSave", "tmdbSettings", "tmdbRemove"].includes(action)
    ) {
      return await require("./catalog-client.cjs")(action, p);
    }
    if (action === "wishlistNotify" || action === "releaseNotify") {
      if (!p.owner || (await jellyfin.request("profile")).active !== p.owner)
        return {};
      const { Notification } = require("electron");
      if (
        Notification.isSupported() &&
        !win.isFocused() &&
        typeof p.title === "string"
      ) {
        const n = new Notification({
          title:
            action === "releaseNotify"
              ? "Mai premierek"
              : "Elérhető a Jellyfinben",
          body: p.title.slice(0, 200),
        });
        n.on("click", () => {
          win.show();
          win.focus();
        });
        n.show();
      }
      return {};
    }
    if (action === "jetson")
      return await require("../jetson.cjs")(undefined, jellyfin.directImport());
    if (action === "storage" && jellyfin.externalLibrary()) {
      if (!(await jellyfin.request("profile")).active)
        return { readOnly: true };
      const stats = await jellyfin.request("storage");
      if (!jellyfin.directImport() || stats.error) return stats;
      const access = await jellyfin.request("importAccess");
      if (!access?.allowed) return stats;
      const types = {
        "/data/movies": "movies",
        "/data/series": "tvshows",
        "/data/music": "music",
      };
      return {
        ...stats,
        managed: true,
        readOnly: false,
        folders: stats.folders
          .filter((f) => types[f.location])
          .map((f) => ({ ...f, type: types[f.location] })),
      };
    }
    if (
      ["pick", "pickFolder", "preview", "import"].includes(action) &&
      jellyfin.externalLibrary() &&
      !jellyfin.directImport()
    ) {
      return {
        error:
          "A távoli importhoz csatlakoztasd a Home Control Media szolgáltatást.",
      };
    }
    if (action === "storage") return await local("storage", { root });
    if (action === "pick" || action === "pickFolder") {
      if (moving) throw Error("Import folyamatban.");
      const directory = action === "pickFolder";
      const r = await dialog.showOpenDialog(
        win,
        directory
          ? { properties: ["openDirectory"], title: "Médiamappa kiválasztása" }
          : {
              properties: ["openFile", "multiSelections"],
              title: "Médiafájlok kiválasztása",
              filters: [{ name: "Médiafájlok", extensions: files.extensions }],
            },
      );
      if (r.canceled) return {};
      const { choices, sources } = await local("collect", {
        paths: r.filePaths,
        directory,
      });
      selection = sources;
      return { choices };
    }

    if (action === "preview" || action === "import") {
      if (moving) throw Error("Import folyamatban.");
      moving = true;
      try {
        if (jellyfin.directImport())
          return await direct(action, p, selection, progress, (options) =>
            dialog.showMessageBox(win, options),
          );
        if (jellyfin.managed)
          return await remote.transfer(
            action,
            p,
            selection,
            progress,
            (options) => dialog.showMessageBox(win, options),
          );
        const plans = await local("prepare", { rows: p.rows, selection, root });
        if (action === "preview")
          return {
            paths: plans.map((x) => ({ source: x.file, dest: x.dest })),
          };
        if (
          !Array.isArray(p.paths) ||
          plans.length !== p.paths.length ||
          plans.some(
            (x, i) =>
              x.dest !== p.paths[i]?.dest || x.file !== p.paths[i]?.source,
          )
        )
          throw Error("Megváltozott az előnézet. Ellenőrizd a listát újra.");
        const confirm = await dialog.showMessageBox(win, {
          type: "question",
          title: "Importálás",
          message: plans.length + " fájl áthelyezése a médiatárba?",
          detail:
            (plans.length === 1
              ? plans[0].file + "\n→ " + plans[0].dest
              : [...new Set(plans.map((x) => x.root))].join("\n")) +
            "\n\nAz eredetik fájlonként, a másolat ellenőrzése után törlődnek. Meglévő fájlt nem írunk felül.",
          buttons: ["Mégse", "Áthelyezés"],
          defaultId: 0,
          cancelId: 0,
        });
        if (confirm.response !== 1) return {};
        const result = await local("execute", { plans }, (n, total) => {
          progress(n - 1, total, path.basename(plans[n - 1].dest));
        });
        for (const key of result.finished) selection.delete(key);
        progress(result.finished.length, plans.length, "");
        const refreshed =
          result.finished.length &&
          !jellyfin.managed &&
          (await jellyfin.request("refresh").catch(() => ({}))).ok;
        return {
          finished: result.finished,
          retained: result.retained.length > 0,
          message: [
            result.finished.length + " / " + plans.length + " fájl importálva.",
            result.retained.length
              ? "Az eredeti is megmaradt: " + result.retained.join(", ")
              : "",
            result.error,
            refreshed ? "A Jellyfin beolvasása elindult." : "",
          ]
            .filter(Boolean)
            .join(" "),
        };
      } finally {
        moving = false;
      }
    }
    return await jellyfin.request(action, p);
  } catch (e) {
    return {
      error:
        e.code === "EEXIST"
          ? "A célfájl már létezik."
          : e.code === "ENOENT"
            ? "A helyi mappa vagy a fájl nem található."
            : e.code
              ? "Fájlműveleti hiba (" + e.code + ")."
              : e.message === "fetch failed"
                ? "A helyi Jellyfin nem érhető el."
                : e.message,
    };
  }
}
module.exports = {
  library,
  stream: jellyfin.stream,
};
