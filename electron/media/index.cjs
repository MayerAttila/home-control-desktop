const { dialog, shell, app } = require("electron");
const path = require("node:path");

const { share, types } = require("./server.cjs");
const control = require("../television/tv.cjs");
const { isIPv4 } = require("node:net");
function route(ip) {
  return new Promise((resolve, reject) => {
    const socket = require("node:dgram").createSocket("udp4");
    socket.once("error", (e) => {
      socket.close();
      reject(e);
    });
    socket.connect(3001, ip, () => {
      resolve(socket.address().address);
      socket.close();
    });
  });
}
module.exports = function media(wc, test) {
  let session,
    busy = false,
    generation = 0;
  function stop() {
    generation++;
    session?.stop();
    session = null;
  }
  wc.on("did-start-loading", stop);
  wc.on("render-process-gone", stop);
  app.on("before-quit", stop);
  return async (action, ip) => {
    if (action === "jellyfin") {
      if (test) return { message: "Jellyfin teszt" };
      try {
        await require("./jellyfin-client.cjs").open();
        return { message: "A Jellyfin megnyílt a böngészőben." };
      } catch {
        return {
          error:
            "A Jellyfin webes felülete nem érhető el. Ellenőrizd a szervercímet.",
        };
      }
    }
    if (action === "status") return session?.status() || { active: false };
    if (action === "stop") {
      stop();
      return { active: false, message: "A PC leállította a megosztást." };
    }
    if (action === "disconnect") {
      if (test) return { message: "A képernyőtükrözés leállt." };
      if (process.platform !== "win32")
        return { error: "A közvetlen leválasztás Windows alatt érhető el." };
      try {
        return await require("./disconnect.cjs").disconnect();
      } catch {
        return {
          error:
            "A közvetlen leválasztás sikertelen. Használd a Win + K panelt.",
        };
      }
    }
    if (test)
      return action === "screen"
        ? { message: "Tesztpanel" }
        : { error: "Tesztmód" };
    if (action === "screen") {
      if (process.platform !== "win32")
        return {
          error: "A vezeték nélküli kijelzőválasztó Windows alatt érhető el.",
        };
      try {
        await shell.openExternal(
          "ms-settings-connectabledevices:devicediscovery",
        );
        return {
          message:
            "A Windows paneljén válaszd ki a tévét. Ha nem jelent meg, nyomd meg a Win + K billentyűket.",
        };
      } catch {
        return {
          error:
            "A kijelzőválasztó megnyitásához nyomd meg a Win + K billentyűket.",
        };
      }
    }
    const kind =
      typeof action === "string" &&
      /^file-(video|audio|image)$/.exec(action)?.[1];
    if ((!kind && action !== "file") || busy || session?.status().active)
      return { error: "Már folyamatban van egy megosztás." };

    if (
      !isIPv4(ip) ||
      !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ||
      !(await control("paired", ip)).paired
    )
      return { error: "Előbb párosítsd a TV-t a TV oldalon." };
    busy = true;
    const current = ++generation;
    try {
      const { filePaths, canceled } = await dialog.showOpenDialog({
        title: "Média megosztása a tévével",
        properties: ["openFile"],
        filters: [
          {
            name: kind
              ? { video: "Videó", audio: "Zene", image: "Kép" }[kind]
              : "Videó, zene vagy kép",
            extensions: Object.keys(types).filter(
              (ext) => !kind || types[ext].startsWith(kind + "/"),
            ),
          },
        ],
      });
      if (canceled || generation !== current) return {};
      const file = filePaths[0];
      const stream = await share(file, await route(ip), ip);
      if (current !== generation) {
        stream.stop();
        return {};
      }
      session = stream;
      const reply = await control("openMedia", ip, "", stream.url);
      if (reply.error) {
        stream.stop();
        return reply;
      }
      return { ...stream.status(), name: path.basename(file) };
    } catch {
      stop();
      return {
        error:
          "Nem sikerült megosztani a fájlt. Ellenőrizd a formátumot és a hálózatot.",
      };
    } finally {
      busy = false;
    }
  };
};
