const { randomUUID } = require("node:crypto");
const routes = {
  search: ["POST", "releases/search"],
  targets: ["GET", "targets"],
  add: ["POST", "downloads"],
  jobs: ["GET", "downloads"],
  control: ["POST", "control"],
};
module.exports = function bridge(
  token = process.env.HC_MEDIA_TOKEN,
  fetcher = fetch,
) {
  const offers = new Map(),
    jobs = new Map();
  function demo(action, input) {
    const now = Date.now();
    for (const [id, r] of offers) if (r.expires < now) offers.delete(id);
    if (action === "targets")
      return {
        targets: ["movies", "series"].map((id, i) => ({
          id,
          label: "HDD 1 › " + (i ? "Sorozatok" : "Filmek"),
          mounted: true,
          free: 740 * 2 ** 30,
        })),
      };
    if (action === "search") {
      const { id, title, year, season, episode } = input;
      const kind =
        season == null ? "film" : episode == null ? "évadcsomag" : "epizód";
      const key = [id, season, episode].join("-");
      const code =
        season == null
          ? year
          : "S" +
            String(season).padStart(2, "0") +
            (episode ? "E" + String(episode).padStart(2, "0") : "");
      return {
        releases: ["1080p.WEB-DL.HUN", "2160p.BluRay.MULTI", "720p.WEB"].map(
          (v, i) => {
            const job = key + "-" + i;
            const row = {
              id: randomUUID(),
              name: title + "." + code + "." + v + "-DEMO",
              size: [4, 18, 2][i] * 2 ** 30,
              seeders: [42, 12, null][i],
              running: jobs.has(job),
              kind,
            };
            offers.set(row.id, {
              row,
              job,
              expires: now + 600000,
              target: season == null ? "movies" : "series",
            });
            return row;
          },
        ),
      };
    }
    if (action === "add") {
      const r = offers.get(input.releaseId);
      if (!r || r.target !== input.targetId)
        return { error: "Lejárt a találat. Keress újra." };
      if (!jobs.has(r.job))
        jobs.set(r.job, {
          ...r.row,
          id: r.job,
          target: r.target,
          start: now,
          elapsed: 0,
          paused: false,
        });
      return { accepted: true, id: r.job };
    }
    if (action === "control") {
      const r = jobs.get(input.id);
      if (!r) return { error: "Nincs ilyen próba." };
      if (input.action === "stop" && !r.paused) {
        r.elapsed += now - r.start;
        r.paused = true;
      } else if (input.action === "start" && r.paused) {
        r.start = now;
        r.paused = false;
      } else if (input.action === "clear") jobs.delete(input.id);
      return {};
    }
    return {
      jobs: [...jobs.values()].reverse().map((r) => {
        const seconds = (r.elapsed + (r.paused ? 0 : now - r.start)) / 1000;
        const progress = Math.min(1, seconds / 35);
        const seed = Math.max(0, Math.floor(seconds - 35));
        return {
          ...r,
          progress,
          state: r.paused
            ? "stoppedDL"
            : progress === 1
              ? "uploading"
              : "downloading",
          stage:
            seconds >= 41 ? "ready" : progress === 1 ? "scanning" : "accepted",
          eta: Math.max(0, 35 - seconds),
          dlspeed: r.paused || progress === 1 ? 0 : r.size / 35,
          upspeed: r.paused || !seed ? 0 : 2097152,
          uploaded: seed * 2097152,
          ratio: (seed * 2097152) / r.size,
          seeding_time: seed,
        };
      }),
    };
  }
  return async ({ action, input = {} } = {}) => {
    if (!Object.hasOwn(routes, action)) return { error: "Ismeretlen művelet." };
    if (!token) return { ...demo(action, input), demo: true };
    const [method, path] = routes[action];
    try {
      const response = await fetcher("http://127.0.0.1:8787/media/" + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(
          action === "search" || action === "add" ? 65000 : 18000,
        ),
        body: method === "POST" ? JSON.stringify(input) : undefined,
      });
      const data = await response.json();
      if (!response.ok)
        return { error: data.error || "A Jetson elutasította a kérést." };
      return data;
    } catch {
      return {
        error:
          action === "add"
            ? "Nincs visszaigazolás. Ellenőrizd a Letöltések oldalt, mielőtt újra próbálod."
            : "A Jetson média API nem elérhető. Ellenőrizd az SSH-alagutat.",
      };
    }
  };
};
