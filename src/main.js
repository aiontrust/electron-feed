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
    look: t.look === "bare" ? "bare" : "normal",                // "bare" = no title bar / controls, just a frame around the screen
    frame: ["line", "tv", "crt", "panel", "none"].includes(t.frame) ? t.frame : "line",
    full: t.full !== false,                                   // detached as full-screen (default) or as a normal window
    wb: t.wb && ["x", "y", "w", "h"].every((k) => Number.isFinite(+t.wb[k])) ? { x: num(t.wb.x), y: num(t.wb.y), w: Math.max(300, num(t.wb.w)), h: Math.max(200, num(t.wb.h)) } : null,
    g: { x: num(t.g?.x), y: num(t.g?.y), w: num(t.g?.w), h: num(t.g?.h), min: !!t.g?.min, max: !!t.g?.max },
  }));
}
const writeTiles = (list) => fs.writeFileSync(TILES(), JSON.stringify(cleanTiles(list), null, 2), { mode: 0o600 });

// ---- saved layouts: named saves plus automatic snapshots (last 5), so closing everything by accident is recoverable ----
const LAYOUTS = () => path.join(app.getPath("userData"), "layouts.json");
function readL() {
  try { const j = JSON.parse(fs.readFileSync(LAYOUTS(), "utf8"));
    return { layouts: (Array.isArray(j.layouts) ? j.layouts : []).filter((l) => l && ID_RE.test(String(l.id))).slice(0, 60).map((l) => ({ id: String(l.id), name: String(l.name || "Layout").slice(0, 60), ts: +l.ts || 0, auto: !!l.auto, tiles: cleanTiles(l.tiles) })),
             pending: (Array.isArray(j.pending) ? j.pending : []).filter((i) => ID_RE.test(String(i))).slice(0, 200) };
  } catch { return { layouts: [], pending: [] }; }
}
const writeL = (d) => fs.writeFileSync(LAYOUTS(), JSON.stringify(d, null, 2), { mode: 0o600 });
async function wipe(id) { const s = session.fromPartition(`persist:tile-${id}`); await s.clearStorageData(); await s.clearCache(); }
function snapshot(name, auto) {
  const tiles = cleanTiles(loadTiles()); if (!tiles.length) return null;
  const d = readL();
  if (auto) { const last = d.layouts.filter((l) => l.auto).sort((a, b) => b.ts - a.ts)[0]; if (last && JSON.stringify(last.tiles) === JSON.stringify(tiles)) return last.id; }
  const l = { id: require("node:crypto").randomBytes(6).toString("hex"), name: String(name).slice(0, 60), ts: Date.now(), auto: !!auto, tiles }; d.layouts.push(l);
  d.layouts.filter((x) => x.auto).sort((a, b) => b.ts - a.ts).slice(5).forEach((x) => d.layouts.splice(d.layouts.indexOf(x), 1));
  writeL(d); return l.id;
}
async function gcLogins() {                                  // wipe logins of removed windows once no saved layout and no open window uses them
  const d = readL(), used = new Set(d.layouts.flatMap((l) => l.tiles.map((t) => t.id))), cur = new Set(cleanTiles(loadTiles()).map((t) => t.id)), keep = [];
  for (const id of d.pending) { if (used.has(id) || cur.has(id)) keep.push(id); else await wipe(id); }
  d.pending = keep; writeL(d);
}
const fromMain = (e) => mainWin && !mainWin.isDestroyed() && e.sender === mainWin.webContents;
// ---- schedule: timed slots that switch a tile to another page and back ----
const SCHED = () => path.join(app.getPath("userData"), "schedule.json");
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
function cleanSlots(a) {
  return (Array.isArray(a) ? a : []).slice(0, 60).map((x) => {
    if (!x || !ID_RE.test(String(x.id)) || !ID_RE.test(String(x.tile)) || !HM.test(String(x.start)) || !HM.test(String(x.end)) || x.start === x.end) return null;
    let u; try { u = new URL(String(x.url)); } catch { return null; } if (!/^https?:$/.test(u.protocol)) return null;
    let home = null; try { const h = new URL(String(x.home)); if (/^https?:$/.test(h.protocol)) home = h.href; } catch {}
    return { id: String(x.id), tile: String(x.tile), url: u.href, start: String(x.start), end: String(x.end), days: [0, 1, 2, 3, 4, 5, 6].filter((d) => Array.isArray(x.days) && x.days.includes(d)), unmute: !!x.unmute, spawn: !!x.spawn, show: ["front", "max"].includes(x.show) ? x.show : "", label: String(x.label || "").slice(0, 60), home };
  }).filter(Boolean);
}
ipcMain.handle("schedule:load", (e) => { if (!fromMain(e)) return []; try { return cleanSlots(JSON.parse(fs.readFileSync(SCHED(), "utf8"))); } catch { return []; } });
ipcMain.handle("schedule:save", (e, slots) => { if (!fromMain(e)) return false; fs.writeFileSync(SCHED(), JSON.stringify(cleanSlots(slots), null, 2), { mode: 0o600 }); return true; });
ipcMain.handle("layouts:list", (e) => { if (!fromMain(e)) return []; const d = readL();
  return d.layouts.sort((a, b) => b.ts - a.ts).map((l) => ({ id: l.id, name: l.name, ts: l.ts, auto: l.auto, count: l.tiles.length, names: l.tiles.map((t) => t.name).slice(0, 12) })).concat([{ pending: d.pending.length }]); });
ipcMain.handle("layouts:save", (e, name) => { if (!fromMain(e)) return false; return !!snapshot(String(name || "").trim() || "Saved layout", false); });
ipcMain.handle("layouts:delete", async (e, id) => { if (!fromMain(e) || !ID_RE.test(String(id))) return false; const d = readL(); d.layouts = d.layouts.filter((l) => l.id !== id); writeL(d); await gcLogins(); return true; });
ipcMain.handle("layouts:wipe", async (e) => { if (!fromMain(e)) return 0; const d = readL(), cur = new Set(cleanTiles(loadTiles()).map((t) => t.id)); let n = 0;
  for (const id of d.pending) if (!cur.has(id)) { await wipe(id); n++; } d.pending = d.pending.filter((id) => cur.has(id)); writeL(d); return n; });
ipcMain.handle("layouts:restore", (e, id) => {          // swap every window for a saved layout (the current set is snapshotted first, so this can be undone)
  if (!fromMain(e) || !ID_RE.test(String(id))) return false;
  const l = readL().layouts.find((x) => x.id === id); if (!l) return false;
  snapshot("Before restoring a layout", true);
  swapping = true; for (const d of [...detached.values()]) d.win.close();
  writeTiles(l.tiles); restored = false;
  mainWin.webContents.once("did-finish-load", () => { setTimeout(() => { swapping = false; }, 1500); });
  mainWin.webContents.reload(); return true;
});

// ---- tiles sent to their own monitor: id -> { win, url, display } ----
const detached = new Map();
let mainWin = null, restored = false, quitting = false, swapping = false;
app.on("before-quit", () => { if (!quitting) { try { snapshot("When the app closed", true); } catch {} } quitting = true; });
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
  const full = t.full !== false;
  let o;
  if (full) { const b = display.bounds; o = { x: b.x, y: b.y, width: b.width, height: b.height, frame: false }; }
  else {                                                      // normal resizable window, remembered position if it is still on this screen
    const a = display.workArea, wb = t.wb;
    const inside = wb && wb.x < a.x + a.width - 50 && wb.x + wb.w > a.x + 50 && wb.y < a.y + a.height - 50 && wb.y + wb.h > a.y + 30;
    const w = Math.min(960, a.width - 80), h = Math.min(600, a.height - 80);
    o = inside ? { x: wb.x, y: wb.y, width: wb.w, height: wb.h } : { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h };
    o.frame = t.look !== "bare";                               // bare windows have no OS title bar either
  }
  const win = new BrowserWindow({ ...o, backgroundColor: "#000", title: t.name, webPreferences: shellPrefs() });
  win.removeMenu(); guardWebviews(win);
  win.loadFile(path.join(__dirname, "single.html"), { query: { tile: t.id } });
  if (full) win.setFullScreen(true);
  const rec = { win, url: t.url, display: display.id, full, wb: full ? null : (t.wb || null) };
  detached.set(t.id, rec);
  if (!full) {                                                // remember where the user put the window (and which screen it is on now)
    let tm; const keep = () => { clearTimeout(tm); tm = setTimeout(() => {
      if (win.isDestroyed()) return;
      const bb = win.getBounds(); rec.wb = { x: bb.x, y: bb.y, w: bb.width, h: bb.height }; rec.display = screen.getDisplayMatching(bb).id;
      writeTiles(cleanTiles(loadTiles()).map((x) => (x.id === t.id ? { ...x, wb: rec.wb, display: rec.display } : x))); }, 400); };
    win.on("move", keep); win.on("resize", keep);
  }
  win.on("closed", () => {       // closed any way (Esc, Alt+F4, return button, monitor unplugged): the tile goes back to the desktop
    const d = detached.get(t.id); detached.delete(t.id);
    if (!quitting && !swapping && mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("tile:returned", { id: t.id, url: d?.url || t.url, wb: d?.wb || null });
  });
}
function restoreDetached() {
  if (restored) return; restored = true;
  for (const t of cleanTiles(loadTiles())) { const d = t.display != null && displayById(t.display); if (d && !detached.has(t.id)) createDetached(t, d); }
}

ipcMain.handle("tiles:load", () => { restoreDetached(); return cleanTiles(loadTiles()).map((t) => ({ ...t, detached: detached.has(t.id) })); });
ipcMain.handle("tiles:save", (_e, raw) => {
  if (swapping) return false;
  const list = cleanTiles(raw).map((t) => detached.has(t.id) ? { ...t, url: detached.get(t.id).url, display: detached.get(t.id).display, full: detached.get(t.id).full, wb: detached.get(t.id).wb } : t);  // main is the source of truth for detached tiles
  writeTiles(list); return true;
});
ipcMain.handle("tile:forget", async (_e, id) => {           // remove a tile. Its login is wiped unless a saved layout still uses it (then it waits, so a layout restore comes back signed in)
  if (!ID_RE.test(String(id))) return false;
  snapshot("Before removing a window", true);
  detached.get(id)?.win.close();
  const d = readL();
  if (d.layouts.some((l) => l.tiles.some((t) => t.id === id))) { if (!d.pending.includes(id)) d.pending.push(id); writeL(d); return "kept"; }
  await wipe(id); return "wiped";
});
ipcMain.handle("app:focusHost", (e) => { if (fromMain(e)) mainWin.webContents.focus(); });   // take keyboard focus back from a page inside a tile
ipcMain.handle("app:fullscreen", (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (!w || w !== mainWin) return false; w.setFullScreen(!w.isFullScreen()); return w.isFullScreen(); });   // whole-display fullscreen for the app window itself
// On-air panel: a small always-on-top window that shows which tiles are audible and lets you mute them.
// It is a separate window on purpose, so a Window Capture of the app never includes it.
let onAir = null;
function openOnAir() {
  if (onAir && !onAir.isDestroyed()) { onAir.show(); onAir.focus(); return true; }
  onAir = new BrowserWindow({ width: 300, height: 260, minWidth: 240, minHeight: 140, alwaysOnTop: true, title: "On air", backgroundColor: "#0b0a09", autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "onair-preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  onAir.removeMenu(); onAir.loadFile(path.join(__dirname, "onair.html"));
  onAir.webContents.on("will-navigate", (ev) => ev.preventDefault()); onAir.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  onAir.on("closed", () => { onAir = null; });
  return true;
}
ipcMain.handle("onair:open", (e) => { if (!mainWin || e.sender !== mainWin.webContents) return false; return openOnAir(); });
ipcMain.on("onair:state", (e, s) => { if (!mainWin || e.sender !== mainWin.webContents || !onAir || onAir.isDestroyed()) return; onAir.webContents.send("onair:state", s); });
ipcMain.on("onair:cmd", (e, c) => { if (!onAir || onAir.isDestroyed() || e.sender !== onAir.webContents || !mainWin || mainWin.isDestroyed()) return;
  if (c && (c.type === "panic" || (c.type === "toggle" && typeof c.id === "string"))) mainWin.webContents.send("onair:cmd", { type: c.type, id: c.id }); });
app.on("before-quit", () => { if (onAir && !onAir.isDestroyed()) onAir.destroy(); });

// OBS mode: the app window becomes a fixed-size, non-resizable canvas so a single Window Capture source matches your scene exactly
let obsPrev = null;
ipcMain.handle("app:obs", (e, on, w, h) => {
  const win = BrowserWindow.fromWebContents(e.sender); if (!win || win !== mainWin) return null;
  if (!on) { if (obsPrev) { win.setResizable(true); win.setBounds(obsPrev); obsPrev = null; } return null; }
  w = Math.round(Number(w)) || 1280; h = Math.round(Number(h)) || 720;
  if (win.isFullScreen()) win.setFullScreen(false);
  const wa = screen.getDisplayMatching(win.getBounds()).workArea, fit = Math.min(1, wa.width / w, (wa.height - 60) / h);   // never bigger than the screen; keep 16:9
  if (!obsPrev) obsPrev = win.getBounds();
  win.setResizable(true); win.setContentSize(Math.round(w * fit), Math.round(h * fit)); win.center(); win.setResizable(false);
  const [cw, ch] = win.getContentSize(); return { w: cw, h: ch, scaled: fit < 1 };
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

app.whenReady().then(() => { gcLogins().catch(() => {}); });
function createWindow() {
  mainWin = new BrowserWindow({ width: 1440, height: 900, backgroundColor: "#0d0f14", title: "Electron Feed", webPreferences: shellPrefs() });
  mainWin.removeMenu(); guardWebviews(mainWin);
  mainWin.loadFile(path.join(__dirname, "index.html"));
  return mainWin;
}
app.whenReady().then(() => {
  const win = createWindow();
  // a monitor was unplugged: tiles that were on it return to the desktop instead of being stranded off-screen
  screen.on("display-removed", (_e, old) => { for (const d of [...detached.values()]) if (d.display === old.id) d.win.close(); });
  if (process.env.FEED_SMOKE) require("./smoke.js")(win, { detached });       // test hook, inert unless the env var is set
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
