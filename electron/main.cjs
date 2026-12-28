const { app, BrowserWindow } = require("electron");
const { protocol } = require("electron");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "hcvideo",
    privileges: {
      standard: true,
      secure: true,
      stream: true,
      supportFetchAPI: true,
    },
  },
]);
const { icon, createTray } = require("./tray/index.cjs");
const registerIpc = require("./ipc/index.cjs");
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
  : require("node:url").pathToFileURL(
      path.join(__dirname, "../dist/index.html"),
    ).href;
const test = !app.isPackaged && process.argv.includes("--smoke");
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
  closing = false;
function show() {
  if (win) {
    win.restore();
    win.show();
    win.focus();
  }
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
      protocol.handle("hcvideo", require("./media/library.cjs").stream);
      win = new BrowserWindow({
        backgroundColor: "#0b111b",
        width: 1080,
        height: 790,
        minWidth: 420,
        minHeight: 580,
        autoHideMenuBar: true,
        icon: icon(),
        webPreferences: {
          additionalArguments:
            !test &&
            require("node:fs").existsSync(
              path.join(app.getPath("userData"), "weather-ip-enabled"),
            )
              ? ["--weather-ip-fallback"]
              : [],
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
      const menu = createTray(show, stop);
      registerIpc(wc, url, menu, test);
      let lastRecovery = 0;
      wc.on("render-process-gone", (_, details) => {
        menu(false);
        if (
          !closing &&
          details.reason !== "clean-exit" &&
          Date.now() - lastRecovery > 30000
        ) {
          lastRecovery = Date.now();
          wc.reloadIgnoringCache();
        }
      });
      if (dev) wc.on("did-start-loading", () => menu(false));
      await win.loadURL(url);
      if (app.isPackaged && process.platform === "win32") {
        const { startUpdates } = require("./updates.cjs");
        startUpdates(
          require("electron-updater").autoUpdater,
          require("electron").dialog,
        ).catch(() => console.warn("A frissítés ellenőrzése sikertelen."));
      }
      if (test) {
        await require("../tests/electron.cjs")(win, show, stop);
        app.quit();
      }
    })
    .catch((e) => {
      console.error(e);
      app.exit(1);
    });
}
