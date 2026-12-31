const { app, safeStorage } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  https = require("node:https");
const { Readable } = require("node:stream");
const { EventEmitter } = require("node:events");
const assert = require("node:assert/strict");
const { create } = require("../electron/paired-api.cjs");
const dir = process.argv.at(-1);
assert.ok(path.basename(dir).startsWith("hc-remember-"));
app.setPath("userData", dir);
const token = "t".repeat(32);
const saved = path.join(dir, "remembered.bin");
const first = !fs.existsSync(saved);
app
  .whenReady()
  .then(async () => {
    for (const [key, value] of Object.entries({
      host: "127.0.0.1",
      token: "a".repeat(64),
      "server.crt": "test",
      "client.crt": "test",
      "client.key": "test",
    }))
      fs.writeFileSync(path.join(dir, key), value);
    https.request = (opts, cb) => {
      const req = new EventEmitter();
      req.end = (data) => {
        const { op } = JSON.parse(data);
        const user =
          opts.headers["X-HC-Session"] === token ? { id: "1" } : null;
        const res = Readable.from([
          Buffer.from(
            JSON.stringify(
              op === "login" ? { session: token, user: { id: "1" } } : { user },
            ),
          ),
        ]);
        res.statusCode = 200;
        cb(res);
      };
      return req;
    };
    const client = create(dir, safeStorage);
    const request = (op, remember) =>
      client.request("identity", { op, remember });
    if (first) {
      await request("login", false);
      assert.ok(!fs.existsSync(saved));
      await request("login", true);
      assert.ok(!fs.readFileSync(saved).includes(token));
      console.log("ENCRYPTED_OK");
    } else {
      assert.equal((await request("me")).user.id, "1");
      await request("logout");
      assert.ok(!fs.existsSync(saved));
      assert.equal((await request("me")).user, null);
      console.log("RESTORE_LOGOUT_OK");
    }
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.quit());
