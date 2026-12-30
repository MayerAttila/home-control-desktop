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
    const film = {
      title: "Próba",
      id: "a".repeat(32),
      type: "Movie",
      genres: [],
      position: 660000000,
      progress: 35,
      tracks: [],
    };
    let command;
    ipcMain.handle(
      "library",
      require("./personal-fixture.cjs")((_, a, p) => {
        switch (a) {
          case "overview":
            return { items: [film], resume: [film] };
          case "nowPlaying":
            return {
              title: "Tévés próba",
              sessionId: "abcd",
              current: film.id,
              position: 660000000,
              duration: 1800000000,
            };
          case "cast":
            command = p;
            return {};
          case "discover":
            return {
              next: {
                title: "Premierepizód",
                date: "2099-01-01",
                episode: 2,
                season: 1,
              },
            };
          case "playItem":
            return { film };
          default:
            return {};
        }
      }),
    );
    ipcMain.handle("tv", (_, a) =>
      a === "discover"
        ? { devices: [{ ip: "192.168.1.20", id: "tv", name: "Nappali tévé" }] }
        : { online: true, volume: 22, appId: "org.jellyfin.webos" },
    );
    ipcMain.handle("downloads", () => ({ offline: true }));
    ipcMain.handle("media", () => ({}));
    ipcMain.handle("weather", () => ({}));
    ipcMain.on("state", () => {});
    await w.loadFile(path.resolve("dist/index.html"));
    await run(
      `localStorage.lgSelected="tv";localStorage.setItem("hc.discover.v1",JSON.stringify([{id:"tv:5",title:"Teszt sorozat"}]))`,
    );
    await w.loadFile(path.resolve("dist/index.html"));
    const wait = async (s) => {
      for (let n = 0; n < 60; n++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(
        s + " " + (await run("document.body.innerText.slice(0,480)")),
      );
    };
    await wait(
      `["Nézés folytatása","Legutóbb hozzáadva","Tévés próba","Premierepizód","Kapcsolódás a Jetsonhoz"].every(s=>document.body.innerText.includes(s))`,
    );
    await run(
      `document.querySelector('[aria-label="Szünet a tévén"]').click()`,
    );
    await wait(`!!document.querySelector('[aria-label="Folytatás a tévén"]')`);
    assert.equal(command.id, film.id);
    assert.equal(command.command, "PlayPause");
    await run(
      `[...document.querySelectorAll('button')].find(x=>x.innerText.includes('01:06')&&x.innerText.includes('Próba')).click()`,
    );
    await wait(
      `!!document.querySelector('dialog[open] [aria-label="Kezdés"]')`,
    );
    await run(
      `document.querySelector('dialog[open] [aria-label="Bezárás"]').click()`,
    );
    await run("document.querySelectorAll('aside nav button')[3].click()");
    await wait(`document.body.innerText.includes("Kipróbálás demóadatokkal")`);
    await run(
      `[...document.querySelectorAll("button")].find(x=>x.innerText.includes("Kipróbálás demóadatokkal")).click()`,
    );
    await run("document.querySelectorAll('aside nav button')[0].click()");
    await wait(
      `document.body.innerText.includes("64%") && document.body.innerText.includes("Demó")`,
    );
    for (const width of [1080, 420]) {
      w.setSize(width, 790);
      await new Promise((r) => setTimeout(r, 240));
      assert.ok(await run("document.documentElement.scrollWidth<=innerWidth"));
    }
    console.log("OVERVIEW_UI_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
