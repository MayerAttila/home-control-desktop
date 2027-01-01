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
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    let user = null;
    let logins = 0,
      logouts = 0;
    let offline = false;
    ipcMain.handle("library", (_, action, p) => {
      if (action === "identity" && p.op === "logout") {
        logouts++;
        user = null;
        return offline ? { error: "offline" } : { ok: true };
      }
      if (action === "identity" && p.op === "login") {
        logins++;
        if (logins === 2) assert.equal(p.remember, true);
        if (logins === 1) return new Promise(() => {});
        user = { id: "1", role: "user", rights: { library: "read" } };
        return { user };
      }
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
      await until(test);
    }
    async function until(test) {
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
    await until("!!document.querySelector('form button[type=submit]:enabled')");
    await run("document.querySelector('#toggle-recovery').click()");
    await until(
      "!!document.querySelector('#manual-code') && !document.querySelector('input[type=password]')",
    );
    await run(`const username=document.querySelector('input[autocomplete=username]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(username,"viewer");
      username.dispatchEvent(new Event("input",{bubbles:true}));void 0`);
    await until("!!document.querySelector('form button[type=submit]:enabled')");
    await run(
      "document.querySelector('form button[type=submit]:enabled').click()",
    );
    await until("document.body.innerText.includes('levélszemét')");
    await run("document.querySelector('#manual-code').click()");
    await until(
      "!!document.querySelector('input[autocomplete=one-time-code]')",
    );
    await run("document.querySelector('#toggle-recovery').click()");
    await until("document.body.innerText.includes('Emlékezz rám')");
    await run("document.querySelector('input[type=checkbox]').click()");
    await run(`const originalTimer=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>originalTimer(fn,ms===15000?60:ms,...args);void 0`);
    const submit = () =>
      run(`for(const field of document.querySelectorAll("form input:not([type=checkbox])")){
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(field,"test-input");
      field.dispatchEvent(new Event("input",{bubbles:true}));
    }
    document.querySelector("form button[type=submit]").click()`);
    await submit();
    await until(
      "document.body.innerText.includes('időtúllépés') && !!document.querySelector('form button[type=submit]:enabled')",
    );
    await run("window.setTimeout=originalTimer;void 0");
    await submit();
    await until("document.body.innerText.includes('Próbafilm')");
    assert.equal(logins, 2);
    assert.equal(
      await run("document.querySelectorAll('aside nav button').length"),
      1,
    );
    assert.ok(await run("!document.querySelector('#library-import')"));
    const logout = () =>
      run(
        `document.querySelector('[aria-label="Kijelentkezés a Home Controlból"]').click()`,
      );
    const loggedOut =
      "!!document.querySelector('form button[type=submit]:enabled') && !document.querySelector('aside')";
    await run("localStorage.room='private';void 0");
    await logout();
    await until(loggedOut);
    assert.equal(logouts, 1);
    assert.ok(
      await run(
        "!localStorage.room && !sessionStorage.getItem('hc.activePage') && !document.body.innerText.includes('Próbafilm')",
      ),
    );
    await run(
      `window.setInterval=(fn,ms,...args)=>window.setTimeout(fn,ms===15000?400:ms,...args);void 0`,
    );
    await submit();
    await until("document.body.innerText.includes('Próbafilm')");
    user = null;
    await until(loggedOut);
    assert.equal(logouts, 1);
    user = { id: "2", role: "admin", rights: {} };
    await load("document.querySelectorAll('aside nav button').length===8");
    await run("document.querySelectorAll('aside nav button')[7].click()");
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(await run("document.body.innerText.includes('Új fiók')"));
    offline = true;
    await logout();
    await until(loggedOut);
    assert.equal(logouts, 2);
    assert.ok(await run("document.body.innerText.includes('nem igazolta')"));
    console.log("IDENTITY_UI_OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
