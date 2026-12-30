const { spawn } = require("node:child_process");
const path = require("node:path");
const ssh =
  process.platform === "win32"
    ? path.join(process.env.SystemRoot, "System32", "OpenSSH", "ssh.exe")
    : "ssh";
const opts = [
  "-T",
  "-o",
  "BatchMode=yes",
  "-o",
  "StrictHostKeyChecking=yes",
  "-o",
  "ConnectTimeout=6",
  "-o",
  "ServerAliveInterval=15",
  "-o",
  "ServerAliveCountMax=2",
];

function request(route, body) {
  // Local transfers are already listed by qBittorrent in Downloads.
  if (route === "media/downloads" && !body)
    return Promise.resolve({ jobs: [] });
  const search = route === "media/releases/search";
  return new Promise((resolve, reject) => {
    const child = spawn(
      ssh,
      [
        ...opts,
        "jetson",
        "python3 ~/.local/share/home-control/transfers/ssh_transfers.py",
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"], timeout: 90000 },
    );
    let data = "";
    const fail = () =>
      reject(
        Error(
          body && !search && route !== "media/acquisition/status"
            ? route === "media/acquisition/request"
              ? "Nincs visszaigazolás. Frissítsd az igény állapotát."
              : "Nincs visszaigazolás. Frissítsd a listát újabb próbálkozás előtt."
            : "A Jetson letöltéskezelője nem érhető el.",
        ),
      );
    child.on("error", fail);
    child.stdin.on("error", fail);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      data += chunk;
      if (data.length > 4194304) child.kill();
    });
    child.on("close", (code) => {
      if (code !== 0) return fail();
      try {
        const reply = JSON.parse(data);
        if (reply.error) return reject(Error(reply.error));
        if (search && !Array.isArray(reply.releases)) return fail();
        if (body && !search && !reply.accepted && !reply.ok) return fail();
        resolve(reply);
      } catch {
        fail();
      }
    });
    child.stdin.write(route + "\n");
    child.stdin.end(
      body instanceof ArrayBuffer ? Buffer.from(body) : JSON.stringify(body),
    );
  });
}

let tunnel;
const url = "http://127.0.0.1:15055";
function connect() {
  if (tunnel) return tunnel;
  tunnel = new Promise((resolve, reject) => {
    const child = spawn(
      ssh,
      [
        ...opts,
        "-o",
        "ExitOnForwardFailure=yes",
        "-L",
        "127.0.0.1:15055:127.0.0.1:5055",
        "jetson",
        "curl -q -fsS --max-time 5 http://127.0.0.1:5055/api/v1/status >/dev/null && echo ready && cat >/dev/null",
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
    const timer = setTimeout(() => child.kill(), 15000);
    const close = () => child.kill();
    const app = require("electron").app;
    app.once("before-quit", close);
    child.on("error", reject);
    child.once("close", () => {
      clearTimeout(timer);
      app.off("before-quit", close);
      tunnel = undefined;
      reject(Error("Seerr tunnel offline"));
    });
    child.stdout.once("data", () => {
      clearTimeout(timer);
      resolve(url);
    });
  });
  return tunnel;
}
module.exports = { configured: true, request, connect };
