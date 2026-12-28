const { Worker } = require("node:worker_threads");
const path = require("node:path");
module.exports = function local(action, input, progress) {
  const entry =
    process.resourcesPath && require("electron").app?.isPackaged
      ? path.join(process.resourcesPath, "jellyfin/local-import.cjs")
      : path.resolve(
          __dirname,
          "../../../../services/media/jellyfin/local-import.cjs",
        );
  return new Promise((resolve, reject) => {
    const worker = new Worker(entry, { workerData: { action, ...input } });
    worker.on("message", (m) => {
      if (m.n) progress?.(m.n, m.total);
      else resolve(m.result);
    });
    worker.once("error", reject);
    worker.once("exit", () => reject(Error("Az importfolyamat leállt.")));
  });
};
