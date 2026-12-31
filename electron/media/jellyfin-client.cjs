const { app, safeStorage, utilityProcess, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { client } = require("../api-client.cjs");
const managed =
  client.configured &&
  (!!process.env.HC_MODE || process.env.HC_JELLYFIN_MODE !== "local");
const random = () => randomBytes(32).toString("hex");
async function read(file) {
  try {
    return JSON.parse(
      (await safeStorage.decryptStringAsync(await fs.readFile(file))).result,
    );
  } catch (e) {
    if (e.code === "ENOENT") return;
    throw Error("A mentett Jellyfin-profil nem olvasható.");
  }
}
async function write(file, data) {
  if (
    !(await safeStorage.isAsyncEncryptionAvailable()) ||
    (process.platform === "linux" &&
      safeStorage.getSelectedStorageBackend() === "basic_text")
  )
    throw Error("A biztonságos tároló nem elérhető.");
  await fs.writeFile(
    file + ".tmp",
    await safeStorage.encryptStringAsync(JSON.stringify(data)),
    { mode: 0o600 },
  );
  await fs.rename(file + ".tmp", file);
}
let current;
let localSettings;
function settings() {
  return (localSettings ??= require("./jellyfin-settings.cjs")(
    app.getPath("userData"),
  ));
}
function externalLibrary() {
  return !managed && !!settings().serverUrl;
}
async function start() {
  const dir = app.getPath("userData");
  if (managed) {
    return client.jellyfin(await clientId());
  }
  if (directImport()) {
    const api = require("../paired-api.cjs").required();
    return {
      call: (action, input) => api.request("media/jellyfin", { action, input }),
      stream: api.stream,
    };
  }
  const { serverUrl, vault } = settings();
  const file = path.join(dir, vault);
  const initial = await read(file);
  const entry = app.isPackaged
    ? path.join(process.resourcesPath, "jellyfin/http.cjs")
    : path.resolve(__dirname, "../../../../services/media/jellyfin/http.cjs");
  const key = random(),
    id = random();
  const child = utilityProcess.fork(entry, [], {
    serviceName: "Home Control Jellyfin",
    env: Object.fromEntries(
      ["SystemRoot", "PATH", "TEMP", "TMP", "HOME", "LANG"]
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k]]),
    ),
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => child.kill(), 10000);
    child.once("exit", () => {
      clearTimeout(timer);
      current = null;
      reject(Error("A helyi Media szolgáltatás leállt."));
    });
    child.on("message", async (msg) => {
      if (msg.lookup) {
        let result;
        try {
          result = await require("./catalog-client.cjs")("discover", msg.query);
        } catch {
          result = { offline: true };
        }
        if (child.pid) child.postMessage({ lookup: msg.lookup, result });
      } else if (msg.port) {
        clearTimeout(timer);
        const origin = "http://127.0.0.1:" + msg.port;
        resolve(
          require("../api-client.cjs")
            .create({ HC_API_TOKEN: key, HC_API_URL: origin })
            .jellyfin(id, true),
        );
      } else if (msg.id) {
        const ok = await write(file, msg.value).then(
          () => true,
          () => false,
        );
        child.postMessage({ id: msg.id, ok });
      }
    });
    child.postMessage({
      initial,
      key,
      serverUrl,
      dir: path.join(dir, "media-state"),
    });
  });
}
function connect() {
  return (current ??= start().catch((e) => {
    current = null;
    throw e;
  }));
}
async function request(action, input = {}) {
  const api = await connect();
  return api.call(action, input);
}
async function stream(req) {
  const url = new URL(req.url);
  if (url.hostname !== "library" || !/^\/[0-9a-f]{32}$/i.test(url.pathname))
    return new Response(null, { status: 403 });
  try {
    return await (
      await connect()
    ).stream(url.pathname + url.search, req.headers.get("range"), req.signal);
  } catch {
    return new Response(null, { status: 502 });
  }
}
async function open(id, quickConnect = false) {
  const { online, url } = await request("serverStatus");
  if (!online || !/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(url))
    throw Error("A Jellyfin nem érhető el.");
  if (managed && ["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    throw Error("Állítsd be a Jellyfin böngészőcímét.");
  if (id && !/^[a-f0-9]{32}$/i.test(id)) throw Error("Hibás azonosító.");
  if (directImport() && !quickConnect) {
    await require("./web-window.cjs").open(url, id);
    return {};
  }
  await shell.openExternal(
    url +
      (quickConnect
        ? "/web/index.html#/quickconnect"
        : id
          ? "/web/#/details?id=" + id
          : "/web/index.html"),
  );
  return {};
}
let identity;
function clientId() {
  return (identity ??= loadId().catch((e) => {
    identity = null;
    throw e;
  }));
}
async function loadId() {
  const dir = app.getPath("userData");
  const file = path.join(dir, "jellyfin-client.bin");
  let id = await read(file);
  if (!id) {
    id = random();
    await write(file, id);
  }
  return id;
}
function directImport() {
  return externalLibrary() && settings().directImport === true;
}
module.exports = {
  clientId,
  request,
  stream,
  open,
  managed,
  externalLibrary,
  directImport,
};
