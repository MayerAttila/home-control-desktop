const { app, safeStorage } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const dir = require("node:fs").mkdtempSync(
  path.join(app.getPath("temp"), "hc-vault-test-"),
);
app.setPath("userData", dir);
process.env.HC_JELLYFIN_MODE = "local";
app
  .whenReady()
  .then(async () => {
    const file = path.join(dir, "jellyfin-session.bin");
    const legacy = {
      id: "test-user",
      name: "Anna",
      device: "test",
      token: "fixture-secret",
    };
    await fs.writeFile(
      file,
      await safeStorage.encryptStringAsync(JSON.stringify(legacy)),
    );
    const jf = require("../electron/media/jellyfin-client.cjs");
    const profile = await jf.request("profile");
    assert.equal(profile.name, "Anna");
    assert.ok(!JSON.stringify(profile).includes(legacy.token));
    const result = await jf.request("selectProfile", { id: legacy.id });
    assert.equal(result.active, legacy.id);
    const bytes = await fs.readFile(file);
    assert.ok(!bytes.includes(legacy.token));
    const saved = JSON.parse(
      (await safeStorage.decryptStringAsync(bytes)).result,
    );
    assert.deepEqual(saved.profiles, [legacy]);
    console.log("ENCRYPTED_PROFILE_OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
