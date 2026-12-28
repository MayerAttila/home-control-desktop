const batch = require("./batch.cjs");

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
    signal: AbortSignal.timeout(route.includes("/Subtitles/") ? 60000 : 12000),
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
    season: i.ParentIndexNumber,
    episode: i.IndexNumber,
    seriesId: i.SeriesId,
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
  if (action === "subtitle") {
    if (!valid(p.source) || !Number.isInteger(p.index) || p.index < 0)
      throw Error("Hibás felirat.");
    const text = await (
      await api(
        "/Videos/" +
          p.id +
          "/" +
          p.source +
          "/Subtitles/" +
          p.index +
          "/Stream.vtt",
      )
    ).text();
    if (!text.trimStart().startsWith("WEBVTT"))
      throw Error("A felirat nem olvasható.");
    return { vtt: text };
  }
  if (action === "playItem") {
    const i = await (
      await api("/Items/" + p.id, {
        userId,
        fields: "MediaStreams,MediaSources",
      })
    ).json();
    if (!["Movie", "Episode", "Video"].includes(i.Type))
      throw Error("Válassz filmet vagy epizódot.");
    const src = i.MediaSources?.[0];
    const tracks = (src?.MediaStreams || i.MediaStreams || [])
      .filter((t) => ["Audio", "Subtitle"].includes(t.Type))
      .map((t) => ({
        index: t.Index,
        type: t.Type,
        label: t.DisplayTitle || t.Language || String(t.Index),
        codec: t.Codec,
        text: !!t.IsTextSubtitleStream,
        default: !!t.IsDefault,
      }));
    return { film: { ...item(i), tracks, source: src?.Id || i.Id } };
  }
  if (action === "cast") return require("./cast.cjs")(api, userId, p);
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
        PlayMethod: p.remux ? "Transcode" : "DirectPlay",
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
  const opts = new URL(request.url).searchParams;
  const audio = opts.get("audio"),
    source = opts.get("source"),
    ticks = opts.get("ticks");
  const remux =
    audio != null &&
    /^\d+$/.test(audio) &&
    valid(source) &&
    /^\d+$/.test(ticks);
  const route = remux
    ? "/stream.mp4?" +
      new URLSearchParams({
        mediaSourceId: source,
        audioStreamIndex: audio,
        startTimeTicks: ticks,
        audioCodec: "aac",
        videoCodec: "h264",
        allowVideoStreamCopy: "true",
        enableAutoStreamCopy: "true",
        maxAudioChannels: "2",
        deviceId: device,
      })
    : "/stream?static=true";
  const range = !remux && request.headers.get("range");
  const r = await fetch(base + "/Videos/" + id + route, {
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
async function library(win, action, p = {}, progress) {
  try {
    if (["profile", "login", "check", "logout"].includes(action))
      return (await auth(action)) || {};
    if (action === "overview" || action === "nowPlaying") {
      if (!session) await auth("profile");
      if (!session) return { offline: true };
      const userId = session.id;
      if (action === "nowPlaying")
        return require("./cast.cjs")(api, userId, {
          ip: p.ip,
          command: "status",
        });
      const fields = "Genres,Overview,RemoteTrailers";
      const [items, resume] = await Promise.all([
        api("/Items", {
          userId,
          recursive: true,
          includeItemTypes: "Movie,Episode",
          sortBy: "DateCreated",
          sortOrder: "Descending",
          fields,
          enableUserData: true,
          limit: 10,
        }).then((r) => r.json()),
        api("/UserItems/Resume", {
          userId,
          mediaTypes: "Video",
          limit: 8,
          fields,
        }).then((r) => r.json()),
      ]);
      return { items: items.Items.map(item), resume: resume.Items.map(item) };
    }
    const tmdbFile = path.join(app.getPath("userData"), "tmdb.bin");
    if (action === "tmdbSettings") {
      await shell.openExternal("https://www.themoviedb.org/settings/api");
      return {};
    }
    if (action === "tmdbRemove") {
      await fs.rm(tmdbFile, { force: true });
      return {};
    }
    if (action === "tmdbSave") {
      if (
        !safeStorage.isEncryptionAvailable() ||
        (process.platform === "linux" &&
          safeStorage.getSelectedStorageBackend() === "basic_text")
      )
        throw Error("Nem érhető el biztonságos kulcstároló.");
      if (
        typeof p.token !== "string" ||
        !/^[-A-Za-z0-9._]{20,4096}$/.test(p.token)
      )
        throw Error("Ellenőrizd a token formátumát.");
      await require("./tmdb.cjs")({}, p.token);
      await fs.writeFile(tmdbFile, safeStorage.encryptString(p.token), {
        mode: 0o600,
      });
      return {};
    }
    if (action === "discover") {
      let token;
      try {
        token = safeStorage.decryptString(await fs.readFile(tmdbFile));
      } catch (e) {
        if (e.code !== "ENOENT")
          return {
            configured: true,
            error: "A TMDB-kulcs nem olvasható. Mentsd el újra.",
          };
      }
      if (p.upcoming && !token) return { offline: true };
      const result = token
        ? await require("./tmdb.cjs")(p, token)
            .then((r) => ({ ...r, configured: true }))
            .catch((e) => ({ configured: true, error: e.message }))
        : await require("./discover.cjs")(p);
      if (result.error) return result;
      if (p.trailer) {
        if (!result.video)
          return { error: "Ehhez a címhez nincs elérhető előzetes." };
        await shell.openExternal(
          "https://www.youtube.com/watch?v=" + result.video,
        );
        return {};
      }
      return result;
    }
    if (action === "seriesInventory") {
      if (!session || !valid(p.id)) return {};
      const r = await (
        await api("/Shows/" + p.id + "/Episodes", {
          userId: session.id,
          isMissing: false,
          enableImages: false,
          fields: "MediaSources",
        })
      ).json();
      const available = [],
        episodeIds = {};
      for (const i of r.Items) {
        if (
          i.LocationType === "Virtual" ||
          i.IsMissing ||
          !Number.isInteger(i.IndexNumber)
        )
          continue;
        for (
          let n = i.IndexNumber;
          n <= Math.min(i.IndexNumber + 200, i.IndexNumberEnd ?? i.IndexNumber);
          n++
        ) {
          const key = i.ParentIndexNumber + ":" + n;
          available.push(key);
          episodeIds[key] = i.Id;
        }
      }
      return { available, episodeIds };
    }
    if (action === "wishlistNotify" || action === "releaseNotify") {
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
    if (action === "jetson") return await require("../jetson.cjs")();
    if (action === "discoverIds") {
      if (!session) await auth("profile");
      if (!session) return {};
      const ids = [],
        links = {};
      let startIndex = 0;
      while (true) {
        const r = await (
          await api("/Items", {
            userId: session.id,
            recursive: true,
            includeItemTypes: "Movie,Series",
            fields: "ProviderIds",
            enableImages: false,
            enableUserData: false,
            startIndex,
            limit: 500,
          })
        ).json();
        for (const i of r.Items)
          if (i.ProviderIds?.Tmdb) {
            const id =
              (i.Type === "Movie" ? "movie:" : "tv:") + i.ProviderIds.Tmdb;
            ids.push(id);
            links[id] = i.Id;
          }
        startIndex += r.Items.length;
        if (!r.Items.length || startIndex >= r.TotalRecordCount) break;
      }
      return { ids, links };
    }
    if (action === "storage")
      return await files.storage(await files.libraries(root));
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
      const { choices, sources } = await batch.collect(r.filePaths, directory);
      selection = sources;
      return { choices };
    }

    if (action === "preview" || action === "import") {
      if (moving) throw Error("Import folyamatban.");
      moving = true;
      try {
        const plans = await batch.prepare(
          p.rows,
          selection,
          await files.libraries(root),
        );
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
        const result = await batch.execute(plans, (n, total) => {
          progress(n - 1, total, path.basename(plans[n - 1].dest));
        });
        for (const key of result.finished) selection.delete(key);
        progress(result.finished.length, plans.length, "");
        const refreshed =
          result.finished.length &&
          session &&
          (await api("/Library/Refresh", {}, "POST")
            .then(() => true)
            .catch(() => false));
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
async function webosOnline(ip) {
  if (!session) await auth("profile");
  if (!session) return null;
  const sessions = await (
    await api("/Sessions", { controllableByUserId: session.id })
  ).json();
  return sessions.some(
    (s) =>
      s.Client === "Jellyfin for WebOS" &&
      s.IsActive !== false &&
      s.SupportsRemoteControl &&
      s.RemoteEndPoint?.replace(/^::ffff:/, "").split(":")[0] === ip,
  );
}
module.exports = { library, stream, webosOnline };
