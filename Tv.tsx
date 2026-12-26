import { useState, useEffect } from "react";
import {
  FiPower,
  FiMinus,
  FiPlus,
  FiVolumeX,
  FiVolume2,
  FiTv,
} from "react-icons/fi";
type Device = { id: string; ip: string; name: string; mac?: string };
type Result = {
  devices?: Device[];
  mac?: string;
  message?: string;
  error?: string;
};
declare global {
  interface Window {
    desktop: {
      tv: (action: string, ip: string, mac: string) => Promise<Result>;
    };
  }
}
const controls = [
  ["wake", "Bekapcsolás", FiPower],
  ["off", "Kikapcsolás", FiPower],
  ["down", "Halkítás", FiMinus],
  ["up", "Hangosítás", FiPlus],
  ["mute", "Némítás", FiVolumeX],
  ["sound", "Hang vissza", FiVolume2],
] as const;
function readSaved(): Device[] {
  try {
    if (localStorage.lgDevices) return JSON.parse(localStorage.lgDevices);
  } catch {}
  return localStorage.tvIp
    ? [
        {
          id: localStorage.tvIp,
          name: "LG webOS",
          ip: localStorage.tvIp,
          mac: localStorage.tvMac,
        },
      ]
    : [];
}
export default function Tv({ visible }: { visible: boolean }) {
  const [saved, setSaved] = useState(readSaved);
  const [found, setFound] = useState<Device[]>([]);
  const [id, setId] = useState(
    localStorage.lgSelected || localStorage.tvIp || "",
  );
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState<Result>({});
  const [scanning, setScanning] = useState(false);
  const devices = found
    .map((d) => ({
      ...d,
      mac: saved.find((s) => s.id === d.id || s.ip === d.ip)?.mac,
    }))
    .concat(
      saved
        .filter((s) => !found.some((d) => s.id === d.id || s.ip === d.ip))
        .map((s) => ({ ...s, mac: s.mac })),
    );
  const selected =
    devices.find((d) => d.id === id) ||
    devices.find((d) => d.ip === saved.find((s) => s.id === id)?.ip);
  async function refresh() {
    if (scanning || busy) return;
    setScanning(true);
    setResult({});
    try {
      const reply = await window.desktop.tv("discover", "", "");
      setFound(reply.devices || []);
    } catch {
      setResult({ error: "Nem sikerült elindítani a keresést." });
    } finally {
      setScanning(false);
    }
  }
  useEffect(() => {
    if (visible) void refresh();
  }, [visible]);
  async function send(action: string, device: Device | undefined = selected) {
    if (!device) return;
    setBusy(action);
    setResult({});
    try {
      const reply = await window.desktop.tv(
        action,
        device.ip,
        device.mac || "",
      );
      setResult(reply);
      if (reply.message) {
        const next = [
          { ...device, mac: reply.mac || device.mac },
          ...saved.filter((s) => s.id !== device.id && s.ip !== device.ip),
        ];
        setSaved(next);
        localStorage.lgDevices = JSON.stringify(next);
        setId(device.id);
        localStorage.lgSelected = device.id;
      }
    } catch {
      setResult({
        error: "A vezérlés nem érhető el. Indítsd újra az alkalmazást.",
      });
    } finally {
      setBusy("");
    }
  }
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
              if (device) void send("pair", device);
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
              disabled={!selected || (action === "wake" && !selected.mac)}
              onClick={() => send(action)}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-3.5 font-medium enabled:hover:border-teal-300 disabled:cursor-default disabled:opacity-40"
            >
              <Icon
                className={action === "off" ? "text-rose-300" : "text-teal-300"}
              />
              {label}
            </button>
          ))}
        </div>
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
              ? "Ébresztés…"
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
