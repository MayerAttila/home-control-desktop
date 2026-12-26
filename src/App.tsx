import { Media } from "./features/media/Media";
import { useTelevision } from "./features/television/useTelevision";
import { useState } from "react";
import { FiPower } from "react-icons/fi";
import { desktop as api } from "./services/desktop";
import Tv from "./features/television/Tv";
import { RoomField } from "./features/settings/RoomField";
import { MicrophonePanel } from "./features/microphone/MicrophonePanel";
import { useMicrophone } from "./features/microphone/useMicrophone";
import { Tabs } from "./components/ui/Tabs";
export default function App() {
  const [tab, setTab] = useState(0);
  const remote = useTelevision({ visible: tab === 1 });
  const microphone = useMicrophone();
  const { active, stop } = microphone;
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
      <Tabs
        labels={["Mikrofon", "TV távirányító", "Média"]}
        index={tab}
        onChange={setTab}
      />
      <div hidden={tab !== 0}>
        <RoomField />
        <MicrophonePanel {...microphone} />
      </div>
      <div hidden={tab !== 1}>
        <Tv remote={remote} />
      </div>
      <div hidden={tab !== 2}>
        <Media selected={remote.selected} openTv={() => setTab(1)} />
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
