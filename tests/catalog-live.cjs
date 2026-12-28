const { app } = require("electron");
const path = require("node:path");
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");
app.setPath(
  "userData",
  path.join(app.getPath("appData"), "home-voice-control-desktop-dev"),
);
app
  .whenReady()
  .then(async () => {
    if (
      process.env.HC_API_TOKEN ||
      process.env.HC_API_URL ||
      process.env.HC_MEDIA_TOKEN
    )
      throw Error("local mode required");
    const discover = require("../electron/media/catalog-client.cjs");
    const result = await discover("discover", {
      feed: "movie",
      query: "Big Buck Bunny",
    });
    if (!result.configured || !result.cards?.length)
      throw Error(result.error || "No live results");
    console.log("Local Media TMDB matches:", result.cards.length);
    const detail = await discover("discover", { detail: result.cards[0].id });
    if (!detail.info?.title) throw Error("Missing detail");
    console.log("Local Media detail OK");
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => app.exit(process.exitCode || 0));
