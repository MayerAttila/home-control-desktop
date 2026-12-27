module.exports = async function jetson(fetcher = fetch) {
  try {
    const r = await fetcher("http://127.0.0.1:8765/status", {
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw Error();
    const s = await r.json();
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
        services: ["Jellyfin", "qBittorrent", "Seerr"].map((name) => ({
          name,
          online: s.services?.[name] === true,
        })),
        remote,
        connected: s.connected === true,
      },
    };
  } catch {
    return {
      error:
        "A Jetson nem érhető el. Ellenőrizd az SSH-alagutat és a felügyeleti szolgáltatást.",
    };
  }
};
