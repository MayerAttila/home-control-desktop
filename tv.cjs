const LG = require("lgtv2");
const { isIPv4 } = require("node:net");
const path = require("node:path");
const actions = {
  pair: ["audio/getVolume", "Párosítva. A tévé elérhető."],
  up: ["audio/volumeUp", "Hangerő növelve."],
  down: ["audio/volumeDown", "Hangerő csökkentve."],
  mute: ["audio/setMute", "Hang elnémítva.", { mute: true }],
  sound: ["audio/setMute", "Hang visszakapcsolva.", { mute: false }],
  off: ["system/turnOff", "Kikapcsolás elfogadva."],
};
let busy = false;
module.exports = async function control(dir, action, ip, mac, Client = LG) {
  if (action === "discover")
    return { devices: await require("./discovery.cjs").discover() };
  if (busy) return { error: "Várd meg az előző parancs végét." };
  if (
    typeof ip !== "string" ||
    !isIPv4(ip) ||
    !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
  )
    return { error: "Add meg a TV helyi IPv4-címét." };
  busy = true;
  let tv, timer;
  try {
    if (action === "wake") {
      if (
        typeof mac !== "string" ||
        !/^([\da-f]{2}[:-]){5}[\da-f]{2}$/i.test(mac)
      )
        return { error: "Az ébresztéshez add meg a TV MAC-címét." };
      await Client.wake(mac.replaceAll("-", ":"));
      return {
        message: "Ébresztőcsomag elküldve. A bekapcsolást a TV-n ellenőrizd.",
      };
    }
    if (typeof action !== "string" || !Object.hasOwn(actions, action))
      return { error: "Ismeretlen művelet." };
    const [uri, message, data = {}] = actions[action];
    tv = new Client({
      host: ip,
      secure: true,
      verifyCert: "tofu",
      keyFile: path.join(dir, "lg-" + ip),
      reconnect: false,
      learnMac: false,
      handshakeTimeout: 6000,
    });
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), 45000);
      tv.on("error", reject);
      tv.once("close", () => reject(new Error("closed")));
      tv.once("connect", () =>
        tv.request("ssap://" + uri, data).then(resolve, reject),
      );
    });
    if (action === "pair") {
      const info = await Promise.race([
        tv
          .request("ssap://com.webos.service.connectionmanager/getinfo")
          .catch(() => null),
        new Promise((resolve) => {
          clearTimeout(timer);
          timer = setTimeout(resolve, 3000);
        }),
      ]);
      const adapters = [info?.wiredInfo, info?.wifiInfo].filter(
        (a) =>
          a &&
          /^([\da-f]{2}[:-]){5}[\da-f]{2}$/i.test(a.macAddress) &&
          !/^00(:00){5}$/.test(a.macAddress),
      );
      const adapter =
        adapters.find((a) => a.ipAddress === ip) ||
        adapters.find((a) => a.state === "connected") ||
        adapters[0];
      return { message, mac: adapter?.macAddress };
    }
    return { message };
  } catch (e) {
    return {
      error:
        action === "wake"
          ? "Az ébresztőcsomag küldése sikertelen."
          : e.code === "ESSAP"
            ? "A TV elutasította a parancsot."
            : "Nincs visszaigazolás. Ellenőrizd az IP-címet, a hálózatot és a TV párosítási kérését.",
    };
  } finally {
    clearTimeout(timer);
    if (tv) void tv.disconnect().catch(() => {});
    busy = false;
  }
};
