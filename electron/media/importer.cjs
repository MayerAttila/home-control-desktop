const { app } = require("electron");
module.exports = require(
  app.isPackaged
    ? require("node:path").join(process.resourcesPath, "jellyfin/importer.cjs")
    : "../../../../services/media/jellyfin/importer.cjs",
);
