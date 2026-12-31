const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path");

async function sshStatus() {
  const ssh =
    process.platform === "win32"
      ? path.join(process.env.SystemRoot, "System32", "OpenSSH", "ssh.exe")
      : "ssh";
  try {
    const { stdout } = await promisify(execFile)(
      ssh,
      [
        "-nT",
        "-o",
        "BatchMode=yes",
        "-o",
        "StrictHostKeyChecking=yes",
        "-o",
        "ConnectTimeout=5",
        "jetson",
        "curl -q -fsS --noproxy '*' --retry 2 --retry-connrefused --retry-delay 1 --max-time 4 http://127.0.0.1:8765/status",
      ],
      { windowsHide: true, timeout: 11000, maxBuffer: 16384 },
    );
    return JSON.parse(stdout);
  } catch {
    throw Error(
      "A Jetson monitor nem válaszol. Ellenőrizd az SSH-kapcsolatot és a Monitor szolgáltatást.",
    );
  }
}

module.exports = async function jetson(
  api = require("./api-client.cjs").client,
  direct = false,
  readLocal = () => {
    const paired = require("./paired-api.cjs").paired();
    return paired ? paired.request("monitor/status") : sshStatus();
  },
) {
  try {
    if (!api.configured && !direct)
      return {
        error: "A Jetson nem érhető el. Állítsd be a Home Control API-t.",
      };
    const s = api.configured
      ? await api.request("monitor/status")
      : await readLocal();
    if (
      s.version !== 1 ||
      !Number.isFinite(s.uptime) ||
      !Number.isFinite(s.cpu) ||
      !Number.isFinite(s.memory) ||
      !Number.isFinite(s.total) ||
      !Number.isFinite(s.free)
    )
      throw Error();
    const remote = /^https:\/\/[a-z0-9.-]+\.ts\.net$/i.test(s.remote)
      ? String(s.remote)
      : "";
    return {
      server: {
        cpu: s.cpu,
        memory: s.memory,
        total: s.total,
        free: s.free,
        uptime: s.uptime,
        temp: Number.isFinite(s.temp) ? s.temp : null,
        gpu: Number.isFinite(s.gpu) ? s.gpu : null,
        services: [
          "Jellyfin",
          "qBittorrent",
          "Seerr",
          "Radarr",
          "Sonarr",
          "Prowlarr",
        ].map((name) => ({
          name,
          online: s.services?.[name] === true,
        })),
        remote,
        connected: s.connected === true,
      },
    };
  } catch (e) {
    return { error: e.message || "Érvénytelen Jetson állapot." };
  }
};
