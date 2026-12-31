const path = require("node:path");
const fs = require("node:fs/promises");
const { app, safeStorage, shell, utilityProcess } = require("electron");
const { client } = require("../api-client.cjs");
let worker,
  sequence = 0;
const requests = new Map();

function local(input, token) {
  const seerrKey = process.env.SEERR_API_KEY;
  if (!token && !seerrKey)
    return Promise.resolve(input.upcoming ? { offline: true } : { demo: true });
  if (!worker) {
    const entry = app.isPackaged
      ? path.join(process.resourcesPath, "catalog/catalog.cjs")
      : path.resolve(
          __dirname,
          "../../../../services/media/catalog/catalog.cjs",
        );
    const child = utilityProcess.fork(entry, [], {
      serviceName: "Home Control Media",
      env: {
        ...Object.fromEntries(
          ["SystemRoot", "PATH", "TEMP", "TMP", "HOME", "LANG"]
            .filter((k) => process.env[k])
            .map((k) => [k, process.env[k]]),
        ),
      },
    });
    worker = child;
    child.on("message", ({ id, result }) => requests.get(id)?.(result));
    child.on("exit", () => {
      if (worker !== child) return;
      worker = undefined;
      for (const finish of requests.values())
        finish({
          error:
            "A helyi Media szolgáltatás leállt. Ellenőrizd a submodule-okat.",
        });
    });
  }
  return new Promise((resolve) => {
    const id = ++sequence;
    const timer = setTimeout(
      () => requests.get(id)?.({ error: "A katalógus nem válaszolt." }),
      24000,
    );
    requests.set(id, (result) => {
      clearTimeout(timer);
      requests.delete(id);
      resolve(result);
    });
    worker.postMessage({ id, input, token, seerrKey });
  });
}
module.exports = async function discovery(action, p = {}) {
  const api =
    !client.configured && require("./jellyfin-client.cjs").directImport()
      ? require("../paired-api.cjs").required()
      : client;
  const managed = api.configured;
  const file = path.join(app.getPath("userData"), "tmdb.bin");
  if (action !== "discover") {
    if (managed) return { error: "A katalógust a szerveren állíthatod be." };
    if (action === "tmdbSettings") {
      await shell.openExternal("https://www.themoviedb.org/settings/api");
      return {};
    }
    if (action === "tmdbRemove") {
      await fs.rm(file, { force: true });
      return {};
    }
    if (
      action !== "tmdbSave" ||
      typeof p.token !== "string" ||
      !/^[-A-Za-z0-9._]{20,4096}$/.test(p.token)
    )
      return { error: "Ellenőrizd a token formátumát." };
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === "linux" &&
        safeStorage.getSelectedStorageBackend() === "basic_text")
    )
      return { error: "Nem érhető el biztonságos kulcstároló." };
    const check = await local({}, p.token);
    if (!check.cards)
      return { error: check.error || "A kulcs nem ellenőrizhető." };
    await fs.writeFile(file, safeStorage.encryptString(p.token), {
      mode: 0o600,
    });
    return {};
  }
  let result;
  if (managed) {
    try {
      result = await api.request("media/catalog", p);
    } catch (e) {
      return { managed: true, error: e.message };
    }
  } else {
    let token;
    try {
      token = (await safeStorage.decryptStringAsync(await fs.readFile(file)))
        .result;
    } catch (e) {
      if (e.code !== "ENOENT")
        return {
          configured: true,
          error: "A TMDB-kulcs nem olvasható. Mentsd el újra.",
        };
    }
    result = await local(p, token);
  }
  if (p.trailer && !result.error) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(result.video || ""))
      return { error: "Ehhez a címhez nincs elérhető előzetes." };
    await shell.openExternal("https://www.youtube.com/watch?v=" + result.video);
    return {};
  }
  return { ...result, managed };
};
