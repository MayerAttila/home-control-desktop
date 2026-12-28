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
    let filtered = false,
      notify = 0;
    ipcMain.handle("downloads", () => ({ offline: true }));
    ipcMain.handle(
      "library",
      require("./personal-fixture.cjs")((_, a, p) => {
        switch (a) {
          case "discoverIds":
            return { ids: ["tv:1"], links: { "tv:1": "a".repeat(32) } };
          case "seriesInventory":
            return {
              available: ["1:1"],
              episodeIds: { "1:1": "b".repeat(32) },
            };
          case "playItem":
            return {
              film: {
                id: p.id,
                title: "Próba",
                position: 610000000,
                tracks: [{ index: 1, type: "Audio", label: "Magyar" }],
              },
            };
          case "wishlistNotify":
            notify++;
            return {};
          case "jetson":
            return {
              server: {
                cpu: 32,
                total: 0,
                free: 0,
                uptime: 160,
                memory: 32,
                services: [
                  { online: true },
                  { online: false },
                  { online: false },
                ],
              },
            };
          case "discover":
            if (p.options) return { filterOptions: [{ id: 2, name: "Dráma" }] };
            if (p.season != null)
              return {
                episodes: [
                  { n: 1, date: "2020-01-02", title: "Első" },
                  { n: 2, date: "2020-01-09", title: "Második" },
                  { n: 3, date: "2099-01-01", title: "Harmadik" },
                ],
              };
            if (p.detail)
              return {
                info: {
                  genres: ["Dráma"],
                  cast: [{ name: "Színész" }],
                  seasons: [{ n: 1, title: "Első évad", count: 3 }],
                  similar: [{ title: "Hasonló", id: "tv:5" }],
                },
              };
            if (p.filters?.genre === "2") filtered = true;
            return {
              configured: true,
              cards: [
                { title: "Próba", id: "tv:1", year: "2020", summary: "Teszt" },
              ],
            };
          default:
            return {};
        }
      }),
    );
    for (const a of ["tv", "media", "weather"]) ipcMain.handle(a, () => ({}));
    ipcMain.on("state", () => {});
    await w.loadFile(path.resolve("dist/index.html"));
    const wait = async (s) => {
      for (let i = 0; i < 80; i++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(s + " " + (await run("document.body.innerText.slice(-450)")));
    };
    const click = async (title) => {
      const el =
        'Array.from(document.querySelectorAll("button")).find(x=>x.offsetWidth&&x.innerText.trim()===' +
        JSON.stringify(title) +
        ")";
      await wait("!!" + el);
      await run(el + ".click()");
    };
    await click("Felfedezés");
    await click("Sorozatok");
    await wait("!!document.querySelector('option[value=\"2\"]')");
    await run(
      `{const el=document.querySelector('[aria-label="Műfaj"]');el.value="2";el.dispatchEvent(new Event('change',{bubbles:true}));}`,
    );
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(filtered);
    await click("Adatlap");
    await wait(
      'document.body.innerText.includes("Hiányzik") && document.body.innerText.includes("Színész") && document.body.innerText.includes("Harmadik")',
    );
    await run(
      "Array.from(document.querySelectorAll('summary')).find(x=>x.innerText.includes('Első')).click()",
    );
    await click("Lejátszás");
    await wait("!!document.querySelector('[aria-label=Kezdés]')");
    assert.ok(
      await run(
        "document.querySelector('[aria-label=Kezdés]').innerText.includes('01:01')",
      ),
    );
    await click("Tévén");
    await wait("!!document.querySelector('dialog[open]')");
    await run(
      "document.querySelector('[aria-label=\"Lejátszó bezárása\"]').click()",
    );
    await click("Listára");
    await wait('document.body.innerText.includes("Elérhető a Jellyfinben")');
    assert.equal(notify, 1);
    await click("Szerver");
    await wait('document.body.innerText.includes("Lemez nincs csatolva")');
    console.log("DISCOVERY_UI_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
