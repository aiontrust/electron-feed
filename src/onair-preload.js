"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("onair", {
  onState: (cb) => ipcRenderer.on("onair:state", (_e, s) => cb(s)),
  cmd: (c) => ipcRenderer.send("onair:cmd", { type: c && c.type, id: c && c.id }),
});
