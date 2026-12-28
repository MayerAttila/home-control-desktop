import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(
  new URL("../../../services/devices/", import.meta.url),
);
if (!existsSync(dir + "server.cjs"))
  throw Error(
    "Hiányzik a Devices modul. Futtasd a parentben: git submodule update --init --recursive",
  );
if (
  ["lgtv2", "dns-packet"].some(
    (pkg) => !existsSync(dir + "node_modules/" + pkg + "/package.json"),
  )
) {
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      "ci",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: dir, stdio: "inherit" },
  );
}
