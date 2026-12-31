const { app, utilityProcess } = require("electron");
const path = require("node:path");
const media = require("../media/jellyfin-client.cjs");
const { client } = require("../api-client.cjs");
let child,
  seq = 0;
const pending = new Map();
function start() {
  const entry = app.isPackaged
    ? path.join(process.resourcesPath, "devices/server.cjs")
    : path.resolve(__dirname, "../../../../services/devices/server.cjs");
  const worker = utilityProcess.fork(entry, [], {
    serviceName: "Home Control Devices",
    env: Object.fromEntries(
      ["SystemRoot", "PATH", "TEMP", "TMP", "HOME", "LANG"]
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k]]),
    ),
  });
  worker.on("message", async (msg) => {
    if (msg.lookup) {
      if (!["serverStatus", "webosOnline"].includes(msg.action)) return;
      const result = await media
        .request(msg.action, msg.input)
        .catch(() => ({}));
      if (worker === child) worker.postMessage({ lookup: msg.lookup, result });
    } else pending.get(msg.id)?.(msg.result);
  });
  worker.once("exit", () => {
    if (child !== worker) return;
    child = null;
    for (const done of pending.values())
      done({ error: "A Devices szolgáltatás leállt." });
  });
  return worker;
}
module.exports = async function tv(action, ip, mac, mediaUrl) {
  const payload = { action, ip, mac, mediaUrl };
  try {
    if (media.directImport())
      return await require("../paired-api.cjs")
        .required()
        .request("devices/tv", payload);
    if (client.configured)
      return await client.tv(await media.clientId(), payload);
    child ??= start();
    const id = ++seq;
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error("TV timeout"));
      }, 240000);
      const done = (value) => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(value);
      };
      pending.set(id, done);
      try {
        child.postMessage({ id, dir: app.getPath("userData"), payload });
      } catch {
        done({ error: "Nem sikerült elküldeni a TV-parancsot." });
      }
    });
  } catch {
    return {
      error:
        "A Devices szolgáltatás nem érhető el. Ellenőrizd a kapcsolatot és a beállításokat.",
    };
  }
};
