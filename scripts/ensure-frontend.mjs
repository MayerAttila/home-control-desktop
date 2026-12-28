import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("../../frontend/", import.meta.url));
if (!existsSync(root + "dev-server.mjs"))
  throw Error(
    "Hiányzik a frontend. A parentben futtasd: git submodule update --init --recursive",
  );
if (!existsSync(root + "node_modules/vite/package.json")) {
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, "ci", "--no-audit", "--no-fund"],
    { cwd: root, stdio: "inherit" },
  );
}
