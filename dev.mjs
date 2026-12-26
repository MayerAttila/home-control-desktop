import { createServer } from "vite";
import { spawn } from "node:child_process";
import electron from "electron";
import path from "node:path";

const server = await createServer({
  server: { host: "127.0.0.1", port: 5173, strictPort: false },
  plugins: [
    {
      name: "desktop-dev",
      transformIndexHtml(html) {
        return html.replace(
          "connect-src 'none'",
          `connect-src 'self' ws://127.0.0.1:${port}`,
        );
      },
    },
  ],
});
await server.listen();
const { port } = server.httpServer.address();
server.printUrls();

let child,
  timer,
  restarting = false,
  closing = false;
function launch() {
  child = spawn(electron, [".", ...process.argv.slice(2)], {
    stdio: ["inherit", "inherit", "inherit", "ipc"],
    env: { ...process.env, HOME_VOICE_DEV: "1", HOME_VOICE_PORT: String(port) },
  });
  child.once("exit", async (code) => {
    if (restarting && !closing) {
      restarting = false;
      launch();
    } else {
      closing = true;
      clearTimeout(timer);
      await server.close();
      process.exitCode = code ?? 0;
    }
  });
}
server.watcher.on("all", (event, file) => {
  if (
    !["main.cjs", "preload.cjs", "tv.cjs", "discovery.cjs"].some(
      (name) => path.resolve(name) === path.resolve(file),
    )
  )
    return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!closing && child.connected) {
      restarting = true;
      child.send("quit");
    }
  }, 250);
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    closing = true;
    if (child.connected) child.send("quit");
  });
launch();
