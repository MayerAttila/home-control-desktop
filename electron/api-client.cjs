// Main process only. The renderer never receives the address or credentials.
function create(env = process.env, fetcher = fetch) {
  const token = env.HC_API_TOKEN || "";
  const mode =
    env.HC_MODE ||
    (token || env.HC_API_URL || env.HC_MEDIA_TOKEN ? "remote" : "local");
  const configured = mode !== "local";

  let origin;
  try {
    const url = new URL(env.HC_API_URL || "http://127.0.0.1:8780");
    if (
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname))) &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    )
      if (mode === "remote") origin = url.origin;
  } catch {}
  const pending = new Map();
  async function send(path, body) {
    if (!origin || !/^[!-~]{32,256}$/.test(token))
      throw Error("Ellenőrizd a HC_API_URL címet és a HC_API_TOKEN kulcsot.");
    const binary = body instanceof ArrayBuffer;
    const adding = binary || (path === "media/downloads" && body !== undefined);
    const uncertain =
      "Nincs visszaigazolás. Ellenőrizd a Letöltések oldalt, mielőtt újra próbálod.";
    let response, data;
    try {
      response = await fetcher(origin + "/api/v1/" + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Authorization: "Bearer " + token,
          ...(body === undefined
            ? {}
            : {
                "Content-Type": binary
                  ? "application/octet-stream"
                  : "application/json",
              }),
        },
        redirect: "error",
        signal: AbortSignal.timeout(adding ? 95000 : 25000),
        body: binary ? body : JSON.stringify(body),
      });
      data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw Error();
    } catch {
      throw Error(
        adding
          ? uncertain
          : "A Home Control API nem érhető el. Ellenőrizd a kapcsolatot.",
      );
    }
    if (!response.ok) {
      if (response.status === 401)
        throw Error("A Home Control API-kulcs érvénytelen.");
      if (adding && response.status >= 500) throw Error(uncertain);
      throw Error(
        typeof data.error?.message === "string"
          ? data.error.message
          : "A Home Control API elutasította a kérést.",
      );
    }
    if (adding && data.accepted !== true) throw Error(uncertain);
    return data;
  }
  function request(path, body) {
    if (body !== undefined) return send(path, body);
    if (!pending.has(path))
      pending.set(
        path,
        send(path).finally(() => pending.delete(path)),
      );
    return pending.get(path);
  }
  function jellyfin(id, local = false) {
    if (!origin || !/^[!-~]{32,256}$/.test(token) || !/^[0-9a-f]{64}$/.test(id))
      throw Error("Hibás API-beállítás.");
    const root = origin + (local ? "" : "/api/v1") + "/media/";
    const headers = { Authorization: "Bearer " + token, "X-HC-Client": id };
    return {
      async call(action, input) {
        const response = await fetcher(root + "jellyfin", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ action, input }),
          redirect: "error",
          signal: AbortSignal.timeout(70000),
        });
        if (!response.ok)
          throw Error(
            response.status === 401
              ? "Hibás Home Control kulcs."
              : "A Jellyfin szolgáltatás nem érhető el.",
          );
        return response.json();
      },
      stream(path, range, signal) {
        return fetcher(root + "video" + path, {
          headers: { ...headers, ...(range ? { range } : {}) },
          redirect: "error",
          signal,
        });
      },
    };
  }
  async function tv(id, payload) {
    if (!origin || !/^[!-~]{32,256}$/.test(token) || !/^[a-f0-9]{64}$/.test(id))
      throw Error("Hibás API-beállítás.");
    const r = await fetcher(origin + "/api/v1/devices/tv", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "X-HC-Client": id,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(245000),
    });
    if (!r.ok) throw Error("A Devices szolgáltatás nem érhető el.");
    return r.json();
  }
  return { mode, configured, request, jellyfin, tv };
}
module.exports = { create, client: create() };
