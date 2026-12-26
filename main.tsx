import Tv from "./Tv";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FiMic, FiMicOff, FiPower } from "react-icons/fi";
import { Microphone } from "./microphone";
import "./style.css";
const api = (
  window as Window &
    typeof globalThis & {
      desktop: {
        quit(): void;
        state(v: boolean): void;
        onStop(fn: () => void): void;
      };
    }
).desktop;
const mic = new Microphone();
function App() {
  const [tv, setTv] = useState(false);
  const [room, setRoom] = useState(localStorage.room || "");
  const [id, setId] = useState(localStorage.input || "");
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(0);
  const [error, setError] = useState("");
  function stop() {
    mic.stop();
    setActive(false);
    setBusy(false);
    setValue(0);
    api.state(false);
  }
  async function refresh() {
    const all = await navigator.mediaDevices.enumerateDevices();
    setInputs(all.filter((d) => d.kind === "audioinput" && d.deviceId));
  }
  useEffect(() => {
    void refresh();
    navigator.mediaDevices.ondevicechange = refresh;
    api.onStop(stop);
    window.addEventListener("pagehide", stop);
  }, []);
  async function start() {
    setBusy(true);
    setError("");
    if (
      await mic.start(id, setValue, (msg) => {
        stop();
        setError(msg);
      })
    ) {
      setActive(true);
      api.state(true);
      void refresh();
    }
    setBusy(false);
  }
  return (
    <main className="mx-auto max-w-[560px] p-7 text-[15px]">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Otthon</h1>
        <strong
          className={`rounded-full bg-slate-800 px-3 py-1.5 text-xs ${active ? "text-teal-300" : "text-slate-300"}`}
        >
          {active ? "● Mikrofon aktív" : "Mikrofon ki"}
        </strong>
      </header>
      <nav className="mt-5 flex rounded-xl bg-slate-800 p-1">
        {["Mikrofon", "TV távirányító"].map((label, i) => (
          <button
            key={label}
            aria-pressed={tv === !!i}
            onClick={() => setTv(!!i)}
            className="flex-1 cursor-pointer rounded-lg py-2 text-sm font-semibold text-slate-400 aria-pressed:bg-slate-700 aria-pressed:text-teal-300"
          >
            {label}
          </button>
        ))}
      </nav>
      <div hidden={tv}>
        <label className="my-6 block text-slate-300">
          Helyiség vagy gép neve
          <input
            className="mt-2 block w-full rounded-xl border border-slate-600 bg-slate-800 p-3 text-white focus:outline-teal-300 disabled:opacity-60"
            placeholder="Pl. Nappali"
            value={room}
            onChange={(e) => setRoom((localStorage.room = e.target.value))}
          />
        </label>
        <label className="my-6 block text-slate-300">
          Mikrofon
          <select
            className="mt-2 block w-full rounded-xl border border-slate-600 bg-slate-800 p-3 text-white focus:outline-teal-300 disabled:opacity-60"
            disabled={active || busy}
            value={id}
            onChange={(e) => setId((localStorage.input = e.target.value))}
          >
            <option value="">Rendszer alapértelmezése</option>
            {id && !inputs.some((d) => d.deviceId === id) && (
              <option value={id}>Mentett bemenet</option>
            )}
            {inputs.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Mikrofon " + (i + 1)}
              </option>
            ))}
          </select>
        </label>
        <section className="mb-5 text-slate-300">
          <header className="flex items-center justify-between">
            Jelszint <b className="text-teal-300 tabular-nums">{value}%</b>
          </header>
          <progress
            className="mt-3 h-2.5 w-full accent-teal-300"
            max="100"
            value={value}
          />
        </section>
        <button
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl p-3 font-semibold [&_svg]:size-5 bg-teal-300 text-teal-950 hover:bg-teal-200 disabled:opacity-60"
          id="mic"
          disabled={busy}
          onClick={active ? stop : start}
        >
          {active ? <FiMicOff /> : <FiMic />}
          {busy
            ? "Indítás…"
            : active
              ? "Mikrofon leállítása"
              : "Mikrofon bekapcsolása"}
        </button>
        <p
          className={
            error ? "my-4 text-sm text-rose-300" : "my-4 text-sm text-slate-400"
          }
          role="status"
        >
          {error ||
            "A jelszint mérése helyben történik. Az ablak bezárásakor a mérés a háttérben folytatódik."}
        </p>
      </div>
      <div hidden={!tv}>
        <Tv visible={tv} />
      </div>
      <button
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl p-3 font-semibold [&_svg]:size-5 text-slate-300 hover:bg-slate-800"
        onClick={() => {
          stop();
          api.quit();
        }}
      >
        <FiPower />
        Kilépés
      </button>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
