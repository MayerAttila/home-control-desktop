const MIRACAST = 15,
  ACTIVE_ONLY = 2,
  SUPPLIED = 0x20,
  VALIDATE = 0x40,
  APPLY = 0x80;
// Win32 DISPLAYCONFIG_PATH_INFO: source (20), target (48), flags (4).
// target.outputTechnology follows its LUID, id and modeInfoIdx.
const PATH_SIZE = 72,
  OUTPUT_OFFSET = 36,
  MODE_SIZE = 64;
function windows() {
  const user = require("koffi").load("user32.dll");
  const sizes = user.func(
    "long __stdcall GetDisplayConfigBufferSizes(uint32_t, void *, void *)",
  );
  const query = user.func(
    "long __stdcall QueryDisplayConfig(uint32_t, void *, void *, void *, void *, void *)",
  );
  const set = user.func(
    "long __stdcall SetDisplayConfig(uint32_t, void *, uint32_t, void *, uint32_t)",
  );
  function read() {
    for (let n = 0; n < 3; n++) {
      const p = Buffer.alloc(4),
        m = Buffer.alloc(4);
      if (sizes(ACTIVE_ONLY, p, m)) throw Error("display sizes");
      const paths = Buffer.alloc(p.readUInt32LE() * PATH_SIZE),
        modes = Buffer.alloc(m.readUInt32LE() * MODE_SIZE);
      const code = query(ACTIVE_ONLY, p, paths, m, modes, null);
      if (code === 122) continue;
      if (code) throw Error("display query " + code);
      return {
        paths: Array.from({ length: p.readUInt32LE() }, (_, i) =>
          paths.subarray(i * PATH_SIZE, (i + 1) * PATH_SIZE),
        ),
        modes,
        count: m.readUInt32LE(),
      };
    }
    throw Error("display changed");
  }
  return { read, set };
}
const wireless = (path) => path.readUInt32LE(OUTPUT_OFFSET) === MIRACAST;
const fallback = {
  error: "A Windows nem igazolta a leválasztást. Ellenőrizd a Win + K panelen.",
};
async function disconnect(api = windows()) {
  const { paths, modes, count } = api.read();
  const keep = paths.filter((p) => !wireless(p));
  if (keep.length === paths.length)
    return { message: "Nincs aktív Miracast-kijelző." };
  if (!keep.length || paths.length - keep.length !== 1)
    return {
      error: "A biztonságos leválasztáshoz válassz kijelzőt a Win + K panelen.",
    };
  const remaining = Buffer.concat(keep);
  for (const flag of [VALIDATE, APPLY]) {
    if (api.set(keep.length, remaining, count, modes, SUPPLIED | flag) !== 0)
      return fallback;
  }
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const current = api.read().paths;
    if (current.length && !current.some(wireless))
      return { message: "A képernyőtükrözés leállt." };
  }
  return fallback;
}
module.exports = { disconnect, windows, wireless };
