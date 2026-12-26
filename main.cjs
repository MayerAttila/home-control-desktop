const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  nativeImage,
} = require("electron");
const path = require("node:path");
const dev =
  !app.isPackaged && process.env.HOME_VOICE_DEV === "1" && !!process.send;
if (dev) {
  app.setPath(
    "userData",
    path.join(app.getPath("appData"), "home-voice-control-desktop-dev"),
  );
  process.on("message", (msg) => {
    if (msg === "quit") app.quit();
  });
  process.on("disconnect", () => app.quit());
}
const port = Number(process.env.HOME_VOICE_PORT);
if (dev && (!Number.isInteger(port) || port < 1 || port > 65535)) {
  throw new Error("Érvénytelen fejlesztői port");
}
const url = dev
  ? `http://127.0.0.1:${port}/`
  : require("node:url").pathToFileURL(path.join(__dirname, "dist/index.html"))
      .href;
const test = process.argv.includes("--smoke");
if (test) {
  app.setPath(
    "userData",
    require("node:fs").mkdtempSync(
      path.join(app.getPath("temp"), "voice-test-"),
    ),
  );
  app.commandLine.appendSwitch("use-fake-device-for-media-stream");
}
let win,
  tray,
  closing = false;
function show() {
  if (win) {
    win.restore();
    win.show();
    win.focus();
  }
}
function icon() {
  const pixels = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 16, y - 15);
      if (
        Math.hypot(x - 16, y - Math.min(15, Math.max(7, y))) <= 5 ||
        (y >= 15 && d >= 8 && d <= 10) ||
        (y >= 12 &&
          y < 15 &&
          Math.abs(x - 16) >= 8 &&
          Math.abs(x - 16) <= 10) ||
        (y >= 24 && y <= 29 && Math.abs(x - 16) <= 1) ||
        (y >= 28 && y <= 30 && Math.abs(x - 16) <= 6)
      )
        pixels.writeUInt32LE(0xff32cdb2, 4 * (32 * y + x));
    }
  return nativeImage.createFromBitmap(pixels, { width: 32, height: 32 });
}
function menu(active) {
  if (!tray) return;
  tray.setToolTip(
    "Hangvezérlés · " + (active ? "Mikrofon aktív" : "Kikapcsolva"),
  );
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Megnyitás", click: show },
      { label: "Mikrofon leállítása", enabled: active, click: stop },
      { label: "Kilépés", click: () => app.quit() },
    ]),
  );
}
function stop() {
  win.webContents.send("stop");
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", show);
  app.on("before-quit", () => (closing = true));
  app
    .whenReady()
    .then(async () => {
      win = new BrowserWindow({
        width: 490,
        height: 620,
        minWidth: 420,
        minHeight: 580,
        autoHideMenuBar: true,
        icon: icon(),
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false,
        },
      });
      const wc = win.webContents;
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      wc.on("will-navigate", (e) => e.preventDefault());
      const allowed = (w, p) => w === wc && w.getURL() === url && p === "media";
      wc.session.setPermissionCheckHandler(
        (w, p, o, d) => allowed(w, p) && d.mediaType === "audio",
      );
      wc.session.setPermissionRequestHandler((w, p, cb, d) =>
        cb(allowed(w, p) && d.mediaTypes?.join() === "audio"),
      );
      win.on("close", (e) => {
        if (!closing) {
          e.preventDefault();
          win.hide();
        }
      });
      ipcMain.on("quit", (e) => {
        if (e.sender === wc) app.quit();
      });
      ipcMain.on("state", (e, v) => {
        if (e.sender === wc) menu(v === true);
      });
      wc.on("render-process-gone", () => menu(false));
      try {
        tray = new Tray(icon());
        tray.on("click", show);
        menu(false);
      } catch (err) {
        console.error(err);
      }
      if (dev) wc.on("did-start-loading", () => menu(false));
      await win.loadURL(url);
      if (test) {
        const run = (s) => wc.executeJavaScript(s);
        const check = require("node:assert/strict");
        const active = () =>
          run(
            "document.querySelector('button').innerText.includes('leállítása')",
          );
        check.equal(await active(), false);
        await run("document.querySelector('button').click()");
        for (let i = 0; i < 50 && !(await active()); i++)
          await new Promise((r) => setTimeout(r, 100));
        check.equal(await active(), true);
        win.close();
        check(!win.isVisible());
        show();
        check(await active());
        stop();
        await new Promise((r) => setTimeout(r, 300));
        check(!(await active()));
        console.log("Electron OK");
        app.quit();
      }
    })
    .catch((e) => {
      console.error(e);
      app.exit(1);
    });
}

