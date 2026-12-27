const routes = {
  trending: "trending/all/day",
  movie: "movie/popular",
  tv: "tv/popular",
  soon: "movie/upcoming",
  seriesSoon: "discover/tv",
};
async function tmdb(
  { feed = "trending", query = "", trailer },
  token,
  fetcher = fetch,
) {
  if (!Object.hasOwn(routes, feed)) throw Error("Hibás lista.");
  let route = routes[feed];
  const params = new URLSearchParams({ language: "hu-HU" });
  if (trailer) {
    if (!/^(movie|tv):[1-9]\d{0,9}$/.test(trailer))
      throw Error("Hibás azonosító.");
    route = trailer.replace(":", "/") + "/videos";
    params.set("include_video_language", "hu,en");
  } else if (query.trim()) {
    route = "search/" + (["tv", "movie"].includes(feed) ? feed : "multi");
    params.set("query", query.trim().slice(0, 120));
    params.set("include_adult", "false");
  } else if (feed === "seriesSoon") {
    const now = Date.now();
    params.set("first_air_date.gte", new Date(now).toISOString().slice(0, 10));
    params.set(
      "first_air_date.lte",
      new Date(now + 90 * 86400000).toISOString().slice(0, 10),
    );
  } else if (feed === "soon") params.set("region", "HU");
  const headers = { Accept: "application/json" };
  if (/^[a-f0-9]{32}$/i.test(token)) params.set("api_key", token);
  else headers.Authorization = "Bearer " + token;
  const res = await fetcher(
    "https://api.themoviedb.org/3/" + route + "?" + params,
    { headers, redirect: "error", signal: AbortSignal.timeout(10000) },
  ).catch(() => {
    throw Error("A TMDB nem érhető el.");
  });
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "A TMDB elutasította a kulcsot."
        : "TMDB hiba (" + res.status + ").",
    );
  const { results } = await res.json();
  if (!Array.isArray(results)) throw Error("Hibás TMDB-válasz.");
  if (trailer) {
    const clips = results.filter(
      (v) =>
        v.site === "YouTube" &&
        v.type === "Trailer" &&
        /^[\w-]{11}$/.test(v.key),
    );
    return {
      video: (clips.find((v) => v.iso_639_1 === "hu") || clips[0])?.key,
    };
  }
  const cards = [];
  for (const x of results) {
    const kind = x.media_type ?? (x.title ? "movie" : "tv");
    if (
      !["tv", "movie"].includes(kind) ||
      !Number.isSafeInteger(x.id) ||
      !(x.title || x.name) ||
      x.adult
    )
      continue;
    cards.push({
      id: kind + ":" + x.id,
      title: x.title || x.name,
      year: (x.release_date || x.first_air_date || "").slice(0, 4),
      summary: x.overview || "",
      score: x.vote_average?.toFixed(1),
      poster: x.poster_path,
      landscape: x.backdrop_path,
    });
  }
  return { cards, source: "TMDB" };
}
module.exports = tmdb;
