const { app, ipcMain } = require("electron");
module.exports = function registerIpc(wc, url, menu, test) {
  const win = require("electron").BrowserWindow.fromWebContents(wc);
  const api = require("../api-client.cjs").client;

  const paired =
    !test &&
    !api.configured &&
    require("../media/jellyfin-client.cjs").directImport();
  const local = paired ? require("../paired-api.cjs").required() : null;
  async function access(page, write = false) {
    if (!local) return true;
    const { user } = await local.request("identity", { op: "me" });
    return (
      user?.role === "admin" ||
      user?.rights?.[page] === "write" ||
      (!write && user?.rights?.[page] === "read")
    );
  }
  if (local) void require("../reset-server.cjs").start(local);
  const mediaBridge = require("../media-bridge.cjs")(local || api);
  const downloads = require("../downloads.cjs")(local || api);
  ipcMain.handle("downloads", (event, action, input) => {
    if (
      event.sender !== wc ||
      event.senderFrame !== wc.mainFrame ||
      wc.getURL() !== url
    )
      throw Error("Invalid sender");
    if (test) return { offline: true };
    if (action === "media") return mediaBridge(input);
    if (action === "seerr" && local?.connect) {
      return local
        .connect()
        .then((url) => require("electron").shell.openExternal(url))
        .then(() => ({ ok: true }))
        .catch(() => ({
          error:
            "A Seerr nem érhető el. Ellenőrizd a Jetson kapcsolatát és az 15055-ös helyi portot.",
        }));
    }
    return downloads(action, input).then((result) =>
      local?.connect ? { ...result, seerr: true } : result,
    );
  });
  const track = require("../media/import-status.cjs")(win, test);
  ipcMain.handle("library", async (event, action, payload) => {
    if (
      event.sender !== wc ||
      event.senderFrame !== wc.mainFrame ||
      wc.getURL() !== url
    )
      throw Error("Invalid sender");
    if (
      [
        "pick",
        "pickFolder",
        "preview",
        "import",
        "importProgress",
        "dismissImport",
      ].includes(action) &&
      !(await access("library", true))
    )
      return { error: "Nincs jogosultság." };
    if (action === "web" && !(await access("library")))
      return { error: "Nincs jogosultság." };
    if (
      local &&
      action === "identity" &&
      payload?.op === "emailRecovery" &&
      !(await require("../reset-server.cjs").start(local))
    )
      return {
        error: "A helyreállítási oldal nem indítható. A 15371-es port foglalt.",
      };
    return track(action, payload, (progress) =>
      test
        ? require("../../tests/library-fixture.cjs")(action, payload, progress)
        : require("../media/library.cjs").library(
            win,
            action,
            payload,
            progress,
          ),
    );
  });
  const media = require("../media/index.cjs")(wc, test);
  ipcMain.handle("weather", (event, action, input) => {
    if (
      event.sender !== wc ||
      event.senderFrame !== wc.mainFrame ||
      wc.getURL() !== url
    )
      throw Error("Invalid sender");
    if (test) {
      const place = { name: "Tesztváros", lat: 47, lon: 19 };
      return action === "search"
        ? [place]
        : action === "locate"
          ? { ...place, name: "Mintaváros" }
          : { temp: 17, day: true, code: 2, wind: 10, humidity: 60 };
    }
    return require("../weather.cjs")(action, input);
  });
  ipcMain.handle("media", async (event, action, ip) => {
    if (
      event.sender !== wc ||
      event.senderFrame !== wc.mainFrame ||
      wc.getURL() !== url
    )
      throw new Error("Invalid sender");
    if (
      !(await access(
        action === "jellyfin" ? "library" : "tv",
        action !== "jellyfin",
      ))
    )
      return { error: "Nincs jogosultság." };
    return media(action, ip);
  });
  let testPower = "on";
  ipcMain.handle("tv", (event, action, ip, mac) => {
    if (
      event.sender !== wc ||
      event.senderFrame !== wc.mainFrame ||
      wc.getURL() !== url
    )
      throw new Error("Invalid sender");
    if (test && typeof action === "object")
      return action.kind === "catalog"
        ? {
            online: true,
            power: testPower,
            volume: 23,
            inputs: [{ id: "HDMI_1", name: "HDMI 1" }],
            appId: "demo.player",
          }
        : { message: "OK" };
    if (test && (action === "off" || action === "wake")) {
      testPower = action === "off" ? "standby" : "on";
      return { message: "OK" };
    }
    if (test && action === "serverStatus") return { online: true };
    if (test && action === "status")
      return {
        online: true,
        power: testPower,
        paired: true,
        volume: 23,
        appId: "netflix",
      };
    if (test && action === "discover")
      return {
        devices: [{ ip: "192.168.1.50", id: "demo", name: "Teszt TV" }],
      };
    return require("../television/tv.cjs")(action, ip, mac);
  });
  ipcMain.on("quit", (e) => {
    if (e.sender === wc) app.quit();
  });
  ipcMain.on("state", (e, v) => {
    if (e.sender === wc) menu(v === true);
  });
};
