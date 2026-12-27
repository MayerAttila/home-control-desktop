import { useState, useEffect } from "react";
import { FiBell, FiX } from "react-icons/fi";
import { savedCards } from "./catalog";
import { request } from "../media/library";
const key = "hc.wishlist.seen";
function previous(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}
export function Wishlist({ open }: { open: () => void }) {
  const [notice, set] = useState("");
  useEffect(() => {
    let active = true,
      pending = false,
      again = false;
    async function check() {
      if (!active) return;
      if (pending) {
        again = true;
        return;
      }
      if (!savedCards().length) {
        localStorage.removeItem(key);
        set("");
        return;
      }
      pending = true;
      const r: { ids?: string[]; error?: string } =
        await request("discoverIds");
      pending = false;
      if (!active) return;
      if (again) {
        again = false;
        void check();
        return;
      }
      if (!r.ids) return;
      const available = new Set(r.ids),
        old = new Set(previous());
      const now = savedCards().filter((c) => available.has(c.id));
      const fresh = now.filter((c) => !old.has(c.id));
      try {
        localStorage.setItem(key, JSON.stringify(now.map((c) => c.id)));
      } catch {
        return;
      }
      if (fresh.length) {
        const message = fresh.map((c) => c.title).join(", ");
        set(message);
        window.dispatchEvent(new Event("wishlist-ready"));
        void request("wishlistNotify", { title: message.slice(0, 200) });
      }
    }
    void check();
    const interval = setInterval(check, 300000);
    const unsub = window.library.onProgress((s) => {
      if (s && !s.running && s.completed) setTimeout(check, 15000);
    });
    window.addEventListener("wishlist-change", check);
    return () => {
      active = false;
      unsub();
      clearInterval(interval);
      window.removeEventListener("wishlist-change", check);
    };
  }, []);
  if (!notice) return null;
  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-3 rounded-xl bg-teal-300/10 p-4 text-sm text-teal-200"
    >
      <FiBell />
      <button onClick={open} className="flex-1 text-left">
        Elérhető a Jellyfinben · {notice}
      </button>
      <button aria-label="Értesítés bezárása" onClick={() => set("")}>
        <FiX />
      </button>
    </div>
  );
}
