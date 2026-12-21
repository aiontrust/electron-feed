"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("feed", {
  loadTiles: () => ipcRenderer.invoke("tiles:load"),
  saveTiles: (t) => ipcRenderer.invoke("tiles:save", t),
  forgetTile: (id) => ipcRenderer.invoke("tile:forget", id),
  toggleFullscreen: () => ipcRenderer.invoke("app:fullscreen"),
  obsMode: (on, w, h) => ipcRenderer.invoke("app:obs", on, w, h),
  openOnAir: () => ipcRenderer.invoke("onair:open"),
  sendOnAir: (s) => ipcRenderer.send("onair:state", s),
  onOnAirCmd: (cb) => ipcRenderer.on("onair:cmd", (_e, c) => cb(c)),
  listLayouts: () => ipcRenderer.invoke("layouts:list"),
  saveLayout: (name) => ipcRenderer.invoke("layouts:save", name),
  deleteLayout: (id) => ipcRenderer.invoke("layouts:delete", id),
  restoreLayout: (id) => ipcRenderer.invoke("layouts:restore", id),
  loadSchedule: () => ipcRenderer.invoke("schedule:load"),
  saveSchedule: (slots) => ipcRenderer.invoke("schedule:save", slots),
  wipeRemoved: () => ipcRenderer.invoke("layouts:wipe"),
  listDisplays: () => ipcRenderer.invoke("displays:list"),
  detachTile: (id, displayId) => ipcRenderer.invoke("tile:detach", id, displayId),
  attachTile: (id) => ipcRenderer.invoke("tile:attach", id),
  updateTileUrl: (id, url) => ipcRenderer.invoke("tile:url", id, url),
  onReturned: (cb) => ipcRenderer.on("tile:returned", (_e, d) => cb(d)),
});
