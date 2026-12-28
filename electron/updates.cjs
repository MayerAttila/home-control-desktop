// Only signed NSIS builds have a publisher identity in app-update.yml.
async function startUpdates(updater, dialog) {
  updater.logger = null;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  const config = await updater.configOnDisk.value;
  const publishers = [config.publisherName].flat();
  if (
    config.provider !== "github" ||
    config.owner !== "MayerAttila" ||
    config.repo !== "home-control" ||
    !publishers.length ||
    !publishers.every((n) => typeof n === "string" && n.trim())
  )
    return;
  const failed = () => console.warn("A frissítés nem érhető el.");
  updater.on("error", failed);
  updater.on("update-downloaded", async () => {
    try {
      const { response } = await dialog.showMessageBox({
        type: "info",
        title: "Home Control",
        message: "Elkészült a frissítés. Újraindítod az alkalmazást?",
        detail: "Az újraindítás megszakíthatja a folyamatban lévő importot.",
        buttons: ["Később", "Telepítés és újraindítás"],
        defaultId: 0,
        cancelId: 0,
      });
      if (response === 1) updater.quitAndInstall(false, true);
    } catch {
      failed();
    }
  });
  updater.autoDownload = true;
  const check = () => updater.checkForUpdates().catch(failed);
  setInterval(check, 6 * 3600000).unref();
  await check();
}
module.exports = { startUpdates };
