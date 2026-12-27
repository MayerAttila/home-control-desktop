const { app, safeStorage, dialog, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const files = require("./importer.cjs");
const base = "http://127.0.0.1:8096";
const root = path.join(
  process.env.LOCALAPPDATA || app.getPath("appData"),
  "HomeControl",
  "Jellyfin",
  "data",
  "root",
  "default",
);
const profile = path.join(app.getPath("userData"), "jellyfin-session.bin");
const device = "home-control-" + randomUUID();
const valid = (id) => typeof id === "string" && /^[0-9a-f]{32}$/i.test(id);
let session,
  pending,
  selection,
  moving = false;
async function api(route, query = {}, method = "GET", body, auth = session) {
  const headers = {
    Authorization:
      'MediaBrowser Client="Home Control", Device="Desktop", DeviceId="' +
      (auth?.device || device) +
      '", Version="1.0"' +
      (auth?.token ? ', Token="' + auth.token + '"' : ""),
  };
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch(base + route + "?" + new URLSearchParams(query), {
    headers,
    method,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) {
    if (r.status === 401 && auth?.token && session === auth) {
      session = null;
      await fs.rm(profile, { force: true });
    }
    throw Error(
      r.status === 401
        ? "Jelentkezz be újra a Jellyfinbe."
        : "Jellyfin hiba (" + r.status + ").",
    );
  }
  return r;
}
async function auth(action) {
  if (action === "profile") {
    if (session === undefined) {
      try {
        session = JSON.parse(
          safeStorage.decryptString(await fs.readFile(profile)),
        );
      } catch {
        session = null;
      }
    }
    return { name: session?.name };
  }
  if (action === "login") {
    const p = await (
      await api("/QuickConnect/Initiate", {}, "POST", null, null)
    ).json();
    pending = p.Secret;
    return { code: p.Code };
  }
  if (action === "check" && pending) {
    const secret = pending;
    const result = await (
      await api("/QuickConnect/Connect", { secret }, "GET", null, null)
    ).json();
    if (!result.Authenticated || pending !== secret) return {};
    const r = await (
      await api(
        "/Users/AuthenticateWithQuickConnect",
        {},
        "POST",
        { Secret: secret },
        null,
      )
    ).json();
    if (!r.AccessToken || !r.User?.Id) throw Error("Sikertelen kapcsolódás.");
    session = {
      token: r.AccessToken,
      id: r.User.Id,
      name: r.User.Name,
      device,
    };
    pending = null;
    if (safeStorage.isEncryptionAvailable())
      await fs.writeFile(
        profile,
        safeStorage.encryptString(JSON.stringify(session)),
        { mode: 0o600 },
      );
    return { name: session.name };
  }
  if (action === "logout") {
    pending = null;
    if (session) await api("/Sessions/Logout", {}, "POST").catch(() => {});
    session = null;
    await fs.rm(profile, { force: true });
    return {};
  }
}
function item(i) {
  const trailer = i.RemoteTrailers?.map((t) => t.Url).find((u) =>
    /^https:\/\/(www\.)?(youtube\.com\/watch\?|youtu\.be\/)/i.test(u),
  );
  return {
    id: i.Id,
    title:
      i.Type === "Episode" && i.IndexNumber != null
        ? "S" +
          String(i.ParentIndexNumber ?? 0).padStart(2, "0") +
          "E" +
          String(i.IndexNumber).padStart(2, "0") +
          " · " +
          i.Name
        : i.Name,
    type: i.Type,
    series: i.SeriesName,
    year: i.ProductionYear,
    genres: i.Genres || [],
    overview: i.Overview,
    rating: i.CommunityRating,
    minutes: Math.round((i.RunTimeTicks || 0) / 6e8),
    favorite: !!i.UserData?.IsFavorite,
    position: i.UserData?.PlaybackPositionTicks || 0,
    progress: i.UserData?.PlayedPercentage || 0,
    poster: i.ImageTags?.Primary ? i.Id : i.SeriesId || null,
    trailer,
  };
}
async function browse(action, p) {
  if (!session) throw Error("A médiatárhoz jelentkezz be.");
  const userId = session.id;
  if (action === "browse") {
    const fields = "Genres,Overview,RemoteTrailers";
    const all = [];
    let index = 0;
    do {
      const r = await (
        await api("/Items", {
          userId,
          recursive: true,
          includeItemTypes: "Movie,Series",
          sortBy: "DateCreated",
          sortOrder: "Descending",
          fields,
          startIndex: index,
          limit: 250,
          enableUserData: true,
        })
      ).json();
      all.push(...r.Items.map(item));
      index += r.Items.length;
      if (!r.Items.length || index >= r.TotalRecordCount) break;
    } while (true);
    const resume = await (
      await api("/UserItems/Resume", {
        userId,
        limit: 20,
        mediaTypes: "Video",
        fields,
      })
    ).json();
    return { items: all, resume: resume.Items.map(item) };
  }
  if (action === "trailer") {
    const url = new URL(p.url);
    if (
      url.protocol !== "https:" ||
      !["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    )
      throw Error("Nem támogatott előzetes.");
    await shell.openExternal(url.href);
    return {};
  }
  if (!valid(p.id)) throw Error("Érvénytelen azonosító.");
  if (action === "poster") {
    const r = await api("/Items/" + p.id + "/Images/Primary", {
      maxWidth: 360,
      quality: 84,
      format: "Jpg",
    });
    return {
      image:
        "data:image/jpeg;base64," +
        Buffer.from(await r.arrayBuffer()).toString("base64"),
    };
  }
  if (action === "favorite") {
    await api(
      "/UserFavoriteItems/" + p.id,
      { userId },
      p.favorite ? "POST" : "DELETE",
    );
    return {};
  }
  if (action === "web") {
    await shell.openExternal(base + "/web/#/details?id=" + p.id);
    return {};
  }
  if (action === "episodes") {
    const r = await (
      await api("/Shows/" + p.id + "/Episodes", {
        userId,
        fields: "Overview,Genres,RemoteTrailers",
      })
    ).json();
    return { items: r.Items.map(item) };
  }
  if (action === "progress") {
    if (
      !["start", "progress", "stop"].includes(p.phase) ||
      !Number.isSafeInteger(p.position) ||
      p.position < 0
    )
      throw Error("Hibás időpont.");
    await api(
      "/Sessions/Playing" +
        { start: "", progress: "/Progress", stop: "/Stopped" }[p.phase],
      {},
      "POST",
      {
        ItemId: p.id,
        PositionTicks: p.position,
        IsPaused: !!p.paused,
        CanSeek: true,
        PlayMethod: "DirectPlay",
      },
    );
    return {};
  }
  throw Error("Ismeretlen művelet.");
}
async function stream(request) {
  const id = new URL(request.url).pathname.slice(1);
  if (new URL(request.url).hostname !== "library" || !session || !valid(id))
    return new Response(null, { status: 403 });
  const range = request.headers.get("range");
  const r = await fetch(base + "/Videos/" + id + "/stream?static=true", {
    headers: { "X-Emby-Token": session.token, ...(range ? { range } : {}) },
    signal: request.signal,
    redirect: "error",
  });
  const headers = new Headers();
  for (const key of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ])
    if (r.headers.has(key)) headers.set(key, r.headers.get(key));
  return new Response(r.body, { status: r.status, headers });
}
async function library(win, action, p = {}) {
  try {
    if (["profile", "login", "check", "logout"].includes(action))
      return (await auth(action)) || {};
    if (action === "storage")
      return await files.storage(await files.libraries(root));
    if (action === "pick") {
      if (moving) throw Error("Import folyamatban.");
      const r = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        title: "Importálás a médiatárba",
        filters: [{ name: "Médiafájlok", extensions: files.extensions }],
      });
      if (r.canceled) return {};
      const file = r.filePaths[0],
        source = await files.fingerprint(file);
      selection = { file, ...source, key: randomUUID() };
      return {
        choice: {
          ...files.suggest(file),
          file: path.basename(file),
          bytes: source.bytes,
          key: selection.key,
        },
      };
    }
    if (action === "import") {
      if (moving || !selection || selection.key !== p.key)
        throw Error("Válaszd ki újra a fájlt.");
      moving = true;
      try {
        const source = selection;
        const folders = await files.libraries(root);
        const folder = folders.find((f) => f.location === p.location);
        if (!folder) throw Error("A célkönyvtár nem található.");
        const dest = files.plan(source.file, folder, p);
        const disk = await fs.statfs(folder.location);
        if (source.bytes > disk.bavail * disk.bsize)
          throw Error("Nincs elég szabad tárhely a másoláshoz.");
        try {
          await fs.lstat(dest);
          throw Error("A célfájl már létezik. Válassz másik címet.");
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
        const confirm = await dialog.showMessageBox(win, {
          type: "question",
          title: "Importálás",
          message: "Áthelyezed a fájlt a médiatárba?",
          detail:
            source.file +
            "\n→ " +
            dest +
            "\n\nAz eredeti fájl az ellenőrzött másolás után törlődik.",
          buttons: ["Mégse", "Áthelyezés"],
          defaultId: 0,
          cancelId: 0,
        });
        if (confirm.response !== 1) return {};
        const moved = await files.move(
          source.file,
          source.identity,
          folder.location,
          dest,
        );
        selection = null;
        const refreshed =
          session &&
          (await api("/Library/Refresh", {}, "POST")
            .then(() => true)
            .catch(() => false));
        return {
          done: true,
          message:
            (moved
              ? "Áthelyezve."
              : "Másolat elkészült, az eredeti is megmaradt.") +
            (refreshed
              ? " A Jellyfin beolvasása elindult."
              : " A Jellyfin automatikus beolvasására vár."),
        };
      } finally {
        moving = false;
      }
    }
    return await browse(action, p);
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
module.exports = { library, stream };
