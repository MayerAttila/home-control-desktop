const { Notification } = require("electron");
module.exports = function importStatus(win, test) {
  let status = null,
    revision = 0;
  function publish(next) {
    status = next && { ...next, revision: ++revision };
    if (win.isDestroyed()) return;
    try {
      win.webContents.send("library:progress", status);
      win.setProgressBar(
        status?.running ? Math.max(0.01, status.completed / status.total) : -1,
      );
      if (
        !test &&
        status &&
        !status.running &&
        !win.isFocused() &&
        Notification.isSupported()
      ) {
        const alert = new Notification({
          title: status.title,
          body: status.completed + " / " + status.total + " fájl importálva.",
        });
        alert.on("click", () => {
          if (!win.isDestroyed()) {
            win.restore();
            win.show();
            win.focus();
          }
        });
        alert.show();
      }
    } catch (e) {
      console.warn("Import notification:", e.message);
    }
  }
  return async function handle(action, payload, run) {
    if (action === "importProgress") return { status };
    if (action === "dismissImport") {
      if (status && !status.running && payload?.revision === status.revision)
        publish(null);
      return {};
    }
    if (action !== "import") return run();
    let started = false;
    const progress = (completed, total, file) => {
      started = true;
      publish({
        completed,
        total,
        file,
        running: true,
        title: file ? "Importálás" : "Médiatár frissítése",
      });
    };
    try {
      const result = await run(progress);
      if (started) {
        const completed = result.finished?.length ?? status.completed;
        const partial = completed !== status.total;
        const warning = partial || result.retained || !!result.error;
        publish({
          running: false,
          warning,
          completed,
          total: status.total,
          title: partial
            ? completed
              ? "Részleges import"
              : "Sikertelen import"
            : warning
              ? "Importálás figyelmeztetéssel"
              : "Importálás kész",
          message: result.error || result.message,
        });
      }
      return result;
    } catch (e) {
      if (started)
        publish({
          ...status,
          running: false,
          warning: true,
          title: "Az import megszakadt",
          message: e.message,
        });
      throw e;
    }
  };
};
