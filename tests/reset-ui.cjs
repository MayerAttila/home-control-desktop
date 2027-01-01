const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { createResetServer } = require("../electron/reset-server.cjs");
const { once } = require("node:events");
const calls = [];
const server = createResetServer({
  async request(route, body) {
    calls.push([route, body]);
    return { ok: true };
  },
});
app
  .whenReady()
  .then(async () => {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port + "/reset";
    const win = new BrowserWindow({
      show: false,
      webPreferences: { backgroundThrottling: false, partition: "reset-test" },
    });
    const run = (s) => win.webContents.executeJavaScript(s);
    await win.loadURL(url + "#name=viewer&code=test-only");
    assert.equal(win.webContents.getURL(), url);
    assert.equal(calls.length, 0);
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers: {
            Origin: "https://example.org",
            "Content-Type": "application/json",
          },
          body: "{}",
        })
      ).status,
      403,
    );
    await run(
      "first.value='test-only-1';again.value='test-only-2';form.requestSubmit()",
    );
    assert.equal(calls.length, 0);
    await run("again.value=first.value;form.requestSubmit()");
    for (let i = 0; i < 30; i++) {
      if (await run("form.hidden")) break;
      await new Promise((r) => setTimeout(r, 60));
    }
    assert.deepEqual(calls, [
      [
        "identity",
        {
          op: "reset",
          name: "viewer",
          code: "test-only",
          password: "test-only-1",
        },
      ],
    ]);
    assert.ok(
      await run(
        "form.hidden && document.body.innerText.includes('Jelszó módosítva')",
      ),
    );
    console.log("RESET_UI_OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    app.exit(process.exitCode || 0);
  });
