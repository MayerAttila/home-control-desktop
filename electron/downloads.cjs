const origin = "http://127.0.0.1:8080";
module.exports = (request = fetch) => {
  let cookie = "";
  async function api(path, body) {
    const response = await request(origin + "/api/v2/" + path, {
      method: body ? "POST" : "GET",
      body,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Origin: origin,
        Referer: origin + "/",
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
    if (response.status === 403) cookie = "";
    if (!response.ok)
      throw Error(
        "A qBittorrent elutasította a kérést. Ellenőrizd a kapcsolatot és a belépést.",
      );
    return response;
  }
  return async (action, input = {}) => {
    try {
      if (action === "logout") {
        try {
          if (cookie) await api("auth/logout", new URLSearchParams());
        } finally {
          cookie = "";
        }
        return { ok: true };
      }
      if (action === "login") {
        cookie = "";
        const { username, password } = input;
        if (!username || !password) throw Error("Hiányzó belépési adatok.");
        const res = await api(
          "auth/login",
          new URLSearchParams({ username, password }),
        );
        const sid = res.headers.get("set-cookie")?.match(/^SID=[^;\s]+/)?.[0];
        if (!sid) throw Error("Sikertelen bejelentkezés.");
        cookie = sid;
        return { ok: true };
      }
      if (!cookie) return { offline: true };
      if (action === "list") {
        const list = await (await api("torrents/info")).json();
        return {
          items: list.map(
            ({
              hash,
              name,
              state,
              progress,
              size,
              dlspeed,
              upspeed,
              save_path,
            }) => ({
              hash,
              name,
              state,
              progress,
              size,
              dlspeed,
              upspeed,
              save_path,
            }),
          ),
        };
      }
      if (action === "add") {
        const { bytes, folder } = input;
        if (
          !["movies", "series"].includes(folder) ||
          !(bytes instanceof ArrayBuffer) ||
          !bytes.byteLength ||
          bytes.byteLength > 10485760 ||
          new Uint8Array(bytes)[0] !== 100
        )
          throw Error("Érvénytelen torrentfájl.");
        const body = new FormData();
        body.append("torrents", new Blob([bytes]), "upload.torrent");
        body.append("savepath", "/data/" + folder);
        body.append("autoTMM", "false");
        const result = await (await api("torrents/add", body)).text();
        const report =
          result.trim() === "Ok." ? { success_count: 1 } : JSON.parse(result);
        if (!(report.success_count > 0 || report.pending_count > 0))
          throw Error("A szerver nem fogadta el a fájlt.");
      } else if (
        ["stop", "start"].includes(action) &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(input.hash)
      ) {
        await api(
          "torrents/" + action,
          new URLSearchParams({ hashes: input.hash }),
        );
      } else throw Error("Érvénytelen művelet.");
      return { ok: true };
    } catch (e) {
      return {
        offline: !cookie,
        error:
          e instanceof TypeError || e.name === "TimeoutError"
            ? "Nem érhető el a qBittorrent. Ellenőrizd az SSH-alagutat."
            : e.message,
      };
    }
  };
};
