import { useEffect, useState } from "react";
import { FiHardDrive, FiUpload, FiRefreshCw } from "react-icons/fi";
import {
  button,
  input,
  request,
  size,
  type Choice,
  type Reply,
} from "./library";

export function Storage({ refresh }: { refresh: () => void }) {
  const [stats, show] = useState<Reply>({});
  const [choice, select] = useState<Choice>();
  const [dest, target] = useState("");
  const [busy, work] = useState(false);
  const [note, say] = useState("");
  const [expanded, expand] = useState(false);
  async function read() {
    show(await request("storage"));
  }
  useEffect(() => {
    void read();
  }, []);
  const folders = stats.folders || [];
  async function pick() {
    work(true);
    say("");
    const { choice, error } = await request("pick");
    if (error) say(error);
    if (choice) {
      select(choice);
      target(
        folders.find((f) => f.type === choice.type && !f.unavailable)
          ?.location || "",
      );
    }
    work(false);
  }
  async function move() {
    work(true);
    say("");
    const result = await request("import", { ...choice, location: dest });
    say(result.error || result.message || "");
    if (result.done) {
      select(undefined);
      void read();
      refresh();
    }
    work(false);
  }
  const folder = folders.find((f) => f.location === dest);
  const disk = stats.disks?.find((d) => dest.startsWith(d.drive));
  const insufficient = choice && disk && choice.bytes > disk.free;
  return (
    <section className="space-y-3 rounded-2xl border border-white/10 bg-[#151f2f] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          className="flex items-center gap-2 font-semibold"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <FiHardDrive className="text-teal-300" />
          Médiatár · {size(folders.reduce((sum, f) => sum + (f.bytes || 0), 0))}
        </button>
        <div className="flex gap-2">
          <button
            title="Tárhely frissítése"
            aria-label="Tárhely frissítése"
            className={button}
            onClick={read}
          >
            <FiRefreshCw />
          </button>
          <button
            id="library-import"
            className="flex items-center gap-2 rounded-xl bg-teal-300 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-200"
            onClick={pick}
            disabled={busy || !folders.length}
          >
            <FiUpload />
            Importálás
          </button>
        </div>
      </div>
      {stats.disks?.map((d) => (
        <div key={d.drive}>
          <div className="mb-2 flex flex-wrap justify-between gap-1 text-xs text-slate-300">
            <span>
              {d.drive} · {size(d.total)} összesen
            </span>
            <span>{size(d.free)} szabad</span>
          </div>
          <div
            className="flex h-2 overflow-hidden rounded-full bg-slate-700"
            title="Egyéb foglalt terület · médiatár · szabad hely"
          >
            <div
              className="bg-slate-500"
              style={{
                width:
                  Math.max(0, (100 * (d.total - d.free - d.used)) / d.total) +
                  "%",
              }}
            />
            <div
              className="bg-teal-300"
              style={{ width: (100 * d.used) / d.total + "%" }}
            />
          </div>
        </div>
      ))}
      {expanded &&
        folders.map((f) => (
          <div className="flex justify-between gap-2 text-sm" key={f.location}>
            <span className="min-w-0 break-all">
              {f.name} · {f.location}
            </span>
            <span className="shrink-0">
              {f.unavailable ? "Nem elérhető" : size(f.bytes || 0)}
            </span>
          </div>
        ))}
      {stats.error && <p className="text-sm text-amber-200">{stats.error}</p>}
      {choice && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void move();
          }}
        >
          <fieldset
            disabled={busy}
            className="space-y-3 border-t border-white/10 pt-3 text-sm"
          >
            <p className="break-all">
              {choice.file} · {size(choice.bytes)}
            </p>
            <div className="flex flex-wrap gap-2">
              <label className="grid min-w-0 flex-1 gap-1">
                Cím
                <input
                  className={input}
                  required
                  maxLength={160}
                  value={choice.title}
                  onChange={(e) => select({ ...choice, title: e.target.value })}
                />
              </label>
              <label className="grid max-w-full gap-1">
                Könyvtár
                <select
                  className={input}
                  required
                  value={dest}
                  onChange={(e) => target(e.target.value)}
                >
                  <option value="" disabled>
                    Válassz mappát
                  </option>
                  {folders
                    .filter(
                      (f) => (f.type === "music") === (choice.type === "music"),
                    )
                    .map((f) => (
                      <option
                        disabled={f.unavailable}
                        key={f.location}
                        value={f.location}
                      >
                        {f.name} · {f.location.split(/[\\/]/).pop()}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {folder?.type === "tvshows" && (
              <div className="flex gap-3">
                {(["season", "episode"] as const).map((k) => (
                  <label key={k}>
                    {k === "season" ? "Évad" : "Epizód"}{" "}
                    <input
                      className={input + " w-20"}
                      type="number"
                      required
                      min={k === "season" ? 0 : 1}
                      value={Number.isFinite(choice[k]) ? choice[k] : ""}
                      onChange={(e) =>
                        select({ ...choice, [k]: e.target.valueAsNumber })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            <p className="break-all text-slate-300">{dest}</p>
            {insufficient && (
              <p className="text-rose-300">
                Nincs elég szabad hely a másoláshoz.
              </p>
            )}
            <button disabled={!folder || !!insufficient} className={button}>
              {busy ? "Importálás folyamatban…" : "Áthelyezés ellenőrzése"}
            </button>{" "}
            <button
              className={button}
              type="button"
              onClick={() => select(undefined)}
            >
              Mégse
            </button>
          </fieldset>
        </form>
      )}
      {note && (
        <p role="status" className="text-sm text-teal-100">
          {note}
        </p>
      )}
    </section>
  );
}
