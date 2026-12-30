const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path"),
  assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(
    path.join(app.getPath("temp"), "hc-releases-"),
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
        backgroundThrottling: false,
        preload: path.resolve("electron/preload.cjs"),
      },
    });
    const run = (s) => w.webContents.executeJavaScript(s);
    const bridge = require("../electron/media-bridge.cjs")({
      configured: false,
    });
    const searches = [],
      requests = [];
    ipcMain.handle("downloads", (_, a, p) => {
      if (a === "list") return { offline: true };
      assert.equal(a, "media");
      if (p.action === "search") searches.push(p.input);
      return bridge(p);
    });
    ipcMain.handle("library", (_, a, p) => {
      if (a === "acquisitionStatus") return { acquisition: "new" };
      if (a === "acquisitionRequest") {
        requests.push(p);
        return { acquisition: "requested" };
      }
      if (a !== "discover") return {};
      if (p.season != null)
        return { episodes: [{ date: "2020-01-02", n: 1, title: "Első" }] };
      if (p.detail)
        return {
          info: {
            seasons: p.detail.startsWith("tv")
              ? [{ n: 2, title: "Második évad", count: 1 }]
              : [],
            genres: [],
            cast: [],
            similar: [],
          },
        };
      return {
        configured: true,
        cards: [
          { title: "Film próba", id: "movie:42", year: "2020" },
          { title: "Sorozat próba", id: "tv:42", year: "2023" },
        ],
      };
    });
    for (const action of ["media", "tv", "weather"])
      ipcMain.handle(action, () => ({}));
    ipcMain.on("state", () => {});
    const wait = async (s) => {
      for (let i = 0; i < 80; i++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(s + " " + (await run("document.body.innerText.slice(-600)")));
    };
    const click = async (label) => {
      const el = `[...document.querySelectorAll("button")].find(b=>b.offsetWidth&&(b.innerText.trim()===${JSON.stringify(label)}||b.getAttribute("aria-label")===${JSON.stringify(label)}))`;
      await wait("!!" + el);
      await run(el + ".click()");
    };
    await w.loadFile(path.resolve("dist/index.html"));
    await click("Felfedezés");
    await click("Adatlap");
    await wait('document.body.innerText.includes("Elérhető verziók")');
    assert.equal(searches.length, 0);
    await click("Automatikus beszerzés");
    await click("Mégse");
    assert.equal(requests.length, 0);
    await click("Elérhető verziók");
    await wait('document.body.innerText.includes("1080p")');
    await run(
      `[...document.querySelectorAll("dialog[open] button")].find(x=>x.innerText.includes("1080p")).click()`,
    );
    await click("Próbaletöltés");
    await click("Ugrás a letöltéshez");
    await wait('document.body.innerText.includes("Film próba.2020.1080p")');
    await click("Szüneteltetés");
    await click("Folytatás");
    await click("Felfedezés");
    await click("Sorozatok");
    await click("Adatlap");
    await click("Automatikus beszerzés");
    await click("Igény küldése");
    await wait('document.body.innerText.includes("A Seerr fogadta")');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].season, 2);
    assert.equal(requests[0].confirmed, true);
    await click("Igény bezárása");
    await click("Évadcsomagok");
    await click("Kiadások bezárása");
    await wait("!!document.querySelector('summary')");
    await run(
      `[...document.querySelectorAll("summary")].find(x=>x.innerText.includes("Első")).click()`,
    );
    await click("Elérhető verziók");
    await wait('document.body.innerText.includes("S02E01")');
    assert.equal(searches.length, 3);
    assert.equal(searches[1].episode, undefined);
    assert.equal(searches[2].episode, 1);
    console.log("RELEASE_UI_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
