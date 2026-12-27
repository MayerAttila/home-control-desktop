const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  weatherIpDefault: process.argv.includes("--weather-ip-fallback"),
  weather: (action, input) => ipcRenderer.invoke("weather", action, input),
  media: (action, ip) => ipcRenderer.invoke("media", action, ip),
  tv: (action, ip, mac) => ipcRenderer.invoke("tv", action, ip, mac),
  quit: () => ipcRenderer.send("quit"),
  state: (value) => ipcRenderer.send("state", value),
  onStop: (fn) => {
    const listener = () => fn();
    ipcRenderer.on("stop", listener);
    return () => ipcRenderer.removeListener("stop", listener);
  },
});

contextBridge.exposeInMainWorld("library", {
  onProgress: (fn) => {
    const listener = (_, value) => fn(value);
    ipcRenderer.on("library:progress", listener);
    return () => ipcRenderer.removeListener("library:progress", listener);
  },
  request: (action, payload) => ipcRenderer.invoke("library", action, payload),
});
contextBridge.exposeInMainWorld("downloads", (action, input) =>
  ipcRenderer.invoke("downloads", action, input),
);
