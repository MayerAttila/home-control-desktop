// The paired laptop keeps its TLS credentials in the main process only.
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const { isIPv4 } = require("node:net");
const reads = new Set([
  "monitor/status",
  "media/targets",
  "media/transfers",
  "media/downloads",
]);
const writes = new Set([
  "identity",
  "household",
  "media/jellyfin",
  "media/catalog",
  "devices/tv",
  "media/releases/search",
  "media/downloads",
  "media/control",
  "media/transfers/control",
  "media/uploads/movies",
  "media/uploads/series",
  "media/acquisition/status",
  "media/acquisition/request",
  "media/import",
]);

function create(dir, vault) {
  if (!dir || !fs.existsSync(dir)) return null;
  const read = (name) => fs.readFileSync(path.join(dir, name), "utf8").trim();
  const agent = new https.Agent({
    keepAlive: true,
    maxSockets: 10,
    maxFreeSockets: 3,
    timeout: 30000,
  });
  let credentials,
    session,
    generation = 0;
  const file = path.join(dir, "remembered.bin");
  function forget() {
    if (vault) fs.rmSync(file, { force: true });
  }
  const restored = (async () => {
    if (!vault || !fs.existsSync(file)) return;
    try {
      const { result: value } = await vault.decryptStringAsync(
        fs.readFileSync(file),
      );
      if (/^[a-z0-9]{32}$/.test(value)) session = value;
    } catch {
      /* Require a fresh login when Windows cannot decrypt the session. */
    }
  })();
  async function remember(value, owner) {
    if (
      !(await vault?.isAsyncEncryptionAvailable()) ||
      (process.platform === "linux" &&
        vault.getSelectedStorageBackend?.() === "basic_text")
    )
      throw Error(
        "A titkosított tároló nem érhető el. Próbáld az Emlékezz rám nélkül.",
      );
    const temp = file + ".tmp";
    const sealed = await vault.encryptStringAsync(value);
    if (owner !== generation) return;
    fs.writeFileSync(temp, sealed, { mode: 0o600 });
    fs.renameSync(temp, file);
  }
  function clearSession() {
    generation++;
    session = undefined;
    require("./media/web-window.cjs").close();
    forget();
  }
  function send(route, method, data, headers, timeout, streamSignal) {
    return new Promise((resolve, reject) => {
      if (!credentials) {
        const hostname = read("host"),
          token = read("token");
        if (!isIPv4(hostname) || !/^[a-f0-9]{64}$/.test(token)) throw Error();
        credentials = {
          hostname,
          token,
          ca: read("server.crt"),
          cert: read("client.crt"),
          key: read("client.key"),
        };
      }
      const { token, ...tls } = credentials;
      const req = https.request(
        {
          ...tls,
          port: 8780,
          method,
          path: "/api/v1/" + route,
          agent,
          rejectUnauthorized: true,
          signal: streamSignal || AbortSignal.timeout(timeout),
          headers: {
            ...headers,
            ...(data ? { "Content-Length": data.length } : {}),
            ...(session ? { "X-HC-Session": session } : {}),
            Authorization: "Bearer " + token,
          },
        },
        (res) => {
          if (streamSignal) {
            const headers = new Headers();
            for (const key of [
              "content-type",
              "content-length",
              "content-range",
              "accept-ranges",
              "cache-control",
            ])
              if (res.headers[key]) headers.set(key, res.headers[key]);
            return resolve(
              new Response(require("node:stream").Readable.toWeb(res), {
                status: res.statusCode,
                headers,
              }),
            );
          }
          const parts = [];
          let size = 0;
          res.on("error", reject);
          res.on("data", (chunk) => {
            size += chunk.length;
            if (size > 16777216) res.destroy(Error());
            else parts.push(chunk);
          });
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              bytes: Buffer.concat(parts),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(data);
    });
  }
  async function request(route, body) {
    if (vault) await restored;
    const post = body !== undefined;
    if (!(post ? writes : reads).has(route))
      throw Error("Nem engedélyezett API-művelet.");
    const binary = body instanceof ArrayBuffer;
    if (binary !== route.startsWith("media/uploads/"))
      throw Error("Hibás feltöltés.");
    const add =
      post &&
      (binary ||
        route === "media/downloads" ||
        route === "media/acquisition/request");
    const op = route === "identity" ? body.op : null;
    const owner = op === "login" ? ++generation : generation;
    let result, status;
    try {
      const data = post
        ? binary
          ? Buffer.from(body)
          : Buffer.from(JSON.stringify(body))
        : undefined;
      const pending = send(
        route,
        post ? "POST" : "GET",
        data,
        post
          ? {
              "Content-Type": binary
                ? "application/octet-stream"
                : "application/json",
            }
          : {},
        ["login", "me", "logout"].includes(op)
          ? 12000
          : route === "media/import" && body.op === "finish"
            ? 1810000
            : route === "devices/tv"
              ? 245000
              : 95000,
      );
      // send has already captured the old token for server-side revocation.
      if (op === "logout") clearSession();
      const response = await pending;
      status = response.status;
      result = JSON.parse(response.bytes.toString());
      if (
        !result ||
        typeof result !== "object" ||
        Array.isArray(result) ||
        status >= 500
      )
        throw Error();
      if (
        status === 200 &&
        add &&
        !(route === "media/acquisition/request" ? result.ok : result.accepted)
      )
        throw Error();
    } catch {
      throw Error(
        add
          ? "Nincs visszaigazolás. Ellenőrizd a Letöltések oldalt, mielőtt újra próbálod."
          : "A Jetson HTTPS API nem érhető el. Ellenőrizd a kapcsolatot és a párosítást.",
      );
    }
    if (status !== 200)
      throw Error(
        (typeof result.error === "string"
          ? result.error
          : result.error?.message) || "A Jetson elutasította a kérést.",
      );
    if (route === "identity") {
      if (owner === generation) {
        if (op === "login" && result.session) {
          if (body.remember === true) await remember(result.session, owner);
          else forget();
          if (owner === generation) session = result.session;
        }
        if (op === "me" && !result.user && session) clearSession();
      }
      delete result.session;
    }
    return result;
  }
  return {
    configured: true,
    request,
    stream(path, range, signal) {
      if (!/^\/[0-9a-f]{32}(?:\?[^#\s]*)?$/i.test(path))
        throw Error("Hibás videócím.");
      return send(
        "media/video" + path,
        "GET",
        null,
        range ? { Range: range } : {},
        0,
        signal || new AbortController().signal,
      );
    },
    connect: () => require("./seerr-local.cjs")(send),
  };
}
let current;
function paired() {
  const root = process.env.LOCALAPPDATA;
  return (current ??= create(
    root && path.join(root, "HomeControl", "JetsonApi"),
    process.versions.electron ? require("electron").safeStorage : undefined,
  ));
}
function required() {
  return (
    paired() || {
      configured: true,
      request: async () => {
        throw Error("A Jetson HTTPS-párosítása hiányzik.");
      },
    }
  );
}
module.exports = { create, paired, required };
