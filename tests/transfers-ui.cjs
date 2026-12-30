const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path"),
  assert = require("node:assert/strict");
app.setPath(
  "userData",
  require("node:fs").mkdtempSync(
    path.join(app.getPath("temp"), "hc-transfers-"),
  ),
);
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      width: 1080,
      height: 800,
      webPreferences: {
        backgroundThrottling: false,
        preload: path.resolve("electron/preload.cjs"),
      },
    });
    const run = (s) => w.webContents.executeJavaScript(s);
    const base = {
      name: "Example",
      hash: "a".repeat(40),
      state: "stalledUP",
      progress: 1,
      size: 1e9,
      dlspeed: 0,
      upspeed: 0,
      ratio: 0.0012,
      uploaded: 123456,
      seeding_time: 7500,
      save_path: "/data/downloads/home-control/series",
      trackers: [
        { host: "tracker.test", status: 2 },
        { host: "other.test", status: 4, dns: true },
      ],
      flow: {
        stage: "ready",
        total: 2,
        playable: [
          { season: 4, episode: 1, id: "1".repeat(32) },
          { season: 4, episode: 2, id: "2".repeat(32) },
        ],
      },
    };
    const failed = {
      ...base,
      name: "Missing",
      hash: "b".repeat(40),
      flow: { stage: "missing", retry: true },
    };
    let played, retry;
    ipcMain.handle("downloads", (_, a, p) => {
      if (a === "list") return { items: [base, failed] };
      if (p?.action === "control") {
        retry = p.input;
        return { error: "Tesztütközés" };
      }
      return { jobs: [] };
    });
    ipcMain.handle("library", (_, a, p) => {
      if (a === "playItem") {
        played = p.id;
        return { error: "Tesztprofil" };
      }
      return {};
    });
    for (const a of ["media", "tv", "weather"]) ipcMain.handle(a, () => ({}));
    ipcMain.on("state", () => {});
    async function wait(s) {
      for (let i = 0; i < 80; i++) {
        if (await run(s)) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(s + " " + (await run("document.body.innerText.slice(-600)")));
    }
    const click = async (label) => {
      const el = `[...document.querySelectorAll('button')].find(b=>b.offsetWidth&&b.innerText.trim()===${JSON.stringify(label)})`;
      await wait("!!" + el);
      await run(el + ".click()");
    };
    await w.loadFile(path.resolve("dist/index.html"));
    await click("Letöltések");
    await wait('document.body.innerText.includes("Jellyfin 2/2")');
    await click("Nézhető");
    await wait('!document.body.innerText.includes("Missing")');
    await run('document.querySelector("article details summary").click()');
    await wait('document.body.innerText.includes("DNS-hiba")');
    await run(
      'const el=document.querySelector("select[aria-label=\'Lejátszandó rész\']");el.selectedIndex=1;el.dispatchEvent(new Event("change",{bubbles:true}))',
    );
    await click("Lejátszás a tévén");
    await wait('document.body.innerText.includes("Tesztprofil")');
    assert.equal(played, "2".repeat(32));
    await click("Hiba");
    await click("Rendezés újra");
    await wait('document.body.innerText.includes("Tesztütközés")');
    assert.deepEqual(retry, { id: failed.hash, action: "refresh" });
    console.log("TRANSFER_UI_OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
