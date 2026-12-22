"use strict";
const $ = (s) => document.querySelector(s);
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PRESETS = [["Custom…", ""], ["YouTube", "https://www.youtube.com/"], ["Vimeo", "https://vimeo.com/"], ["Twitch", "https://www.twitch.tv/"],
  ["Reddit", "https://www.reddit.com/"], ["X", "https://x.com/"], ["Instagram", "https://www.instagram.com/"], ["TikTok", "https://www.tiktok.com/"],
  ["Bluesky", "https://bsky.app/"], ["Netflix", "https://www.netflix.com/"], ["Hacker News", "https://news.ycombinator.com/"], ["Local feed wall", "http://localhost:3000/wall.html"],
  // ambient / public-data sources: maps, radar, dashboards and headline pages
  ["— Ambient: USGS earthquakes", "https://earthquake.usgs.gov/earthquakes/map/"], ["— Ambient: Windy (wind and weather)", "https://www.windy.com/"],
  ["— Ambient: Blitzortung lightning", "https://map.blitzortung.org/"], ["— Ambient: NOAA radar", "https://radar.weather.gov/"],
  ["— Ambient: NASA live", "https://www.nasa.gov/live/"], ["— Ambient: Wikipedia recent changes", "https://en.wikipedia.org/wiki/Special:RecentChanges"],
  ["— Ambient: Stellarium sky", "https://stellarium-web.org/"], ["— Ambient: AirNow air quality", "https://gispub.epa.gov/airnow/"],
  ["— Ambient: Dolphin sightings (Chesapeake DolphinWatch)", "https://www.chesapeakedolphinwatch.org/"], ["— Ambient: Reddit r/all", "https://www.reddit.com/r/all/"], ["— Ambient: World clock", "https://time.is/"],
  ["— News: AP News", "https://apnews.com/"], ["— News: BBC News", "https://www.bbc.com/news"]];
const AMBIENT_SET = ["— Ambient: USGS earthquakes", "— Ambient: Windy (wind and weather)", "— Ambient: Blitzortung lightning", "— Ambient: NOAA radar", "— Ambient: Wikipedia recent changes", "— Ambient: Dolphin sightings (Chesapeake DolphinWatch)", "Hacker News"];
const FRAMES = ["crt", "panel", "none", "tv"];
const newId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
const normUrl = (s) => { s = s.trim(); if (!s) return null; if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

// controls (header + taskbar) auto-hide by default; touch the top/bottom edge to bring them back
const setAuto = (on) => { document.body.classList.toggle("auto", on); try { localStorage.dock = on ? "auto" : "show"; } catch {} dispatchEvent(new Event("resize")); };
{ let a = true; try { a = localStorage.dock !== "show"; } catch {} document.body.classList.toggle("auto", a); }
const peek = (cls, el_, hot) => { let t; const on = () => { clearTimeout(t); document.body.classList.add(cls); }, off = () => { clearTimeout(t); t = setTimeout(() => document.body.classList.remove(cls), 450); };
  [el_, hot].forEach((n) => { n.addEventListener("mouseenter", on); n.addEventListener("mouseleave", off); }); el_.addEventListener("focusin", on); };
peek("peekTop", $("header"), $("#hotTop")); peek("peekBot", $("#tasks"), $("#hotBot"));
$("#dock").onclick = () => setAuto(!document.body.classList.contains("auto"));

let tiles = [], Z = 10, focused = null; const wins = new Map(); const detachedTiles = new Map();
const desk = () => $("#desk").getBoundingClientRect();

function renumber() { let n = 0; wins.forEach((q) => { q.nm.textContent = ++n + " " + q.t.name; q.nm.title = q.t.name; }); }
function apply(p) {
  const d = desk(), g = p.t.g, w = p.el;
  if (g.max) Object.assign(w.style, { left: 0, top: 0, width: d.width + "px", height: d.height + "px" });
  else Object.assign(w.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px" });
  w.style.zIndex = p.z; w.classList.toggle("max", !!g.max); w.classList.toggle("min", !!g.min);
  w.classList.toggle("bare", p.t.look === "bare"); ["line", "tv", "crt", "panel", "none"].forEach((f) => w.classList.toggle("f-" + f, p.t.frame === f));
  p.tg.textContent = p.t.look === "bare" ? "▣" : "▯"; p.tg.classList.toggle("off", p.t.look === "bare");
  p.task.classList.toggle("min", !!g.min); p.task.classList.toggle("on", focused === p && !g.min);
}
function focus(p) { p.t.g.min = false; focused = p; p.z = ++Z; wins.forEach((q) => { q.el.classList.toggle("focus", q === p); apply(q); }); persist(); }
function constrain(p) { const d = desk(), g = p.t.g, mw = p.t.look === "bare" ? 200 : 300, mh = p.t.look === "bare" ? 130 : 200;
  g.w = clamp(g.w, mw, Math.max(mw, d.width)); g.h = clamp(g.h, mh, Math.max(mh, d.height));
  g.x = clamp(g.x, -g.w + 80, Math.max(0, d.width - 80)); g.y = clamp(g.y, 0, Math.max(0, d.height - 30)); }
function dragStart(p, e, mode) {
  if (e.button !== 0 || (e.target.closest("button") && mode === "move")) return;
  const g = p.t.g; if (g.max && mode === "size") return; focus(p); e.preventDefault();
  let sx = e.clientX, sy = e.clientY, g0 = { ...g }, restored = !g.max; document.body.classList.add("dragging");
  const mv = (ev) => {
    if (!restored) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      const d = desk(); g.max = false; g.w = p.prev?.w || 560; g.h = p.prev?.h || 400; sx = ev.clientX; sy = ev.clientY;
      g0 = { ...g, x: clamp(sx - g.w / 2, 0, Math.max(0, d.width - g.w)), y: 0 }; restored = true; }
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (mode === "move") { g.x = g0.x + dx; g.y = g0.y + dy; } else { g.w = g0.w + dx; g.h = g0.h + dy; }
    constrain(p); apply(p); };
  const up = () => { removeEventListener("pointermove", mv); document.body.classList.remove("dragging"); persist(); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up, { once: true }); addEventListener("pointercancel", up, { once: true });
}
const toggleMax = (p) => { if (p.t.g.max) p.t.g.max = false; else { p.prev = { ...p.t.g }; p.t.g.max = true; } focus(p); };
const minimize = (p) => { p.t.g.min = true; if (focused === p) focused = null; wins.forEach(apply); persist(); };

let timer; function persist(now) { clearTimeout(timer); timer = setTimeout(() => window.feed.saveTiles([...[...wins.values()].map((p) => p.t), ...detachedTiles.values()]), now ? 0 : 500); }

function openTile(t) {
  const n = wins.size, d = desk();
  if (!t.g || !t.g.w) t.g = { x: 24 + (n % 8) * 34, y: 16 + (n % 8) * 30, w: Math.min(620, d.width - 40), h: Math.min(440, d.height - 30), min: false, max: false };
  t.look = t.look === "bare" ? "bare" : "normal"; if (!["line", "tv", "crt", "panel", "none"].includes(t.frame)) t.frame = "line";
  const p = { t, z: ++Z };
  const wv = document.createElement("webview");
  wv.setAttribute("partition", `persist:tile-${t.id}`); wv.setAttribute("src", t.url);
  const urlBox = el("input", { value: t.url, spellcheck: false });
  const btn = (txt, title, f) => { const b = el("button", { textContent: txt, title }); b.onclick = (e) => { e.stopPropagation(); try { f(); } catch {} }; return b; };
  let ready = false; wv.addEventListener("dom-ready", () => { ready = true; });
  const nav = el("div", { className: "nav" }, btn("◀", "Back", () => wv.goBack()), btn("▶", "Forward", () => wv.goForward()), btn("↻", "Reload", () => wv.reload()), urlBox);
  urlBox.onkeydown = (e) => { if (e.key === "Enter") { const u = normUrl(urlBox.value); if (u) wv.loadURL(u); } };
  const mute = btn("🔊", "Mute / unmute this tile", () => { if (!ready) return; const m = !wv.isAudioMuted(); wv.setAudioMuted(m); mute.textContent = m ? "🔇" : "🔊"; }); p.mute = mute; p.wv = wv; p.isReady = () => ready;
  const title = el("div", { className: "title" }, el("b", { textContent: t.name }), mute,
    btn("▯", "Hide title bar (frame only)", () => setLook(p, "bare")), btn("⧉", "Send to a monitor", () => sendToDisplay(p)), btn("—", "Minimize", () => minimize(p)), btn("▢", "Maximize / restore", () => toggleMax(p)),
    btn("✕", "Remove tile and forget its login", () => p.remove()));
  p.remove = async () => { if (!confirm(`Remove "${t.name}"?\n\nIts login is kept while a saved layout still includes it, so you can restore the window signed in. "Wipe removed logins" in Layouts deletes it.`)) return;
    p.task.remove(); p.el.remove(); wins.delete(t.id); renumber(); await window.feed.forgetTile(t.id); persist(true); $("#empty").hidden = wins.size > 0; };
  const shield = el("div", { className: "shield" }), grip = el("div", { className: "grip" });
  p.el = el("div", { className: "win" }, title, nav, el("div", { className: "body" }, wv, shield), grip);
  p.nm = el("button", { className: "nm", title: t.name }); p.nm.onclick = () => { if (focused === p && !t.g.min) minimize(p); else focus(p); };
  p.tg = el("button", { className: "tg", title: "Show / hide this window's controls" }); p.tg.onclick = () => setLook(p, p.t.look === "bare" ? "normal" : "bare");
  p.mn = el("button", { className: "mn", textContent: "⋯", title: "Window menu" }); p.mn.onclick = (e) => { const r = p.mn.getBoundingClientRect(); winMenu({ clientX: r.left, clientY: Math.max(4, r.top - 260) }, p); };
  p.task = el("div", { className: "tk" }, p.nm, p.tg, p.mn); p.task.addEventListener("contextmenu", (e) => { e.preventDefault(); winMenu(e, p); });
  const sync = (e) => { if (e.url && /^https?:/.test(e.url)) { t.url = e.url; urlBox.value = e.url; persist(); } };
  wv.addEventListener("did-navigate", sync); wv.addEventListener("did-navigate-in-page", (e) => { if (e.isMainFrame) sync(e); });
  $("#tasks").append(p.task); $("#desk").append(p.el); wins.set(t.id, p); renumber(); $("#empty").hidden = true;
  title.addEventListener("pointerdown", (e) => dragStart(p, e, "move")); grip.addEventListener("pointerdown", (e) => dragStart(p, e, "size"));
  title.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) toggleMax(p); });
  // clicking an unfocused window lands on its shield: focus the window AND hand keyboard focus to the page, so typing works straight away
  p.el.addEventListener("pointerdown", (e) => { if (focused !== p) { focus(p); if (e.target.closest(".body")) setTimeout(() => { try { wv.focus(); } catch {} }, 0); } }, true);
  // bare windows: the frame is the handle (drag it, double-click to maximize, right-click for the menu)
  p.el.addEventListener("pointerdown", (e) => { if (p.t.look === "bare" && e.target === p.el) dragStart(p, e, "move"); });
  p.el.addEventListener("dblclick", (e) => { if (p.t.look === "bare" && e.target === p.el) toggleMax(p); });
  p.el.addEventListener("contextmenu", (e) => { if (p.t.look === "bare" && e.target === p.el) { e.preventDefault(); focus(p); winMenu(e, p); } });
  constrain(p); apply(p); focus(p); return p;
}

async function sendToDisplay(p) {
  const ds = await window.feed.listDisplays(); const list = $("#dlist"); list.replaceChildren();
  ds.forEach((d, i) => {
    const label = `Screen ${i + 1}  (${d.w}×${d.h})${d.primary ? "  · main" : ""}`;
    const go = async (full) => { $("#ddlg").close(); const t = p.t; t.display = d.id; t.full = full;
      p.task.remove(); p.el.remove(); wins.delete(t.id); renumber(); detachedTiles.set(t.id, t); $("#empty").hidden = wins.size > 0 || detachedTiles.size > 0;
      await window.feed.saveTiles([...[...wins.values()].map((q) => q.t), ...detachedTiles.values()]);
      if (!(await window.feed.detachTile(t.id, d.id))) { detachedTiles.delete(t.id); t.display = null; openTile(t); } };
    list.append(el("div", { className: "dlrow" },
      el("button", { type: "button", className: "dispbtn", textContent: "⛶ Full-screen · " + label, onclick: () => go(true) }),
      el("button", { type: "button", className: "winbtn", textContent: "▭ Window", title: "Normal resizable window on this screen", onclick: () => go(false) })));
  });
  $("#ddlg").showModal();
}
window.feed.onReturned(({ id, url, wb }) => { const t = detachedTiles.get(id); if (!t) return; detachedTiles.delete(id); t.url = url; t.display = null; if (wb) t.wb = wb; openTile(t); persist(true); });

// ---- bare windows, menus, zen ----
const setLook = (p, look) => { p.t.look = look; constrain(p); apply(p); persist(true); };
const setFrame = (p, f) => { p.t.frame = f; p.t.look = "bare"; apply(p); persist(true); };
function closeMenu() { $("#menu")?.remove(); }
function menu(e, items) {
  closeMenu(); const m = el("div", { id: "menu" });
  items.forEach(([label, fn, on]) => { const b = el("button", { type: "button", textContent: label }); if (on) b.classList.add("on"); b.onclick = () => { closeMenu(); fn(); }; m.append(b); });
  document.body.append(m);
  Object.assign(m.style, { left: Math.max(4, Math.min(e.clientX, innerWidth - m.offsetWidth - 4)) + "px", top: Math.max(4, Math.min(e.clientY, innerHeight - m.offsetHeight - 4)) + "px" });
}
const winMenu = (e, p) => menu(e, [
  [p.t.look === "bare" ? "Show controls" : "Hide controls", () => setLook(p, p.t.look === "bare" ? "normal" : "bare")],
  ["Frame: line", () => setFrame(p, "line"), p.t.frame === "line"], ["Frame: TV", () => setFrame(p, "tv"), p.t.frame === "tv"], ["Frame: CRT", () => setFrame(p, "crt"), p.t.frame === "crt"],
  ["Frame: panel", () => setFrame(p, "panel"), p.t.frame === "panel"], ["Frame: none", () => setFrame(p, "none"), p.t.frame === "none"],
  ["Mute / unmute", () => p.mute.click()], ["Send to monitor…", () => sendToDisplay(p)],
  [p.t.g.max ? "Restore size" : "Maximize", () => toggleMax(p)], ["Minimize", () => minimize(p)], ["Remove tile…", () => p.remove()]]);
async function toggleFs() { const on = await window.feed.toggleFullscreen(); document.body.classList.toggle("fs", !!on); }
// Stream-safe audio. Entering OBS mode mutes every tile (you then unmute only what is safe to broadcast); leaving restores what you had.
// F10 is a panic mute: everything silent at once, press again to go back to exactly where you were.
const holds = { obs: null, panic: null };
const setMuted = (p, m) => { if (!p.isReady()) return; p.wv.setAudioMuted(m); p.mute.textContent = m ? "🔇" : "🔊"; };
function holdMute(kind, on) {
  if (on) { if (holds[kind]) return; holds[kind] = new Map([...wins.values()].map((p) => [p.t.id, p.isReady() ? p.wv.isAudioMuted() : false])); wins.forEach((p) => setMuted(p, true)); }
  else { const snap = holds[kind]; if (!snap) return; holds[kind] = null; wins.forEach((p) => { if (snap.has(p.t.id)) setMuted(p, snap.get(p.t.id)); }); }
}
const panicMute = () => { holdMute("panic", !holds.panic); $("#msg").textContent = holds.panic ? "Panic mute on: everything is silent (F10 to restore)" : ""; };
// ---- layouts: named saves and automatic snapshots, so closing everything by accident is recoverable ----
const when = (ts) => new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
async function showLayouts(note) {
  const all = await window.feed.listLayouts(), pend = (all.find((x) => x.pending !== undefined) || {}).pending || 0, ls = all.filter((x) => x.id);
  $("#lnote").textContent = note || "Save the windows you have open now, or bring back an earlier set. A safety copy is also kept automatically when you close the app or remove a window.";
  $("#lwipe").hidden = !pend; $("#lwipe").textContent = `Wipe ${pend} removed login${pend === 1 ? "" : "s"}`;
  $("#llist").replaceChildren(...(ls.length ? ls : [null]).map((l) => {
    if (!l) return el("small", { textContent: "Nothing saved yet." });
    const restore = el("button", { type: "button", textContent: "Restore", title: "Replace the current windows with this set (the current set is saved first)" });
    restore.onclick = async () => { await persistNow(); await window.feed.restoreLayout(l.id); };
    const del = el("button", { type: "button", textContent: "✕", title: "Delete this saved layout" }); del.onclick = async () => { await window.feed.deleteLayout(l.id); showLayouts(); };
    return el("div", { className: "lrow" }, el("div", { className: "linfo", title: l.names.join(", ") }, el("b", { textContent: (l.auto ? "Auto · " : "") + l.name }), el("small", { textContent: `${when(l.ts)} · ${l.count} window${l.count === 1 ? "" : "s"}: ${l.names.slice(0, 4).join(", ")}${l.count > 4 ? "…" : ""}` })), restore, del);
  }));
  if (!$("#ldlg").open) $("#ldlg").showModal();
}
const persistNow = () => window.feed.saveTiles([...[...wins.values()].map((p) => p.t), ...detachedTiles.values()]);
$("#layouts").onclick = () => showLayouts();
$("#lsave").onclick = async () => { await persistNow(); await window.feed.saveLayout($("#lname").value); $("#lname").value = ""; showLayouts(); };
$("#lwipe").onclick = async () => { if (confirm("Delete the saved logins of windows you removed? Layouts that include them will bring them back signed out.")) { await window.feed.wipeRemoved(); showLayouts(); } };

// feed the on-air panel (a separate window) and obey its buttons
setInterval(() => { let n = 0; window.feed.sendOnAir({ panic: !!holds.panic, obs: document.body.classList.contains("obs"),
  tiles: [...wins.values()].map((p) => { const ok = p.isReady(); return { id: p.t.id, n: ++n, name: String(p.t.name).slice(0, 40), muted: ok ? p.wv.isAudioMuted() : false, audible: ok ? p.wv.isCurrentlyAudible() : false }; }) }); }, 700);
window.feed.onOnAirCmd((c) => { if (c.type === "panic") panicMute(); else if (c.type === "toggle") { const p = wins.get(c.id); if (p && p.isReady()) setMuted(p, !p.wv.isAudioMuted()); } });
// OBS mode: fixed 16:9 canvas, no bars, solid backdrop, so one Window Capture grabs the whole wall
const OBS_SIZES = { "1280×720": [1280, 720], "1920×1080": [1920, 1080], "2560×1440": [2560, 1440] };
let obsPrevZen = false;
async function setObs(on, size = [1280, 720], bg = "dark") {
  const r = await window.feed.obsMode(on, size[0], size[1]); const b = document.body;
  if (on) { obsPrevZen = b.classList.contains("zen"); holdMute("obs", true); setZen(true); b.classList.add("obs"); b.classList.toggle("obs-green", bg === "green");
    $("#msg").textContent = r && r.scaled ? `OBS canvas ${r.w}×${r.h} (scaled down to fit this screen)` : ""; }
  else { b.classList.remove("obs", "obs-green"); holdMute("obs", false); setZen(obsPrevZen); }
  dispatchEvent(new Event("resize")); return r;
}
const obsOn = () => document.body.classList.contains("obs");
function setZen(on) { document.body.classList.toggle("zen", on); dispatchEvent(new Event("resize")); }
function bareAll() { const toBare = [...wins.values()].some((p) => p.t.look !== "bare"); wins.forEach((p) => { p.t.look = toBare ? "bare" : "normal"; constrain(p); apply(p); }); persist(true); }
addEventListener("pointerdown", (e) => { if (!e.target.closest("#menu")) closeMenu(); }, true);
addEventListener("keydown", (e) => { if (e.key === "F9") { e.preventDefault(); setObs(!obsOn()); return; } if (e.key === "F10") { e.preventDefault(); panicMute(); return; } if (e.key === "Escape" && obsOn()) { setObs(false); return; } if (e.key === "Escape") { closeMenu(); if (document.body.classList.contains("fs")) toggleFs(); if (document.body.classList.contains("zen")) setZen(false); } });
$("#desk").addEventListener("contextmenu", (e) => { if (e.target !== $("#desk")) return; e.preventDefault();
  menu(e, [["Add tile…", () => $("#add").click()], ["Wall layout", () => arrange("wall")], ["Loft layout (scattered)", () => arrange("loft")], ["Even grid", () => arrange("tile")], ["Cascade windows", () => arrange("cascade")],
    ["Hide / show all title bars", bareAll], ["Layouts: save or restore windows…", () => showLayouts()], ["Schedule…", showSchedule], ["On-air panel (what is audible)", () => window.feed.openOnAir()], [holds.panic ? "Panic mute: restore sound (F10)" : "Panic mute everything (F10)", panicMute],
    ["Backdrop colors…", showBackdrop],
    ...(obsOn() ? [["Leave OBS mode", () => setObs(false)]] : [["OBS mode 1280×720", () => setObs(true, OBS_SIZES["1280×720"])], ["OBS mode 1920×1080", () => setObs(true, OBS_SIZES["1920×1080"])], ["OBS mode 1920×1080, green backdrop", () => setObs(true, OBS_SIZES["1920×1080"], "green")]]), [document.body.classList.contains("fs") ? "Leave full screen" : "Full screen (whole display)", toggleFs], [document.body.classList.contains("auto") ? "Always show top and bottom bars" : "Auto-hide top and bottom bars", () => setAuto(!document.body.classList.contains("auto"))], [document.body.classList.contains("zen") ? "Exit zen mode" : "Zen mode (hide bars)", () => setZen(!document.body.classList.contains("zen"))]]); });
$("#onair").onclick = () => window.feed.openOnAir(); $("#obs").onclick = () => setObs(!obsOn()); $("#bareall").onclick = bareAll; $("#fs").onclick = toggleFs; $("#zen").onclick = () => setZen(true);

// backdrop: gradient or colors behind the windows; applies in OBS mode too (green key still wins)
const BACKDROPS = { "Sky": ["#cfe8ff", "#7fb6e6", 160], "Dusk": ["#2b3a67", "#c9748a", 160], "Amber": ["#f3d9a4", "#c98a3c", 160], "Mint": ["#d4f2e4", "#6fb89a", 160], "Slate": ["#3a4452", "#1a1f27", 160], "Midnight": ["#0f1a33", "#02040a", 160], "Plum": ["#4a2c5a", "#14081c", 160], "Paper": ["#f4f1ea", "#d9d3c4", 160] };
function setBackdrop(c, save = true) {
  const b = document.body;
  if (!c) { b.classList.remove("bgset"); b.style.removeProperty("--deskbg"); if (save) try { delete localStorage.bg; } catch {} }
  else { b.style.setProperty("--deskbg", `linear-gradient(${c[2]}deg,${c[0]},${c[1]})`); b.classList.add("bgset"); if (save) try { localStorage.bg = JSON.stringify(c); } catch {} }
  document.querySelectorAll("#bgsw button").forEach((x) => x.classList.toggle("on", !!c && BACKDROPS[x.textContent] && BACKDROPS[x.textContent].join() === c.join()));
}
function showBackdrop() {
  const sw = $("#bgsw"); sw.innerHTML = "";
  for (const [n, c] of Object.entries(BACKDROPS)) { const x = document.createElement("button"); x.type = "button"; x.textContent = n; x.style.background = `linear-gradient(${c[2]}deg,${c[0]},${c[1]})`;
    x.onclick = () => { $("#bgc1").value = c[0]; $("#bgc2").value = c[1]; $("#bga").value = c[2]; setBackdrop(c); }; sw.appendChild(x); }
  let cur = null; try { cur = JSON.parse(localStorage.bg || "null"); } catch {}
  if (cur) { $("#bgc1").value = cur[0]; $("#bgc2").value = cur[1]; $("#bga").value = cur[2]; }
  setBackdrop(cur, false); $("#bgdlg").showModal();
}
const custom = () => setBackdrop([$("#bgc1").value, $("#bgc2").value, +$("#bga").value]);
["#bgc1", "#bgc2", "#bga"].forEach((q) => $(q).addEventListener("input", custom));
$("#bgreset").onclick = () => setBackdrop(null);
$("#backdrop").onclick = showBackdrop;
try { const c = JSON.parse(localStorage.bg || "null"); if (c) setBackdrop(c, false); } catch {}

// ---- schedule: at the start time a tile switches to a page, at the end it returns to what it showed ----
const DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; let slots = []; const slotNow = () => (window.__now ? new Date(window.__now) : new Date());
const mins = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3);
function slotActive(x, d = slotNow()) {
  const m = d.getHours() * 60 + d.getMinutes(), a = mins(x.start), b = mins(x.end), day = d.getDay(), prev = (day + 6) % 7, has = (n) => !x.days.length || x.days.includes(n);
  return a < b ? has(day) && m >= a && m < b : (has(day) && m >= a) || (has(prev) && m < b);   // overnight slots belong to the day they start on
}
const saveSlots = () => window.feed.saveSchedule(slots);
const slotRun = {};   // slot id -> "live" | "dismissed", for new-window slots (this run only)
const isLive = (x) => x.spawn ? slotRun[x.id] === "live" && wins.has(x.tile) : !!x.home;
function closeSpawned(p) { p.task.remove(); p.el.remove(); wins.delete(p.t.id); if (focused === p) focused = null; renumber(); wins.forEach(apply); persist(true); $("#empty").hidden = wins.size > 0; }
function spawnSlot(x) {
  const d = desk(), host = (() => { try { return new URL(x.url).host; } catch { return "Show"; } })();
  const p = openTile({ id: x.tile, name: (x.label || host).slice(0, 60), url: x.url, look: "bare", frame: FRAMES[wins.size % FRAMES.length],
    g: { x: Math.round(d.width * .2), y: Math.round(d.height * .1), w: Math.round(d.width * .6), h: Math.round(d.height * .7), min: false, max: x.show === "max" } });
  p.wv.addEventListener("dom-ready", () => setMuted(p, !x.unmute || !!holds.panic), { once: true });
  focus(p); return p;
}
function runSlots() {
  let changed = false;
  for (const x of slots) {
    const on = slotActive(x), p = wins.get(x.tile);
    if (x.spawn) {   // a window that opens for the show and closes when it ends
      if (on) {
        if (p) { if (!slotRun[x.id]) slotRun[x.id] = "live"; }                    // already open (restored after a restart)
        else if (slotRun[x.id] === "live") slotRun[x.id] = "dismissed";             // you closed it during the show: leave it closed
        else if (!slotRun[x.id]) { spawnSlot(x); slotRun[x.id] = "live"; changed = true; }
      } else { if (p) { closeSpawned(p); changed = true; } delete slotRun[x.id]; }
      continue;
    }
    const live = !!x.home; if (!p || !p.isReady() || on === live) continue;
    if (on) { x.home = p.t.url; p.wv.loadURL(x.url); if (x.unmute && !holds.panic) setMuted(p, false);
      if (x.show) { if (x.show === "max" && !p.t.g.max) { p.prev = { ...p.t.g }; p.t.g.max = true; p.slotMax = true; } focus(p); } }
    else { if (x.unmute) setMuted(p, true); p.wv.loadURL(x.home); x.home = null; if (p.slotMax) { p.t.g.max = false; p.slotMax = false; apply(p); persist(); } }
    changed = true;
  }
  if (changed) { saveSlots(); if ($("#sdlg").open) drawSlots(); }
  drawBanner();
}
function drawSlots() {
  const L = $("#slist"); L.innerHTML = ""; const nm = (id) => { const p = wins.get(id); return p ? p.t.name : "(removed window)"; };
  const st = $("#stile"), keep = st.value || "__new"; st.innerHTML = ""; st.append(el("option", { value: "__new", textContent: "＋ New window (opens for the show)" })); wins.forEach((p) => st.append(el("option", { value: p.t.id, textContent: p.t.name })));
  st.value = [...st.options].some((o) => o.value === keep) ? keep : "__new";
  if (!slots.length) L.append(el("small", { textContent: "No slots yet." }));
  for (const x of slots) {
    const days = !x.days.length || x.days.length === 7 ? "every day" : x.days.map((d) => DAYN[d]).join(" "), host = (() => { try { return new URL(x.url).host; } catch { return x.url; } })(), gone = !x.spawn && !wins.has(x.tile);
    const where = x.spawn ? "new window" : nm(x.tile);
    L.append(el("div", { className: "sitem" + (isLive(x) ? " live" : "") + (gone ? " gone" : "") }, el("span", { className: "linfo" }, el("b", { textContent: `${x.start}–${x.end}  ${x.label || where}` }), el("small", { textContent: gone ? "⚠ That window was removed, so this slot can't run. Remove it and add it again." : `${x.label ? where + " · " : ""}${host} · ${days}${x.unmute ? " · unmuted" : ""}` })),
      el("button", { type: "button", textContent: "Remove", onclick: () => { const p = wins.get(x.tile); if (x.spawn) { if (p && slotRun[x.id]) closeSpawned(p); delete slotRun[x.id]; } else if (x.home && p && p.isReady()) { p.wv.loadURL(x.home); if (p.slotMax) { p.t.g.max = false; p.slotMax = false; apply(p); } } slots = slots.filter((y) => y !== x); saveSlots(); drawSlots(); drawBanner(); } })));
  }
  $("#snow").textContent = "Now " + slotNow().toTimeString().slice(0, 5);
}
function showSchedule() {
  const D = $("#sdays"); if (!D.children.length) [1, 2, 3, 4, 5, 6, 0].forEach((n) => D.append(el("label", {}, el("input", { type: "checkbox", value: n, checked: true }), DAYN[n])));
  drawSlots(); $("#sdlg").showModal();
}
$("#sadd").onclick = () => {
  let u = normUrl($("#surl").value); let tile = $("#stile").value; const a = $("#sfrom").value, b = $("#sto").value, spawn = tile === "__new";
  if (!tile || !u || !a || !b || a === b) { $("#snow").textContent = "Pick a window, a page and two different times."; return; }
  if (spawn) tile = newId();
  const days = [...document.querySelectorAll("#sdays input:checked")].map((c) => +c.value);
  slots.push({ id: newId(), tile, url: u, start: a, end: b, days: days.length === 7 ? [] : days, unmute: $("#sunm").checked, spawn, show: $("#sshow").value, label: $("#stitle").value.trim().slice(0, 60), home: null });
  $("#stitle").value = ""; $("#surl").value = ""; saveSlots(); runSlots(); drawSlots(); drawBanner();
};
// banner: NOW / NEXT lines from the schedule, crawling when they don't fit
const fmt12 = (hm) => { let h = +hm.slice(0, 2); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${h}:${hm.slice(3)} ${ap}`; };
function nextStart(x, now) {
  for (let o = 0; o < 8; o++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + o, +x.start.slice(0, 2), +x.start.slice(3)); if (d > now && (!x.days.length || x.days.includes(d.getDay()))) return d; }
  return null;
}
function drawBanner() {
  const B = $("#banner"), now = slotNow(); let on = true; try { on = localStorage.ban !== "0"; } catch {}
  const title = (x) => x.label || (wins.get(x.tile) ? wins.get(x.tile).t.name : "Programming"), parts = [];
  slots.filter((x) => slotActive(x, now) && isLive(x)).forEach((x) => parts.push(`<span class="now">Now playing: ${esc(title(x))}</span> <small>until ${fmt12(x.end)}</small>`));
  const today = now.toDateString(), tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString();
  slots.map((x) => [x, nextStart(x, now)]).filter((a) => a[1]).sort((a, b) => a[1] - b[1]).slice(0, 4).forEach(([x, d]) => {
    const when = d.toDateString() === today ? "" : d.toDateString() === tmr ? "Tomorrow " : DAYN[d.getDay()] + " "; parts.push(`Next: ${when}${fmt12(x.start)} ${esc(title(x))}`); });
  const show = on && parts.length > 0, was = document.body.classList.contains("ban"); B.hidden = !show; document.body.classList.toggle("ban", show);
  if (show !== was) dispatchEvent(new Event("resize"));
  if (!show) return;
  const T = $("#bantrack"), html = parts.join('<span class="sep">◆</span>');
  if (T.dataset.h !== html) { T.dataset.h = html; T.innerHTML = html; T.classList.remove("crawl"); }
  requestAnimationFrame(() => { const over = T.scrollWidth > $("#banclip").clientWidth; T.classList.toggle("crawl", over); if (over) T.style.setProperty("--bandur", Math.max(20, Math.round(T.scrollWidth / 70)) + "s"); });
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
{ let on = true; try { on = localStorage.ban !== "0"; } catch {} $("#sban").checked = on; }
$("#sban").onchange = () => { try { localStorage.ban = $("#sban").checked ? "1" : "0"; } catch {} drawBanner(); };
$("#sched").onclick = showSchedule;
window.feed.loadSchedule().then((l) => { slots = l; drawBanner(); setTimeout(runSlots, 2500); setInterval(runSlots, 15000); });

// "loft": mismatched sizes scattered like different monitors on a wall, not an even grid
const LOFT = { 1: [[.18, .1, .64, .78]], 2: [[.04, .1, .56, .76], [.64, .2, .32, .5]],
  3: [[.04, .08, .5, .62], [.58, .05, .38, .4], [.6, .52, .24, .4]],
  4: [[.04, .06, .46, .58], [.54, .04, .28, .36], [.8, .12, .17, .32], [.54, .46, .3, .48]],
  5: [[.04, .06, .44, .56], [.52, .04, .26, .34], [.8, .1, .17, .3], [.52, .44, .3, .5], [.06, .68, .28, .28]],
  6: [[.04, .06, .42, .54], [.5, .04, .24, .32], [.78, .08, .19, .3], [.5, .42, .28, .5], [.82, .46, .14, .44], [.06, .66, .28, .3]],
  7: [[.04, .06, .4, .52], [.48, .04, .24, .3], [.76, .08, .2, .3], [.5, .4, .26, .52], [.8, .44, .15, .44], [.06, .64, .26, .3], [.34, .66, .13, .26]] };
// "wall": the Elementary look. Screens hung in tidy, aligned rows with a small even gap; a wider screen leads when the count is odd.
function wallRects(n, d) {
  const gap = 8, rows = n <= 3 ? 1 : n <= 8 ? 2 : 3, per = [], base = Math.floor(n / rows); let extra = n - base * rows;
  for (let i = 0; i < rows; i++) per.push(base + (i < extra ? 1 : 0));
  const h = (d.height - gap * (rows + 1)) / rows, out = [];
  per.forEach((c, ri) => { const w = (d.width - gap * (c + 1)) / c; for (let ci = 0; ci < c; ci++) out.push([gap + ci * (w + gap), gap + ri * (h + gap), w, h]); });
  return out;
}
function arrange(kind) {
  const list = [...wins.values()].filter((p) => !p.t.g.min), d = desk(); if (!list.length) return;
  if (kind === "loft" && list.length > 7) kind = "tile";
  list.forEach((p, i) => { const g = p.t.g; g.max = false;
    if (kind === "wall") { const s = wallRects(list.length, d)[i]; Object.assign(g, { x: s[0], y: s[1], w: s[2], h: s[3] }); }
    else if (kind === "loft") { const s = LOFT[list.length][i]; Object.assign(g, { x: s[0] * d.width, y: s[1] * d.height, w: s[2] * d.width, h: s[3] * d.height }); }
    else if (kind === "tile") { const cols = Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / cols), w = d.width / cols, h = d.height / rows;
      Object.assign(g, { x: (i % cols) * w + 3, y: Math.floor(i / cols) * h + 3, w: w - 6, h: h - 6 }); }
    else Object.assign(g, { x: 24 + i * 34, y: 16 + i * 30, w: Math.min(640, d.width - 60), h: Math.min(460, d.height - 40) });
    p.z = ++Z; constrain(p); apply(p); });
  persist(true);
}
addEventListener("resize", () => wins.forEach((p) => { constrain(p); apply(p); }));
$("#tile").onclick = () => arrange("wall"); $("#grid").onclick = () => arrange("loft"); $("#cascade").onclick = () => arrange("cascade");
let allMuted = false;
$("#muteall").onclick = () => { allMuted = !allMuted; wins.forEach((p) => { if (p.isReady()) { p.wv.setAudioMuted(allMuted); p.mute.textContent = allMuted ? "🔇" : "🔊"; } }); $("#muteall").textContent = allMuted ? "🔊 Unmute all" : "🔇 Mute all"; };

$("#preset").replaceChildren(...PRESETS.map(([n, u]) => el("option", { textContent: n, value: u })));
$("#preset").onchange = () => { const o = $("#preset").selectedOptions[0]; if (o.value) { $("#nm").value = o.textContent; $("#url").value = o.value; } };
$("#add").onclick = () => { $("#nm").value = $("#url").value = ""; $("#preset").selectedIndex = 0; $("#dlg").showModal(); };
const addTile = (name, u) => openTile({ id: newId(), name: name.slice(0, 60), url: u, look: "bare", frame: FRAMES[wins.size % FRAMES.length] });
$("#ok").onclick = () => { const u = normUrl($("#url").value); if (!u) { $("#msg").textContent = "That doesn't look like an http(s) address."; return; }
  addTile($("#nm").value.trim() || new URL(u).hostname, u); persist(true); $("#msg").textContent = ""; };
// one click: a themed wall of public-data screens, laid out as a wall
$("#aset").onclick = () => { $("#dlg").close(); AMBIENT_SET.forEach((n) => { const u = PRESETS.find((x) => x[0] === n)[1]; addTile(n.replace(/^— (Ambient|News): /, ""), u); }); arrange("wall"); persist(true); };

$("#ambient").onclick = () => { const on = document.body.classList.toggle("ambient"); try { localStorage.ambient = on ? "1" : "0"; } catch {} };
try { if (localStorage.ambient === "1") document.body.classList.add("ambient"); } catch {}
(async () => { tiles = await window.feed.loadTiles();
  tiles.forEach((t) => { if (t.detached) detachedTiles.set(t.id, t); else { t.display = null; openTile(t); } });
  $("#empty").hidden = wins.size > 0 || detachedTiles.size > 0;
  if (!wins.size && !detachedTiles.size) { const ls = (await window.feed.listLayouts()).filter((x) => x.id); if (ls.length) showLayouts("No windows are open. Pick a saved layout to bring them back, or close this and start fresh."); } })();

// keyboard focus for dialogs: a page inside a tile can keep grabbing focus (autofocus, auto-refresh), so typing in a dialog goes nowhere.
// Take focus back to the dialog when it opens, and again if a tile steals it while a dialog is open.
{ let lastField = null; const orig = HTMLDialogElement.prototype.showModal;
  const grab = (d) => { window.feed.focusHost(); setTimeout(() => { try { const f = lastField && d.contains(lastField) ? lastField : d.querySelector("input:not([type=checkbox]):not([type=color]):not([type=range]),select,textarea,button"); if (f) f.focus(); } catch {} }, 0); };
  HTMLDialogElement.prototype.showModal = function () { orig.call(this); lastField = null; grab(this); };
  document.addEventListener("focusin", (e) => { if (e.target.closest && e.target.closest("dialog[open]")) lastField = e.target; });
  setInterval(() => { const d = document.querySelector("dialog[open]"); if (d && document.activeElement && document.activeElement.tagName === "WEBVIEW") grab(d); }, 300); }
