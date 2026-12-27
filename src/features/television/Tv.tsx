import { SiJellyfin, SiNetflix } from "react-icons/si";
import { useTelevision } from "./useTelevision";
import {
  FiPower,
  FiMinus,
  FiPlus,
  FiVolumeX,
  FiVolume2,
  FiTv,
} from "react-icons/fi";
const controls = [
  ["wake", "Bekapcsolás", FiPower],
  ["off", "Kikapcsolás", FiPower],
  ["jellyfin", "Jellyfin", SiJellyfin],
  ["netflix", "Netflix", SiNetflix],
  ["down", "Halkítás", FiMinus],
  ["up", "Hangosítás", FiPlus],
  ["mute", "Némítás", FiVolumeX],
  ["sound", "Hang vissza", FiVolume2],
] as const;
export default function Tv({
  remote,
}: {
  remote: ReturnType<typeof useTelevision>;
}) {
  const {
    found,
    devices,
    selected,
    busy,
    result,
    scanning,
    refresh,
    send,
    setId,
  } = remote;
  return (
    <section className="mt-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
        <FiTv className="text-teal-300" />
        LG webOS
      </h2>
      <fieldset disabled={!!busy || scanning} className="space-y-3">
        <div className="rounded-2xl bg-slate-800 p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <label htmlFor="tv-list">Tévé kiválasztása</label>
            <button
              onClick={refresh}
              className="cursor-pointer font-semibold text-teal-300 hover:underline disabled:opacity-60"
            >
              {scanning ? "Keresés…" : "Újrakeresés"}
            </button>
          </div>
          <select
            id="tv-list"
            disabled={!devices.length}
            value={selected?.id || ""}
            className="w-full rounded-xl border border-slate-600 bg-slate-900 p-3 text-sm focus:outline-teal-300"
            onChange={(e) => {
              const device = devices.find((d) => d.id === e.target.value);
              setId(e.target.value);
              if (device && found.some((f) => f.id === device.id))
                void send("pair", device);
            }}
          >
            <option value="" disabled>
              {scanning
                ? "Tévék keresése…"
                : devices.length
                  ? "Válassz egy tévét"
                  : "Nem található LG tévé"}
            </option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.ip}
                {found.some((f) => f.id === d.id) ? "" : " (mentett)"}
              </option>
            ))}
          </select>
          {selected && (
            <button
              className="mt-3 w-full cursor-pointer rounded-xl bg-teal-300 py-2 font-semibold text-teal-950 hover:bg-teal-200"
              onClick={() => send("pair")}
            >
              Kapcsolat ellenőrzése
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {controls.map(([action, label, Icon]) => (
            <button
              key={action}
              disabled={!selected}
              onClick={() => send(action)}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-3.5 font-medium enabled:hover:border-teal-300 disabled:cursor-default disabled:opacity-40"
            >
              <Icon
                className={
                  action === "netflix"
                    ? "text-red-500"
                    : action === "jellyfin"
                      ? "text-violet-300"
                      : action === "off"
                        ? "text-rose-300"
                        : "text-teal-300"
                }
              />
              {busy === "wake" && action === "wake" ? "Ébresztés…" : label}
            </button>
          ))}
        </div>
        {selected && (
          <button
            className="w-full cursor-pointer rounded-xl border border-violet-400/40 py-2 text-sm text-violet-200 enabled:hover:bg-violet-400/10 disabled:opacity-50"
            onClick={() => send("jellyfinAddress")}
          >
            Jellyfin szervercím küldése a kijelölt mezőbe
          </button>
        )}
      </fieldset>
      <p
        role="status"
        className={
          result.error
            ? "mt-4 text-sm text-rose-300"
            : "mt-4 text-sm text-slate-300"
        }
      >
        {scanning
          ? "LG tévék keresése a helyi hálózaton…"
          : busy
            ? busy === "wake"
              ? "Ébresztés és állapotellenőrzés… Ez akár fél percig is tarthat."
              : busy === "jellyfinAddress"
                ? "Szervercím küldése…"
                : busy === "jellyfin"
                  ? "Jellyfin indítása és kapcsolat ellenőrzése… Ha a Connect képernyőt látod, kattints a szervercím mezőjébe."
                  : busy === "netflix"
                    ? "Netflix" +
                      " indítása… Szükség esetén a tévé is bekapcsol."
                    : "Kapcsolódás… Hagyd jóvá a kérést a tévén, ha megjelenik."
            : result.error ||
              result.message ||
              (!found.length
                ? "Kapcsold be a TV-t, ellenőrizd a közös hálózatot, majd indíts új keresést."
                : selected
                  ? "A mentett tévé vezérelhető a gombokkal."
                  : "Válassz egy tévét, majd hagyd jóvá a párosítást a képernyőjén.")}
      </p>
      {selected && !selected.mac && !busy && !scanning && (
        <p className="mt-2 text-xs text-amber-200">
          Az ébresztési cím még nem ismert. Bekapcsolt tévénél ellenőrizd a
          kapcsolatot.
        </p>
      )}
    </section>
  );
}
