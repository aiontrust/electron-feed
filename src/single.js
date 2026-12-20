"use strict";
const $ = (s) => document.querySelector(s);
try { if (localStorage.ambient === "1") document.body.classList.add("ambient"); } catch {}
const id = new URLSearchParams(location.search).get("tile");
(async () => {
  const t = (await window.feed.loadTiles()).find((x) => x.id === id);
  if (!t) { document.body.textContent = "Tile not found."; return; }
  if (t.look === "bare") document.body.classList.add("bare", "f-" + (t.frame || "line"));
  $("#nm").textContent = t.name; document.title = t.name;
  const wv = document.createElement("webview");
  wv.setAttribute("partition", `persist:tile-${t.id}`); wv.setAttribute("src", t.url); $("#stage").append(wv);
  let ready = false; wv.addEventListener("dom-ready", () => { ready = true; });
  const sync = (e) => { if (e.url && /^https?:/.test(e.url)) window.feed.updateTileUrl(t.id, e.url); };
  wv.addEventListener("did-navigate", sync); wv.addEventListener("did-navigate-in-page", (e) => { if (e.isMainFrame) sync(e); });
  $("#mute").onclick = () => { if (!ready) return; const m = !wv.isAudioMuted(); wv.setAudioMuted(m); $("#mute").textContent = m ? "🔇" : "🔊"; };
  const back = () => window.feed.attachTile(t.id);
  $("#back").onclick = back; addEventListener("keydown", (e) => { if (e.key === "Escape") back(); });
  // the control strip only shows while the mouse is moving
  let hide; const wake = () => { document.body.classList.add("hud"); clearTimeout(hide); hide = setTimeout(() => document.body.classList.remove("hud"), 2200); };
  addEventListener("mousemove", wake); wake();
})();
