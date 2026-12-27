const { execFile } = require("node:child_process");
const run = require("node:util").promisify(execFile);
const { setTimeout: wait } = require("node:timers/promises");
const path = require("node:path");
const appId = "org.jellyfin.webos";

async function server(ip) {
  const socket = require("node:dgram").createSocket("udp4");
  let host;
  try {
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.connect(3001, ip, resolve);
    });
    host = socket.address().address;
  } finally {
    socket.close();
  }
  const url = "http://" + host + ":8096";
  const response = await fetch(url + "/System/Info/Public", {
    redirect: "error",
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok || (await response.json()).ProductName !== "Jellyfin Server")
    throw Error("offline");
  return { host, url };
}
function matches(output, host, ip) {
  return output.split("\n").some((line) => {
    const [protocol, local, remote, state] = line.trim().split(/\s+/);
    return (
      protocol === "TCP" &&
      local === host + ":8096" &&
      remote?.startsWith(ip + ":") &&
      state === "ESTABLISHED"
    );
  });
}
async function connected(host, ip) {
  const { stdout } = await run(
    path.join(process.env.SystemRoot, "System32", "netstat.exe"),
    ["-an", "-p", "tcp"],
    { windowsHide: true, timeout: 2500, maxBuffer: 4194304 },
  );
  return matches(stdout, host, ip);
}
async function reconnect(
  tv,
  ip,
  { lookup = server, active = connected, sleep = wait, explicit = false } = {},
) {
  let target;
  try {
    target = await lookup(ip);
  } catch {
    return {
      message: "A Jellyfin elindult, de a PC helyi szervere nem érhető el.",
    };
  }
  const { host, url } = target;
  const foreground = async () =>
    (
      await tv.request(
        "ssap://com.webos.applicationManager/getForegroundAppInfo",
      )
    ).appId === appId;
  const ok = { message: "A tévé kapcsolódik a helyi Jellyfin szerverhez." };
  const manual = {
    message: "A kapcsolatot nem sikerült ellenőrizni. Jellyfin szerver: " + url,
  };
  let widget, subscription;
  try {
    subscription = tv.subscribe(
      "ssap://com.webos.service.ime/registerRemoteKeyboard",
      (err, event) => {
        widget = err ? null : event?.currentWidget;
      },
    );
    for (let i = 0; i < (explicit ? 1 : 12); i++) {
      await sleep(1500);
      if (await active(host, ip)) return ok;
      if (i >= 2 && !(await foreground()))
        return { message: "A Jellyfin már nincs előtérben." };
      const allowed = () =>
        isUrl(widget) ||
        (explicit &&
          widget?.focus === true &&
          !widget.secure &&
          !widget.isPassword &&
          !/password|pin/i.test(widget.contentType));
      if (allowed() && (await foreground()) && allowed()) {
        await tv.request("ssap://com.webos.service.ime/insertText", {
          text: url,
          replace: true,
        });
        if ((await foreground()) && isUrl(widget))
          await tv.request("ssap://com.webos.service.ime/sendEnterKey");
        await sleep(3000);
        return (await active(host, ip))
          ? ok
          : {
              message:
                "Szervercím elküldve. Ha szükséges, válaszd a Connect gombot.",
            };
      }
    }
    return explicit
      ? {
          error:
            "Kattints a tévén a Jellyfin szervercímmezőjébe, majd próbáld újra.",
        }
      : manual;
  } catch {
    return manual;
  } finally {
    if (subscription) tv.unsubscribe(subscription);
  }
}
function isUrl(widget) {
  return (
    widget?.focus === true &&
    !widget.secure &&
    !widget.isPassword &&
    ["url", "uri"].includes(String(widget.contentType).toLowerCase())
  );
}
module.exports = { reconnect, matches, server, connected };
