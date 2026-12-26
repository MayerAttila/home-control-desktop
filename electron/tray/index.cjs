const { app, Tray, Menu, nativeImage } = require("electron");
function icon() {
  const pixels = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 16, y - 15);
      if (
        Math.hypot(x - 16, y - Math.min(15, Math.max(7, y))) <= 5 ||
        (y >= 15 && d >= 8 && d <= 10) ||
        (y >= 12 &&
          y < 15 &&
          Math.abs(x - 16) >= 8 &&
          Math.abs(x - 16) <= 10) ||
        (y >= 24 && y <= 29 && Math.abs(x - 16) <= 1) ||
        (y >= 28 && y <= 30 && Math.abs(x - 16) <= 6)
      )
        pixels.writeUInt32LE(0xff32cdb2, 4 * (32 * y + x));
    }
  return nativeImage.createFromBitmap(pixels, { width: 32, height: 32 });
}
function createTray(show, stop) {
  let tray;
  function menu(active) {
    if (!tray) return;
    tray.setToolTip(
      "Hangvezérlés · " + (active ? "Mikrofon aktív" : "Kikapcsolva"),
    );
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Megnyitás", click: show },
        { label: "Mikrofon leállítása", enabled: active, click: stop },
        { label: "Kilépés", click: () => app.quit() },
      ]),
    );
  }
  try {
    tray = new Tray(icon());
    tray.on("click", show);
    menu(false);
  } catch (err) {
    console.error(err);
  }
  return menu;
}
module.exports = { icon, createTray };
