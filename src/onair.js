"use strict";
const rows = document.getElementById("rows"), st = document.getElementById("st"), panic = document.getElementById("panic");
panic.onclick = () => window.onair.cmd({ type: "panic" });
window.onair.onState((s) => {
  panic.classList.toggle("on", !!s.panic); panic.textContent = s.panic ? "Restore sound" : "Panic mute";
  const live = s.tiles.filter((t) => t.audible && !t.muted).length;
  st.textContent = live ? `${live} going out` : (s.obs ? "OBS mode · silent" : "Silent");
  rows.replaceChildren(...(s.tiles.length ? s.tiles : [null]).map((t) => {
    if (!t) { const d = document.createElement("div"); d.id = "empty"; d.textContent = "No windows on the desktop."; return d; }
    const r = document.createElement("div"); r.className = "row" + (t.audible && !t.muted ? " live" : t.audible ? " heard" : "") + (t.muted ? " muted" : "");
    const dot = document.createElement("span"); dot.className = "dot";
    const nm = document.createElement("span"); nm.className = "nm"; nm.textContent = t.n + " " + t.name;
    const b = document.createElement("button"); b.textContent = t.muted ? "🔇" : "🔊"; b.onclick = () => window.onair.cmd({ type: "toggle", id: t.id });
    r.append(dot, nm, b); return r;
  }));
});
