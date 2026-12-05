const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("portableLegal", {
  shell: "desktop",
  review: (input) => ipcRenderer.invoke("review", input),
  envStatus: () => ipcRenderer.invoke("env-status"),
  saveMemo: (input) => ipcRenderer.invoke("save-memo", input),
  saveText: (input) => ipcRenderer.invoke("save-text", input),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
});
