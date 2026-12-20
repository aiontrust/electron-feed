"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("feed", {
  loadTiles: () => ipcRenderer.invoke("tiles:load"),
  saveTiles: (t) => ipcRenderer.invoke("tiles:save", t),
  forgetTile: (id) => ipcRenderer.invoke("tile:forget", id),
  toggleFullscreen: () => ipcRenderer.invoke("app:fullscreen"),
  obsMode: (on, w, h) => ipcRenderer.invoke("app:obs", on, w, h),
  listDisplays: () => ipcRenderer.invoke("displays:list"),
  detachTile: (id, displayId) => ipcRenderer.invoke("tile:detach", id, displayId),
  attachTile: (id) => ipcRenderer.invoke("tile:attach", id),
  updateTileUrl: (id, url) => ipcRenderer.invoke("tile:url", id, url),
  onReturned: (cb) => ipcRenderer.on("tile:returned", (_e, d) => cb(d)),
});
