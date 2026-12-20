"use strict";
const { app, BrowserWindow, ipcMain, screen, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const TILES = () => path.join(app.getPath("userData"), "tiles.json");
const ID_RE = /^[a-f0-9]{8,16}$/;
const isHttp = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
const num = (v) => (Number.isFinite(+v) ? Math.max(-10000, Math.min(10000, Math.round(+v))) : 0);

// ---- tile store (layout only; logins live in each tile's own Chromium session partition) ----
function loadTiles() { try { return JSON.parse(fs.readFileSync(TILES(), "utf8")); } catch { return []; } }
function cleanTiles(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 30).filter((t) => t && ID_RE.test(String(t.id)) && isHttp(String(t.url))).map((t) => ({
    id: String(t.id), name: String(t.name || "Tile").slice(0, 60), url: String(t.url).slice(0, 2000),
    display: t.display == null || !Number.isFinite(+t.display) ? null : +t.display,
    g: { x: num(t.g?.x), y: num(t.g?.y), w: num(t.g?.w), h: num(t.g?.h), min: !!t.g?.min, max: !!t.g?.max },
  }));
}
const writeTiles = (list) => fs.writeFileSync(TILES(), JSON.stringify(cleanTiles(list), null, 2), { mode: 0o600 });

// ---- tiles sent to their own monitor: id -> { win, url, display } ----
const detached = new Map();
let mainWin = null, restored = false, quitting = false;
app.on("before-quit", () => { quitting = true; });
const displayById = (id) => screen.getAllDisplays().find((d) => d.id === id);

function guardWebviews(win) {
  win.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    // tiles may only be plain http(s) pages in their own persistent partition, with no preload and no node
    if (!/^persist:tile-[a-f0-9]{8,16}$/.test(params.partition || "") || !isHttp(params.src)) return event.preventDefault();
    delete webPreferences.preload; delete webPreferences.preloadURL;
    Object.assign(webPreferences, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false });
  });
}
const shellPrefs = () => ({ preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: true });

function createDetached(t, display) {
  const b = display.bounds;
  const win = new BrowserWindow({ x: b.x, y: b.y, width: b.width, height: b.height, frame: false, backgroundColor: "#000", title: t.name, webPreferences: shellPrefs() });
  win.removeMenu(); guardWebviews(win);
  win.loadFile(path.join(__dirname, "single.html"), { query: { tile: t.id } });
  win.setFullScreen(true);
  detached.set(t.id, { win, url: t.url, display: display.id });
  win.on("closed", () => {       // closed any way (Esc, Alt+F4, return button): the tile goes back to the desktop
    const d = detached.get(t.id); detached.delete(t.id);
    if (!quitting && mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("tile:returned", { id: t.id, url: d?.url || t.url });
  });
}
function restoreDetached() {
  if (restored) return; restored = true;
  for (const t of cleanTiles(loadTiles())) { const d = t.display != null && displayById(t.display); if (d && !detached.has(t.id)) createDetached(t, d); }
}

ipcMain.handle("tiles:load", () => { restoreDetached(); return cleanTiles(loadTiles()).map((t) => ({ ...t, detached: detached.has(t.id) })); });
ipcMain.handle("tiles:save", (_e, raw) => {
  const list = cleanTiles(raw).map((t) => detached.has(t.id) ? { ...t, url: detached.get(t.id).url, display: detached.get(t.id).display } : t);  // main is the source of truth for detached tiles
  writeTiles(list); return true;
});
ipcMain.handle("tile:forget", async (_e, id) => {           // wipe one tile's cookies/logins/cache
  if (!ID_RE.test(String(id))) return false;
  detached.get(id)?.win.close();
  const s = session.fromPartition(`persist:tile-${id}`);
  await s.clearStorageData(); await s.clearCache(); return true;
});
ipcMain.handle("displays:list", () => screen.getAllDisplays().map((d) => ({ id: d.id, w: d.bounds.width, h: d.bounds.height, primary: d.id === screen.getPrimaryDisplay().id })));
ipcMain.handle("tile:detach", (_e, id, displayId) => {
  const t = cleanTiles(loadTiles()).find((x) => x.id === id), d = displayById(Number(displayId));
  if (!t || !d || detached.has(id)) return false;
  createDetached(t, d); return true;
});
ipcMain.handle("tile:attach", (e, id) => { const d = detached.get(String(id)); if (d && d.win.webContents === e.sender) d.win.close(); return !!d; });
ipcMain.handle("tile:url", (e, id, url) => {
  const d = detached.get(String(id));
  if (!d || d.win.webContents !== e.sender || !isHttp(url)) return false;
  d.url = String(url).slice(0, 2000);
  writeTiles(cleanTiles(loadTiles()).map((t) => (t.id === id ? { ...t, url: d.url } : t))); return true;
});

// ---- hardening ----
const ALLOWED_PERMS = new Set(["fullscreen", "clipboard-sanitized-write"]);   // no camera, mic, location, notifications
app.on("session-created", (s) => {
  s.setPermissionRequestHandler((_wc, perm, cb) => cb(ALLOWED_PERMS.has(perm)));
  s.setPermissionCheckHandler((_wc, perm) => ALLOWED_PERMS.has(perm));
  s.setUserAgent(s.getUserAgent().replace(/\s(Electron|electron-feed)\/\S+/g, ""));   // look like a normal Chrome
});
app.on("web-contents-created", (_e, wc) => {
  if (wc.getType() === "webview") {
    // popups (OAuth, "open in new tab") load inside the same tile instead of spawning windows
    wc.setWindowOpenHandler(({ url }) => { if (isHttp(url)) wc.loadURL(url); return { action: "deny" }; });
  } else {
    wc.on("will-navigate", (ev) => ev.preventDefault());                       // app shell never navigates away
    wc.setWindowOpenHandler(({ url }) => { if (isHttp(url)) shell.openExternal(url); return { action: "deny" }; });
  }
});

function createWindow() {
  mainWin = new BrowserWindow({ width: 1440, height: 900, backgroundColor: "#0d0f14", title: "Electron Feed", webPreferences: shellPrefs() });
  mainWin.removeMenu(); guardWebviews(mainWin);
  mainWin.loadFile(path.join(__dirname, "index.html"));
  return mainWin;
}
app.whenReady().then(() => {
  const win = createWindow();
  if (process.env.FEED_SMOKE) require("./smoke.js")(win, { detached });       // test hook, inert unless the env var is set
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
