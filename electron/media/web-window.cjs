const { BrowserWindow } = require("electron");
const { randomUUID } = require("node:crypto");
let windows = new Set(),
  generation = 0;
function close() {
  generation++;
  for (const w of windows) if (!w.isDestroyed()) w.destroy();
}
async function open(url, id) {
  const api = require("../paired-api.cjs").required();
  const before = generation;
  const auth = await api.request("identity", { op: "webSession" });
  if (!auth.access || !auth.profile || !auth.server)
    throw Error(auth.error || "Jellyfin kapcsolat szükséges.");
  const revoke = () =>
    fetch(url + "/Sessions/Logout", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization:
          'MediaBrowser Client="Home Control", Device="Desktop", DeviceId="' +
          auth.device +
          '", Version="1.0", Token="' +
          auth.access +
          '"',
      },
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  if (before !== generation) {
    void revoke();
    throw Error("Munkamenet lezárva.");
  }
  const win = new BrowserWindow({
    show: false,
    width: 1200,
    height: 800,
    title: "Jellyfin",
    autoHideMenuBar: true,
    webPreferences: {
      partition: "hc-" + randomUUID(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false,
    },
  });
  windows.add(win);
  win.once("closed", () => {
    windows.delete(win);
    void revoke();
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.session.setPermissionRequestHandler((_, __, cb) => cb(false));
  wc.on("will-navigate", (e, target) => {
    if (new URL(target).origin !== url) e.preventDefault();
  });
  try {
    await win.loadURL(url + "/System/Info/Public");
    if (new URL(wc.getURL()).origin !== url) throw Error("Eltérő cím.");
    const server = {
      Id: auth.server,
      UserId: auth.profile,
      AccessToken: auth.access,
      ManualAddress: url,
      LocalAddress: url,
      DateLastAccessed: Date.now(),
      LastConnectionMode: 0,
    };
    await wc.executeJavaScript(
      "localStorage.setItem('jellyfin_credentials'," +
        JSON.stringify(JSON.stringify({ Servers: [server] })) +
        ")",
    );
    await win.loadURL(
      url + "/web/index.html" + (id ? "#/details?id=" + id : ""),
    );
    if (before !== generation) throw Error("Munkamenet lezárva.");
    win.show();
  } catch (e) {
    if (!win.isDestroyed()) win.destroy();
    throw e;
  }
}
module.exports = { open, close };
