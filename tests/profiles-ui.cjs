const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(
    path.join(app.getPath("temp"), "hc-profile-test-"),
  ),
);
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      show: false,
      width: 1040,
      height: 840,
      webPreferences: {
        preload: path.resolve("electron/preload.cjs"),
        backgroundThrottling: false,
      },
    });
    const run = (script) => win.webContents.executeJavaScript(script);
    const profiles = [
      { name: "Anna", id: "a" },
      { name: "Bence", id: "b" },
    ];
    let active = "a";
    const personal = require("../../../services/media/jellyfin/personal.cjs")(
      app.getPath("userData"),
      async () => ({}),
    );
    ipcMain.handle("library", (_, action, p) => {
      if (action === "personal") return personal(active, p, async () => []);
      if (action === "jetson")
        return {
          server: { total: 100, free: active === "a" ? 5 : 80, services: [] },
        };
      if (action === "profile")
        return {
          managed: true,
          profiles,
          active,
          name: profiles.find((x) => x.id === active).name,
        };
      if (action === "selectProfile") {
        active = p.id;
        return {};
      }
      if (action === "login") return { code: "123456" };
      if (action === "browse")
        return {
          items: [
            { id: active, title: "Film " + active, genres: [], type: "Movie" },
          ],
        };
      return {};
    });
    for (const key of ["tv", "media", "weather", "downloads"])
      ipcMain.handle(key, () => ({ offline: true }));
    ipcMain.on("state", () => {});
    await win.loadFile(path.resolve("dist/index.html"));
    const wait = async (s) => {
      for (let i = 0; i < 80; i++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw Error(s);
    };
    await run("document.querySelectorAll('aside nav button')[2].click()");
    await wait("document.body.innerText.includes('Film a')");
    await run("document.querySelector('[aria-label=Profilváltás]').click()");
    await wait("document.body.innerText.includes('Ki nézi?')");
    const click = (label) =>
      run(
        `[...document.querySelectorAll('button')].find(x=>x.innerText.includes('${label}') && x.offsetWidth).click()`,
      );
    await click("Profil hozzáadása");
    await wait("document.body.innerText.includes('123456')");
    await click("Mégse");
    assert.equal(active, "a");
    await run("document.querySelector('[aria-label=Profilváltás]').click()");
    await click("Bence");
    await wait("document.body.innerText.includes('Film b')");
    assert.equal(active, "b");
    assert.ok(!(await run("document.body.innerText.includes('Film a')")));
    await run("document.querySelectorAll('aside nav button')[8].click()");
    await wait("!!document.querySelector('[aria-label=Égkék]:enabled')");
    await run("document.querySelector('[aria-label=Égkék]').click()");
    await wait("document.documentElement.dataset.accent === 'sky'");
    const switchTo = async (id, accent) => {
      await wait(
        "!!document.querySelector('[aria-label=Beállítások] label select:enabled')",
      );
      await run(
        `(()=>{const el=document.querySelector('[aria-label=Beállítások] label select');el.value='${id}';el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      );
      await wait(
        `document.documentElement.dataset.accent === '${accent}' && !!document.querySelector('[aria-label=Égkék]:enabled')`,
      );
      assert.equal(active, id);
    };
    await switchTo("a", "teal");
    await switchTo("b", "sky");
    const bell = "document.querySelector('button[aria-label=Értesítések]')";
    await wait("!" + bell + ".innerText.includes('1')");
    await switchTo("a", "teal");
    await wait(bell + ".innerText.includes('1')");
    await run(bell + ".click()");
    await wait("document.body.innerText.includes('Kevés a szabad hely')");
    await run(
      "document.querySelector('[aria-label=\"Mind olvasottnak jelölése\"]').click()",
    );
    await wait("!" + bell + ".innerText.includes('1')");
    assert.ok(
      await run("document.body.innerText.includes('Kevés a szabad hely')"),
    );
    console.log("PROFILE_UI_OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
