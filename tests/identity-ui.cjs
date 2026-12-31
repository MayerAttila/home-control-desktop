const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(path.join(app.getPath("temp"), "hc-iam-")),
);
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: path.resolve("electron/preload.cjs"),
        backgroundThrottling: false,
      },
    });
    const run = (script) => win.webContents.executeJavaScript(script);
    let user = null;
    ipcMain.handle("library", (_, action, p) => {
      if (action === "identity")
        return p.op === "me" ? { user } : { users: [], profiles: [] };
      if (action === "profile")
        return {
          managed: true,
          name: "Teszt",
          active: "a",
          profiles: [{ id: "a", name: "Teszt" }],
        };
      if (action === "browse")
        return {
          items: [{ id: "a", title: "Próbafilm", genres: [], type: "Movie" }],
        };
      return {};
    });
    for (const key of ["tv", "media", "weather", "downloads"])
      ipcMain.handle(key, () => ({ offline: true }));
    ipcMain.on("state", () => {});
    async function load(test) {
      await win.loadFile(path.resolve("dist/index.html"));
      for (let i = 0; i < 80; i++) {
        if (await run(test)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(test);
    }
    await load("!!document.querySelector('input[type=password]')");
    assert.equal(
      await run("document.querySelectorAll('aside nav button').length"),
      0,
    );
    user = { id: "1", role: "user", rights: { library: "read" } };
    await load("document.body.innerText.includes('Próbafilm')");
    assert.equal(
      await run("document.querySelectorAll('aside nav button').length"),
      1,
    );
    assert.ok(await run("!document.querySelector('#library-import')"));
    user = { id: "2", role: "admin", rights: {} };
    await load("document.querySelectorAll('aside nav button').length===8");
    await run("document.querySelectorAll('aside nav button')[7].click()");
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(await run("document.body.innerText.includes('Új fiók')"));
    console.log("IDENTITY_UI_OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
