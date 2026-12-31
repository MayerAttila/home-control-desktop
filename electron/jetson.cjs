module.exports = async function jetson(
  api = require("./api-client.cjs").client,
  direct = false,
  readLocal = () =>
    require("./paired-api.cjs").required().request("monitor/status"),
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
