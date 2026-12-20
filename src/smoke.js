"use strict";
// Test hook (only runs when FEED_SMOKE is set): drives the UI in-process and prints results as JSON.
const { app, session, BrowserWindow } = require("electron");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = (win, { detached }) => {
  const phase = process.env.FEED_SMOKE;                      // "1" = full run, "restore" = relaunch check
  const srv = http.createServer((req, res) => {
    res.setHeader("content-type", "text/html");
    res.end(`<title>${req.url}</title><script>document.cookie="who="+location.pathname.slice(1)+";max-age=999999"<\/script><body>page ${req.url}`);
  }).listen(phase === "restore" ? Number(process.env.FEED_PORT) : 0, "127.0.0.1", async () => {
    const port = srv.address().port, ev = (js, w = win) => w.webContents.executeJavaScript(js);
    const tilesFile = () => JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "tiles.json"), "utf8"));
    win.webContents.once("did-finish-load", async () => {
      const out = {};
      try {
        if (phase === "restore") {
          await wait(3000);
          out.restoreWindows = BrowserWindow.getAllWindows().length; out.restoreDetached = [...detached.keys()].length;
          out.restoreDesktopWins = await ev(`document.querySelectorAll(".win").length`);
          const d = [...detached.values()][0]; out.restoreSingleText = d ? await ev(`document.querySelector("webview").executeJavaScript("document.body.innerText")`, d.win) : null;
        } else {
          await ev(`(async()=>{ for (const n of ["a","b"]) { document.querySelector("#add").click(); document.querySelector("#nm").value=n; document.querySelector("#url").value="http://127.0.0.1:${port}/"+n; document.querySelector("#ok").click(); document.querySelector("#dlg").close(); } })()`);
          await wait(2500);
          out.windows = await ev(`document.querySelectorAll(".win").length`);
          out.pageText = await ev(`Promise.all([...document.querySelectorAll("webview")].map(w=>w.executeJavaScript("document.body.innerText")))`);
          out.emptyVisible = await ev(`getComputedStyle(document.querySelector("#empty")).display`);
          const parts = await ev(`[...document.querySelectorAll("webview")].map(w=>w.getAttribute("partition"))`);
          out.cookies = {}; for (const p of parts) out.cookies[p] = (await session.fromPartition(p).cookies.get({})).map((c) => `${c.name}=${c.value}`);
          out.isolated = parts[0] !== parts[1];

          // --- send tile "a" to a monitor ---
          await ev(`document.querySelectorAll('.win')[0].querySelector('button[title="Send to a monitor"]').click()`);
          await wait(500);
          out.displayButtons = await ev(`document.querySelectorAll("#dlist .dispbtn").length`);
          await ev(`document.querySelector("#dlist .dispbtn").click()`);
          await wait(3500);
          out.afterDetach = { desktopWins: await ev(`document.querySelectorAll(".win").length`), osWindows: BrowserWindow.getAllWindows().length, detachedMain: detached.size };
          const d = [...detached.values()][0];
          if (d) {
            out.detachedUrl = path.basename(d.win.webContents.getURL().split("?")[0]);
            out.detachedPartition = await ev(`document.querySelector("webview").getAttribute("partition")`, d.win);
            out.detachedText = await ev(`document.querySelector("webview").executeJavaScript("document.body.innerText")`, d.win);
            out.detachedFullscreen = d.win.isFullScreen();
            out.savedDisplay = tilesFile().map((t) => [t.name, t.display != null]);
            out.sameSessionKept = (await session.fromPartition(out.detachedPartition).cookies.get({})).map((c) => c.value);
          }
          if (phase === "1") {                               // return via the button in the detached window
            await ev(`document.querySelector("#back").click()`, d.win); await wait(2500);
            out.afterReturn = { desktopWins: await ev(`document.querySelectorAll(".win").length`), osWindows: BrowserWindow.getAllWindows().length, detachedMain: detached.size };
            out.savedAfterReturn = tilesFile().map((t) => [t.name, t.display]);
            // send it out again and leave it detached for the relaunch test
            await ev(`document.querySelectorAll('.win')[document.querySelectorAll('.win').length-1].querySelector('button[title="Send to a monitor"]').click()`); await wait(400);
            await ev(`document.querySelector("#dlist .dispbtn").click()`); await wait(3000);
            out.leftDetachedForRelaunch = detached.size;
            fs.writeFileSync("/tmp/ef-port", String(port));
          }
        }
      } catch (e) { out.error = String(e); }
      console.log("SMOKE " + JSON.stringify(out)); srv.close(); app.exit(0);
    });
    if (!win.webContents.isLoading()) win.webContents.emit("did-finish-load");
  });
};
