const { app } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
process.env.HC_MODE = "local";
const dir = fs.mkdtempSync(path.join(app.getPath("temp"), "hc-devices-"));
app.setPath("userData", dir);
app
  .whenReady()
  .then(async () => {
    const tv = require("../electron/television/tv.cjs");
    const ip = "192.168.1.50";
    assert.equal((await tv("paired", ip)).paired, false);
    fs.writeFileSync(path.join(dir, "lg-" + ip), "fixture");
    assert.equal((await tv("paired", ip)).paired, true);
    assert.ok((await tv("wake", "invalid")).error);
    console.log("Devices local IPC OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
