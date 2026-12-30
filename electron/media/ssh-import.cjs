const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const path = require("node:path");
function channel() {
  const exe =
    process.platform === "win32"
      ? path.join(process.env.SystemRoot, "System32", "OpenSSH", "ssh.exe")
      : "ssh";
  const proc = spawn(
    exe,
    [
      "-T",
      "-o",
      "BatchMode=yes",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "ConnectTimeout=8",
      "-o",
      "ServerAliveInterval=15",
      "-o",
      "ServerAliveCountMax=3",
      "jetson",
      "node ~/.local/share/home-control/import/ssh-import.cjs",
    ],
    { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
  );
  const lines = createInterface({ input: proc.stdout, crlfDelay: Infinity });
  let current,
    closed = false;
  function fail() {
    closed = true;
    current?.reject(
      Error(
        "Megszakadt a Jetson SSH-kapcsolata. Ellenőrizd a HDD-t és a hálózatot.",
      ),
    );
    current = null;
  }
  proc.once("error", fail);
  proc.once("close", fail);
  proc.stdin.on("error", fail);
  lines.on("line", (line) => {
    try {
      current?.resolve(JSON.parse(line));
      current = null;
    } catch {
      fail();
      proc.kill();
    }
  });
  return {
    send(p) {
      return new Promise((resolve, reject) => {
        if (closed || current)
          return reject(Error("Nem elérhető a Jetson importálója."));
        const timer = setTimeout(
          () => {
            fail();
            proc.kill();
          },
          p.op === "finish" ? 1800000 : 60000,
        );
        current = {
          resolve: (v) => {
            clearTimeout(timer);
            resolve(v);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        };
        proc.stdin.write(JSON.stringify(p) + "\n");
      });
    },
    close() {
      proc.stdin.end();
    },
  };
}
module.exports = function direct(jellyfin, files, connect = channel) {
  let link;
  const adapter = {
    async request(action, p) {
      if (action !== "libraryUpload") return jellyfin.request(action, p);
      if (["preview", "begin", "finish"].includes(p.op)) {
        const access = await jellyfin.request("importAccess");
        if (!access?.allowed || access.owner !== p.owner)
          throw Error(access?.error || "Jellyfin-adminisztrátor szükséges.");
      }
      link ??= connect();
      return link.send(p);
    },
  };
  const transfer = require("./upload-client.cjs")(adapter, files);
  return async (...args) => {
    try {
      const result = await transfer.transfer(...args);
      if (result.finished?.length) {
        const refresh = await jellyfin.request("refresh").catch(() => null);
        if (!refresh?.ok) {
          result.message += " A Jellyfin beolvasását indítsd el kézzel.";
          result.retained = true;
        }
      }
      return result;
    } finally {
      link?.close();
      link = null;
    }
  };
};
