const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path"),
  assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(
    path.join(app.getPath("temp"), "hc-calendar-"),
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
    const date = new Date().toLocaleDateString("sv-SE");
    let notified = 0;
    ipcMain.handle(
      "library",
      require("./personal-fixture.cjs")((_, a, p) => {
        if (a === "releaseNotify") {
          notified++;
          return {};
        }
        if (a !== "discover") return {};
        if (p.season != null)
          return {
            episodes: [
              { date, n: 1, title: "Első" },
              { date, n: 2, title: "Második" },
            ],
          };
        if (!p.upcoming)
          return {
            info: {
              seasons: [{ n: 2, title: "Második évad", count: 2 }],
              genres: [],
              cast: [],
              similar: [],
            },
          };
        if (p.detail === "movie:1") return { premiere: date, local: true };
        return {
          next: { date, season: 2, episode: 1, title: "Első" },
          seasons: [{ n: 2, date }],
        };
      }),
    );
    for (const action of ["media", "tv", "weather"])
      ipcMain.handle(action, () => ({}));
    ipcMain.on("state", () => {});
    const wait = async (s) => {
      for (let i = 0; i < 60; i++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(s + " " + (await run("document.body.innerText.slice(-450)")));
    };
    const click = (label) =>
      run(
        `[...document.querySelectorAll("button")].find(b=>b.offsetWidth&&(b.innerText.trim()===${JSON.stringify(label)}||b.getAttribute("aria-label")===${JSON.stringify(label)})).click()`,
      );
    ipcMain.handle("downloads", () => ({ offline: true }));
    await w.loadFile(path.resolve("dist/index.html"));
    await run(
      `localStorage.setItem("hc.discover.v1",JSON.stringify([{id:"tv:5",title:"Sorozat"},{id:"movie:1",title:"Film"}])); `,
    );
    await w.loadFile(path.resolve("dist/index.html"));
    await wait('document.body.innerText.includes("Mai premierek")');
    assert.equal(
      await run('localStorage.getItem("hc.personal.migrated")'),
      "test",
    );
    assert.equal(
      await run('JSON.parse(localStorage.getItem("hc.discover.v1")).length'),
      2,
    );
    await click("Közelgő epizódok");
    await wait('document.body.innerText.includes("3 megjelenés")');
    assert.equal(notified, 1);
    await click("Filmek");
    await wait(
      'document.body.innerText.includes("Magyar mozibemutató") && document.body.innerText.includes("1 megjelenés")',
    );
    await click("Sorozatok");
    await wait('document.body.innerText.includes("2 megjelenés")');
    await click("Következő hónap");
    await wait('document.body.innerText.includes("0 megjelenés")');
    await click("Ma");
    await wait('document.body.innerText.includes("S2 E2 · Második")');
    await run(
      `[...document.querySelectorAll("button")].find(x=>x.offsetWidth&&x.innerText.includes("S2 E2 · Második")).click()`,
    );
    await wait(`document.querySelector('dialog[open] select')?.value==="2"`);
    await click("Adatlap bezárása");
    await click("Naptár frissítése");
    w.setSize(420, 790);
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(notified, 1);
    assert.ok(await run("document.documentElement.scrollWidth<=innerWidth"));
    console.log("CALENDAR_UI_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
