const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  quit: () => ipcRenderer.send("quit"),
  state: (value) => ipcRenderer.send("state", value),
  onStop: (fn) => ipcRenderer.on("stop", () => fn()),
});
