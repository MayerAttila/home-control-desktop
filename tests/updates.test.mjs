import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { startUpdates } from "../electron/updates.cjs";
test("no unsigned update, install only after confirmation", async () => {
  const config = {
    provider: "github",
    owner: "MayerAttila",
    repo: "home-control",
  };
  let checked = 0,
    installed = 0,
    response = 0;
  const updater = Object.assign(new EventEmitter(), {
    configOnDisk: { value: config },
    checkForUpdates: async () => checked++,
    quitAndInstall: () => installed++,
  });
  const dialog = { showMessageBox: async () => ({ response }) };
  await startUpdates(updater, dialog);
  assert.equal(checked, 0);
  config.publisherName = ["Test Publisher"];
  await startUpdates(updater, dialog);
  assert.equal(checked, 1);
  assert.equal(updater.autoInstallOnAppQuit, false);
  await updater.listeners("update-downloaded")[0]();
  assert.equal(installed, 0);
  response = 1;
  await updater.listeners("update-downloaded")[0]();
  assert.equal(installed, 1);
});
