const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  tv: (action, ip, mac) => ipcRenderer.invoke("tv", action, ip, mac),
  quit: () => ipcRenderer.send("quit"),
  state: (value) => ipcRenderer.send("state", value),
  onStop: (fn) => ipcRenderer.on("stop", () => fn()),
});
