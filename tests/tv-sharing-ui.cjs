const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(
    path.join(app.getPath("temp"), "hc-discovery-"),
  ),
);
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      width: 1080,
      height: 790,
      webPreferences: {
        preload: path.resolve("electron/preload.cjs"),
        backgroundThrottling: false,
      },
    });
    const run = (s) => w.webContents.executeJavaScript(s);
    const commands = [];
    ipcMain.handle("library", () => ({}));
    ipcMain.handle("tv", (_, a) =>
      a === "discover"
        ? { devices: [{ ip: "192.168.1.20", id: "tv", name: "Nappali tévé" }] }
        : {
            online: true,
            volume: 22,
            appId: "org.jellyfin.webos",
            apps: [],
            inputs: [1, 2, 3].map((i) => ({
              id: "HDMI_" + i,
              name: "HDMI " + i,
            })),
          },
    );
    ipcMain.handle("downloads", () => ({ offline: true }));
    ipcMain.handle("media", (_, action, ip) => {
      commands.push([action, ip]);
      return {};
    });
    ipcMain.handle("weather", () => ({}));
    ipcMain.on("state", () => {});
    await w.loadFile(path.resolve("dist/index.html"));
    await run('localStorage.lgSelected="tv"');
    await w.loadFile(path.resolve("dist/index.html"));
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    await run("document.querySelectorAll('aside nav button')[1].click()");
    for (let i = 0; i < 60; i++) {
      if (
        await run(
          "document.querySelector('fieldset[aria-label=Távirányító]')?.innerText.includes('HDMI 3')",
        )
      )
        break;
      await delay(50);
    }
    assert(
      await run(
        "document.querySelector('fieldset[aria-label=Távirányító]')?.innerText.includes('HDMI 3')",
      ),
    );
    for (const name of ["Videó", "Zene", "Kép"]) {
      await run(
        `document.querySelector('button[aria-label="${name} küldése"]').click()`,
      );
      await delay(80);
    }
    assert.deepEqual(
      commands.map((x) => x[0]),
      ["file-video", "file-audio", "file-image"],
    );
    assert(commands.every((x) => x[1] === "192.168.1.20"));
    for (const width of [1080, 800, 420, 1920]) {
      w.setContentSize(width, 790);
      await delay(200);
      assert(await run("document.documentElement.scrollWidth <= innerWidth"));
      if (process.env.HC_TV_PREVIEW && width === 1080)
        require("node:fs").writeFileSync(
          process.env.HC_TV_PREVIEW,
          (await w.webContents.capturePage()).resize({ width: 900 }).toJPEG(92),
        );
    }
    console.log("TV_SHARING_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
