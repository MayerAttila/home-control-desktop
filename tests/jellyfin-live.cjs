const { app } = require("electron");
const path = require("node:path");
app.setPath(
  "userData",
  path.join(app.getPath("appData"), "home-voice-control-desktop-dev"),
);
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");
app
  .whenReady()
  .then(async () => {
    const j = require("../electron/media/jellyfin-client.cjs");
    if (j.managed) throw Error("Local test only");
    const profile = await j.request("profile");
    console.log("Linked profile:", Boolean(profile.name));
    const s = await j.request("serverStatus");
    if (!s.online) throw Error("Local Jellyfin offline");
    console.log("Server online");
    if (!profile.name) return;
    const r = await j.request("overview");
    if (!r.items) throw Error("Overview unavailable");
    console.log("Overview OK", r.items.length);
    const film = r.items.find((i) => ["Episode", "Movie"].includes(i.type));
    if (film) {
      const res = await j.stream(
        new Request("hcvideo://library/" + film.id, {
          headers: { Range: "bytes=0-31" },
        }),
      );
      console.log("Seek range", res.status, res.headers.get("content-length"));
      await res.body?.cancel();
      if (res.status !== 206) throw Error("Missing range support");
    }
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
