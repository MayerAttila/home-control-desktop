import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { FiBell, FiX } from "react-icons/fi";
import { savedCards, type Card } from "../discover/catalog";
import { request } from "../media/library";

export function dayKey(date = new Date()) {
  return date.toLocaleDateString("sv-SE");
}
export function monthAt(key: string, offset = 0) {
  const [y, m] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1 + offset, 1, 12)).slice(0, 7);
}
type Air = { date: string; season: number; episode: number; title: string };
type Data = {
  error?: string;
  offline?: boolean;
  next?: Air | null;
  last?: Air | null;
  premiere?: string;
  local?: boolean;
  seasons?: { n: number; date?: string }[];
  episodes?: { date?: string; n: number; title: string }[];
};
export type Release = {
  key: string;
  date: string;
  card: Card;
  air?: Air;
  local?: boolean;
};
const cache = new Map<string, { time: number; result: Promise<Data> }>();
function fetchData(id: string, season?: number) {
  const key = id + ":" + season;
  const old = cache.get(key);
  if (old && Date.now() - old.time < 3600000) return old.result;
  const result: Promise<Data> = request(
    "discover",
    season == null ? { detail: id, upcoming: true } : { detail: id, season },
  );
  cache.set(key, { time: Date.now(), result });
  result.then((r) => {
    if ((r.error || r.offline) && cache.get(key)?.result === result)
      cache.delete(key);
  });
  return result;
}
type Model = {
  events: Release[];
  today: string;
  month: string;
  move: (m: string) => void;
  loading: boolean;
  note: string;
  refresh: () => void;
  enabled: boolean;
  toggle: () => void;
  count: number;
};
const Context = createContext<Model | null>(null);
export function useReleases() {
  return useContext(Context)!;
}
const pref = "hc.release-notifications";
export function Releases({
  children,
  open,
}: {
  children: ReactNode;
  open: () => void;
}) {
  const [today, date] = useState(() => dayKey()),
    [month, move] = useState(() => monthAt(dayKey()));
  const [events, set] = useState<Release[]>([]),
    [note, tell] = useState(""),
    [loading, wait] = useState(true),
    [version, reload] = useState(0);
  const [enabled, enable] = useState(
      () => localStorage.getItem(pref) !== "off",
    ),
    [notice, announce] = useState("");
  const [count, total] = useState(0);
  function refresh() {
    cache.clear();
    reload((n) => n + 1);
  }
  useEffect(() => {
    const change = () => reload((n) => n + 1);
    const tick = () => {
      const now = dayKey();
      if (now !== today) {
        if (month === monthAt(today)) move(monthAt(now));
        date(now);
        cache.clear();
      }
    };
    const clock = setInterval(tick, 60000),
      update = setInterval(change, 3600000);
    window.addEventListener("wishlist-change", change);
    window.addEventListener("tmdb-change", refresh);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(clock);
      clearInterval(update);
      window.removeEventListener("wishlist-change", change);
      window.removeEventListener("tmdb-change", refresh);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [today, month]);
  useEffect(() => {
    let active = true;
    const cards = savedCards().filter((c) =>
      /^(movie|tv):[1-9]\d{0,9}$/.test(c.id),
    );
    total(cards.length);
    wait(true);
    const collected = new Map<string, Release>();
    let offline = false,
      failed = 0;
    const queue = [...cards];
    async function worker() {
      while (active && queue.length && !offline) {
        const card = queue.shift()!;
        const data = await fetchData(card.id);
        if (!active) return;
        if (data.offline) {
          offline = true;
          return;
        }
        if (data.error) {
          failed++;
          continue;
        }
        if (data.premiere)
          collected.set(card.id, {
            key: card.id,
            date: data.premiere,
            card,
            local: data.local,
          });
        if (!card.id.startsWith("tv:")) continue;
        function add(air?: Air | null) {
          if (!air?.date) return;
          const key = card.id + ":" + air.season + ":" + air.episode;
          collected.set(key, { key, date: air.date, card, air });
        }
        add(data.next);
        add(data.last);
        const seasons = (data.seasons || [])
          .filter((s) => s.n > 0 && s.date)
          .sort((a, b) => a.date!.localeCompare(b.date!));
        const wanted = new Set<number>();
        for (const m of new Set([month, monthAt(today)])) {
          for (const [i, s] of seasons.entries()) {
            const start = s.date!.slice(0, 7),
              end = seasons[i + 1]?.date?.slice(0, 7);
            if (start <= m && (!end || end >= m)) wanted.add(s.n);
          }
          for (const air of [data.last, data.next])
            if (air?.date.startsWith(m)) wanted.add(air.season);
        }
        for (const n of wanted) {
          if (!active) return;
          const r = await fetchData(card.id, n);
          if (r.error) {
            failed++;
            continue;
          }
          for (const ep of r.episodes || [])
            if (ep.date)
              add({ season: n, episode: ep.n, title: ep.title, date: ep.date });
        }
      }
    }
    Promise.all([worker(), worker()]).then(() => {
      if (!active) return;
      const rows = [...collected.values()].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.card.title.localeCompare(b.card.title, "hu") ||
          (a.air?.episode || 0) - (b.air?.episode || 0),
      );
      set(rows);
      wait(false);
      tell(
        offline
          ? "A naptárhoz csatlakoztasd a TMDB-t a Felfedezés oldalon."
          : failed
            ? "Néhány megjelenési dátumot nem sikerült frissíteni."
            : "",
      );
    });
    return () => {
      active = false;
    };
  }, [month, version, today]);
  useEffect(() => {
    if (!enabled || loading) return;
    const key = "hc.notified." + today;
    let seen: string[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(parsed)) seen = parsed;
    } catch {}
    const fresh = events.filter(
      (e) => e.date === today && !seen.includes(e.key),
    );
    if (!fresh.length) return;
    const message =
      fresh
        .slice(0, 3)
        .map(
          (e) =>
            e.card.title +
            (e.air ? " · S" + e.air.season + " E" + e.air.episode : ""),
        )
        .join(", ") + (fresh.length > 3 ? " +" + (fresh.length - 3) : "");
    try {
      localStorage.setItem(
        key,
        JSON.stringify([...seen, ...fresh.map((e) => e.key)]),
      );
      for (const k of Object.keys(localStorage))
        if (k.startsWith("hc.notified.") && k !== key)
          localStorage.removeItem(k);
    } catch {}
    announce(message);
    void request("releaseNotify", { title: message });
  }, [events, enabled, loading, today]);
  function toggle() {
    localStorage.setItem(pref, enabled ? "off" : "on");
    enable(!enabled);
    announce("");
  }
  return (
    <Context.Provider
      value={{
        events,
        today,
        month,
        move,
        loading,
        note,
        refresh,
        enabled,
        toggle,
        count,
      }}
    >
      {notice && (
        <div className="mb-4 flex items-center gap-3 rounded-xl bg-teal-300/10 p-4 text-sm text-teal-200">
          <FiBell />
          <button
            className="min-w-0 flex-1 truncate text-left"
            onClick={() => {
              move(monthAt(today));
              open();
              announce("");
            }}
          >
            Mai premierek · {notice}
          </button>
          <button
            aria-label="Premierértesítés bezárása"
            onClick={() => announce("")}
          >
            <FiX />
          </button>
        </div>
      )}
      {children}
    </Context.Provider>
  );
}
