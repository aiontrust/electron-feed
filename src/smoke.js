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
  }).listen(phase === "restore" || phase === "layouts2" ? Number(process.env.FEED_PORT) : 0, "127.0.0.1", async () => {
    const port = srv.address().port, ev = (js, w = win) => Promise.race([w.webContents.executeJavaScript(js), new Promise((_, rej) => setTimeout(() => rej(new Error("ev timeout: " + js.slice(0, 90))), 15000))]);
    const tilesFile = () => JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "tiles.json"), "utf8"));
    win.webContents.once("did-finish-load", async () => {
      const out = {};
      try {
        if (phase === "layouts") {
          fs.writeFileSync("/tmp/ef-port", String(port));
          await ev(`(window.confirm = () => true, 0)`);
          await ev(`(async()=>{ for (const n of ["a","b"]) { document.querySelector("#add").click(); document.querySelector("#nm").value=n; document.querySelector("#url").value="http://127.0.0.1:${port}/"+n; document.querySelector("#ok").click(); document.querySelector("#dlg").close(); } })()`);
          await wait(2500);
          out.ids = tilesFile().map((t) => t.id);
          out.saved = await ev(`(async()=>{ await persistNow(); document.querySelector("#lname").value="Mine"; return await window.feed.saveLayout("Mine") })()`);
          out.removed = await ev(`(async()=>{ const r=[]; for (const p of [...wins.values()]) r.push(await window.feed.forgetTile(p.t.id)); [...wins.values()].forEach(p=>{p.task.remove();p.el.remove();}); wins.clear(); await persistNow(); return r })()`);
          await wait(500);
          out.afterRemoveTiles = tilesFile().length;
          const list = await ev(`window.feed.listLayouts()`);
          out.layouts = list.filter((x) => x.id).map((x) => [x.name, x.auto, x.count]); out.pending = (list.find((x) => x.pending !== undefined) || {}).pending;
          const c = await session.fromPartition("persist:tile-" + out.ids[0]).cookies.get({ name: "who" }); out.cookieKeptAfterRemove = c.length > 0;
        } else if (phase === "layouts2") {
          await wait(2500);
          out.pickerOpen = await ev(`document.querySelector("#ldlg").open`);
          out.pickerRows = await ev(`[...document.querySelectorAll("#llist .lrow b")].map(b=>b.textContent)`);
          out.noteText = await ev(`document.querySelector("#lnote").textContent`);
          out.restoreClicked = await ev(`(async()=>{ const rows=[...document.querySelectorAll("#llist .lrow")]; const mine=rows.find(r=>r.querySelector("b").textContent==="Mine"); mine.querySelector("button").click(); return !!mine })()`);
          await wait(4500);
          out.winsAfterRestore = await ev(`[...document.querySelectorAll("#tasks .nm")].map(b=>b.textContent)`);
          out.tilesFileAfter = tilesFile().map((t) => t.name);
          const id = tilesFile()[0].id; const c = await session.fromPartition("persist:tile-" + id).cookies.get({ name: "who" }); out.cookieBackAfterRestore = c.length > 0;
          out.stillBare = await ev(`[...document.querySelectorAll(".win")].map(w=>w.classList.contains("bare"))`);
          const list = await ev(`window.feed.listLayouts()`); out.autosAfter = list.filter((x) => x.id && x.auto).length;
        } else if (phase === "dialogfocus") {
          await ev(`(async()=>{ document.querySelector("#add").click(); document.querySelector("#nm").value="a"; document.querySelector("#url").value="http://127.0.0.1:${port}/a"; document.querySelector("#ok").click(); await new Promise(r=>setTimeout(r,300)); return 0 })()`);
          await wait(2000);
          await ev(`document.querySelector("#add").click()`); await wait(400);
          out.onOpen = await ev(`document.activeElement.id`);
          await ev(`(document.querySelector("#url").focus(), 0)`);
          await ev(`(wins.values().next().value.wv.focus(), 0)`); await wait(100);
          out.stolen = await ev(`document.activeElement.tagName`);
          await wait(900);
          out.back = await ev(`({tag:document.activeElement.tagName, id:document.activeElement.id})`);
          out.typed = await ev(`(async()=>{ const u=document.querySelector("#url"); u.value="https://example.com"; return u.value })()`);
        } else if (phase === "backdrop") {
          await wait(1500);
          const bg = () => ev(`getComputedStyle(document.querySelector("#desk")).backgroundImage`);
          out.default = await bg();
          await ev(`document.querySelector("#backdrop").click()`); await wait(300);
          out.open = await ev(`document.querySelector("#bgdlg").open`);
          out.swatches = await ev(`document.querySelectorAll("#bgsw button").length`);
          await ev(`[...document.querySelectorAll("#bgsw button")].find(b=>b.textContent==="Sky").click()`); await wait(200);
          out.sky = await bg(); out.skyOn = await ev(`document.querySelector("#bgsw button.on").textContent`);
          await ev(`(()=>{const c=document.querySelector("#bgc1");c.value="#ff0000";c.dispatchEvent(new Event("input"));return 0})()`); await wait(200);
          out.custom = await bg(); out.saved = await ev(`localStorage.bg`);
          await ev(`(window.feed.obsMode(true,1280,720), document.body.classList.add("obs","zen"), 0)`); await wait(400);
          out.obsKeeps = await bg();
          await ev(`(document.body.classList.add("obs-green"), 0)`); await wait(200);
          out.green = await ev(`getComputedStyle(document.querySelector("#desk")).backgroundColor`);
          await ev(`(document.body.classList.remove("obs-green","obs","zen"), window.feed.obsMode(false), 0)`); await wait(300);
          await ev(`document.querySelector("#bgreset").click()`); await wait(200);
          out.reset = await bg(); out.cleared = await ev(`localStorage.bg === undefined && !document.body.classList.contains("bgset")`);
        } else if (phase === "spawn") {
          await ev(`(async()=>{ for (const n of ["a","b"]) { document.querySelector("#add").click(); document.querySelector("#nm").value=n; document.querySelector("#url").value="http://127.0.0.1:${port}/"+n; document.querySelector("#ok").click(); await new Promise(r=>setTimeout(r,300)); } return 0 })()`);
          await wait(2500);
          const names = () => ev(`[...wins.values()].map(p=>p.t.name)`);
          const at = (h, m) => ev(`(window.__now = new Date(2026,11,21,${h},${m}).getTime(), runSlots(), 0)`);
          out.start = await names();
          await ev(`document.querySelector("#sched").click()`); await wait(300);
          out.defaultChoice = await ev(`document.querySelector("#stile").value`); out.showChoices = await ev(`[...document.querySelectorAll("#sshow option")].map(o=>o.value)`);
          await ev(`(()=>{ const set=(q,v)=>document.querySelector(q).value=v; set("#stile","__new"); set("#sshow","front"); set("#surl","http://127.0.0.1:${port}/otters"); set("#stitle","Otters"); set("#sfrom","22:00"); set("#sto","23:00"); document.querySelector("#sunm").checked=true; document.querySelector("#sadd").click(); return 0 })()`);
          await wait(300);
          out.saved = await ev(`slots.map(x=>[x.spawn,x.show,x.label,x.unmute])`);
          out.beforeStart = await names();
          await at(21, 59); out.at2159 = await names();
          await at(22, 30); await wait(2500);
          out.at2230 = await names(); out.focusedName = await ev(`focused && focused.t.name`); out.taskbar = await ev(`[...document.querySelectorAll("#tasks .nm")].map(b=>b.textContent)`);
          out.url = await ev(`[...wins.values()].find(p=>p.t.name==="Otters").t.url`);
          out.mutedState = await ev(`[...wins.values()].find(p=>p.t.name==="Otters").wv.isAudioMuted()`);
          out.banner = await ev(`document.querySelector("#bantrack").textContent`);
          await at(22, 45); out.stillOne = (await names()).filter((n) => n === "Otters").length;
          await at(23, 30); await wait(300); out.at2330 = await names(); out.bannerAfter = await ev(`document.querySelector("#banner").hidden`);
          // you close the show window yourself: it stays closed until the slot ends
          await at(22, 30); await wait(2000); out.reopened = (await names()).includes("Otters");
          await ev(`(closeSpawned([...wins.values()].find(p=>p.t.name==="Otters")), runSlots(), 0)`); await wait(300);
          out.afterDismiss = (await names()).includes("Otters"); await at(22, 50); out.stillClosed = !(await names()).includes("Otters");
          await at(23, 30); await at(22, 30); await wait(1500); out.nextNightOpens = (await names()).includes("Otters");
          await at(23, 30);
          // existing window, brought to the front at full size, then restored
          await ev(`(slots.length=0, slots.push({id:"aaaaaaaaaaaa", tile:[...wins.values()].find(p=>p.t.name==="a").t.id, url:"http://127.0.0.1:${port}/show", start:"20:00", end:"21:00", days:[], unmute:false, spawn:false, show:"max", label:"A show", home:null}), 0)`);
          await at(20, 30); await wait(2000);
          out.maxAtStart = await ev(`[...wins.values()].find(p=>p.t.name==="a").t.g.max`); out.frontA = await ev(`focused && focused.t.name`);
          await at(21, 30); await wait(1500);
          out.maxAtEnd = await ev(`[...wins.values()].find(p=>p.t.name==="a").t.g.max`); out.backUrl = await ev(`[...wins.values()].find(p=>p.t.name==="a").t.url`);
          // a slot whose window was removed can't run, and the banner must not claim it is playing
          await ev(`(slots.length=0, slots.push({id:"bbbbbbbbbbbb", tile:"cccccccccccc", url:"http://127.0.0.1:${port}/x", start:"20:00", end:"21:00", days:[], unmute:false, spawn:false, show:"front", label:"Ghost show", home:null}), 0)`);
          await at(20, 30); await ev(`document.querySelector("#sched").click()`); await wait(300);
          out.ghostBanner = await ev(`document.querySelector("#bantrack").textContent`); out.ghostRow = await ev(`({gone:document.querySelectorAll(".sitem.gone").length, text:document.querySelector(".sitem small").textContent})`);
        } else if (phase === "schedule") {
          await ev(`(async()=>{ for (const n of ["a","b"]) { document.querySelector("#add").click(); document.querySelector("#nm").value=n; document.querySelector("#url").value="http://127.0.0.1:${port}/"+n; document.querySelector("#ok").click(); await new Promise(r=>setTimeout(r,300)); } return 0 })()`);
          await wait(2500);
          const urlOf = (n) => ev(`[...wins.values()].find(p=>p.t.name==="${n}").t.url`);
          const mutedOf = (n) => ev(`[...wins.values()].find(p=>p.t.name==="${n}").wv.isAudioMuted()`);
          out.before = await urlOf("a");
          await ev(`(window.__now = new Date(2026,11,21,19,0).getTime(), 0)`);
          await ev(`document.querySelector("#sched").click()`); await wait(300);
          out.tileOptions = await ev(`[...document.querySelectorAll("#stile option")].map(o=>o.textContent)`);
          out.rejectsEmpty = await ev(`(document.querySelector("#sadd").click(), slots.length)`);
          await ev(`(()=>{ const set=(q,v)=>document.querySelector(q).value=v; set("#stile", [...wins.values()].find(p=>p.t.name==="a").t.id); set("#surl","http://127.0.0.1:${port}/show"); set("#stitle","Night of the Living Dead"); set("#sfrom","20:00"); set("#sto","21:00"); document.querySelector("#sunm").checked=true; document.querySelectorAll("#sdays input").forEach(c=>c.checked=true); document.querySelector("#sadd").click(); return 0 })()`);
          await wait(1500);
          out.slots = await ev(`slots.length`); out.idleAt19 = await urlOf("a");
          out.banner19 = await ev(`({hidden:document.querySelector("#banner").hidden, text:document.querySelector("#bantrack").textContent, ban:document.body.classList.contains("ban"), deskGap:Math.round(innerHeight-document.querySelector("#desk").getBoundingClientRect().bottom)})`);
          await ev(`(window.__now = new Date(2026,11,21,20,30).getTime(), runSlots(), 0)`); await wait(2000);
          out.liveAt2030 = await urlOf("a"); out.otherUntouched = await urlOf("b"); out.unmutedLive = !(await mutedOf("a")); out.listLive = await ev(`document.querySelectorAll(".sitem.live").length`);
          if (process.env.FEED_SHOT) { await wait(300); fs.writeFileSync(process.env.FEED_SHOT, (await win.webContents.capturePage()).toPNG()); }
          out.banner2030 = await ev(`document.querySelector("#bantrack").textContent`);
          out.persisted = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "schedule.json"), "utf8")).map((x) => [x.start, x.end, !!x.home]);
          await ev(`(window.__now = new Date(2026,11,21,21,5).getTime(), runSlots(), 0)`); await wait(2000);
          out.backAt2105 = await urlOf("a"); out.remuted = await mutedOf("a");
          await ev(`(window.__now = new Date(2026,11,21,23,30).getTime(), runSlots(), 0)`); await wait(500);
          out.noChangeAfter = await urlOf("a");
          out.overnight = await ev(`(()=>{ const x={start:"22:00",end:"02:00",days:[1]}; const d=(day,h)=>{const t=new Date(2026,11,21+((day+7-1)%7),h,0); return slotActive(x,t)}; return [d(1,23), d(2,1), d(2,3), d(3,1)] })()`);
          await ev(`(window.__now = new Date(2026,11,21,18,0).getTime(), document.querySelector("#sban").checked=false, document.querySelector("#sban").dispatchEvent(new Event("change")), 0)`);
          out.bannerOff = await ev(`({hidden:document.querySelector("#banner").hidden, ban:document.body.classList.contains("ban")})`);
          await ev(`(document.querySelector("#sban").checked=true, document.querySelector("#sban").dispatchEvent(new Event("change")), 0)`);
          out.bannerBack = await ev(`document.querySelector("#bantrack").textContent`);
          out.removedBlank = await ev(`(document.querySelector(".sitem button").click(), slots.length)`);
          out.bannerGone = await ev(`document.querySelector("#banner").hidden`);
        } else if (phase === "preset") {
          await wait(1500);
          out.presets = await ev(`[...document.querySelector("#preset").options].map(o=>o.textContent).filter(t=>t.startsWith("—")).length`);
          out.before = await ev(`document.querySelectorAll(".win").length`);
          await ev(`document.querySelector("#add").click()`); await wait(300);
          await ev(`document.querySelector("#aset").click()`); await wait(1500);
          out.after = await ev(`[...document.querySelectorAll(".win")].map(w=>{const r=w.getBoundingClientRect();return {bare:w.classList.contains("bare"),f:[...w.classList].find(c=>c.startsWith("f-")),r:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]}})`);
          out.dialogClosed = await ev(`!document.querySelector("#dlg").open`);
          out.names = await ev(`[...document.querySelectorAll("#tasks .nm")].map(b=>b.textContent)`);
        } else if (phase === "restore") {
          await wait(3000);
          out.restoreWindows = BrowserWindow.getAllWindows().length; out.restoreDetached = [...detached.keys()].length;
          out.restoreDesktopWins = await ev(`document.querySelectorAll(".win").length`);
          const d = [...detached.values()][0]; out.restoreSingleText = d ? await ev(`document.querySelector("webview").executeJavaScript("document.body.innerText")`, d.win) : null;
          out.restoreFullscreen = d ? d.win.isFullScreen() : null; out.restoreBounds = d ? d.win.getBounds() : null;
        } else {
          await ev(`(async()=>{ for (const n of ["a","b"]) { document.querySelector("#add").click(); document.querySelector("#nm").value=n; document.querySelector("#url").value="http://127.0.0.1:${port}/"+n; document.querySelector("#ok").click(); document.querySelector("#dlg").close(); } })()`);
          await wait(2500);
          out.windows = await ev(`document.querySelectorAll(".win").length`);
          out.pageText = await ev(`Promise.all([...document.querySelectorAll("webview")].map(w=>w.executeJavaScript("document.body.innerText")))`);
          out.emptyVisible = await ev(`getComputedStyle(document.querySelector("#empty")).display`);
          const parts = await ev(`[...document.querySelectorAll("webview")].map(w=>w.getAttribute("partition"))`);
          out.cookies = {}; for (const p of parts) out.cookies[p] = (await session.fromPartition(p).cookies.get({})).map((c) => `${c.name}=${c.value}`);
          out.isolated = parts[0] !== parts[1];

          // --- bare ("headless") windows ---
          const w0 = `document.querySelectorAll('.win')[0]`;
          const sendMouse = async (type, x, y) => win.webContents.sendInputEvent({ type, x, y, button: "left", clickCount: 1 });
          await ev(`${w0}.querySelector('button[title^="Hide title bar"]').click()`); await wait(300);
          out.bare = await ev(`(()=>{const w=${w0},r=w.getBoundingClientRect(),b=w.querySelector('.body').getBoundingClientRect(),v=w.querySelector('webview').getBoundingClientRect();
            return {classes:[...w.classList].filter(c=>/bare|f-/.test(c)), titleDisplay:getComputedStyle(w.querySelector('.title')).display, navDisplay:getComputedStyle(w.querySelector('.nav')).display,
                    frameInset:[Math.round(b.x-r.x),Math.round(b.y-r.y)], webviewFillsBody:Math.abs(v.width-b.width)<2&&Math.abs(v.height-b.height)<2}})()`);
          const rc = await ev(`(()=>{const r=${w0}.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
          await sendMouse("mouseDown", Math.round(rc[0] + rc[2] / 2), Math.round(rc[1] + 3));
          await sendMouse("mouseMove", Math.round(rc[0] + rc[2] / 2) + 170, Math.round(rc[1] + 3) + 110); await wait(100);
          await sendMouse("mouseUp", Math.round(rc[0] + rc[2] / 2) + 170, Math.round(rc[1] + 3) + 110); await wait(400);
          out.bareDragByFrame = { from: [rc[0], rc[1]], to: await ev(`(()=>{const r=${w0}.getBoundingClientRect();return [r.x,r.y]})()`) };
          await ev(`${w0}.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:400,clientY:300}))`); await wait(200);
          out.menuItems = await ev(`[...document.querySelectorAll("#menu button")].map(b=>b.textContent)`);
          await ev(`[...document.querySelectorAll("#menu button")].find(b=>b.textContent==="Frame: TV").click()`); await wait(200);
          out.tvFrame = await ev(`({classes:[...${w0}.classList].filter(c=>c.startsWith("f-")), led:getComputedStyle(${w0},"::after").content, bezelPad:getComputedStyle(${w0}).paddingBottom})`);
          out.menuClosed = await ev(`!document.querySelector("#menu")`);
          await ev(`document.querySelector("#zen").click()`); await wait(300);
          out.zen = await ev(`({header:getComputedStyle(document.querySelector("header")).display, tasks:getComputedStyle(document.querySelector("#tasks")).display, deskTop:Math.round(document.querySelector("#desk").getBoundingClientRect().top), deskBottomGap:Math.round(innerHeight-document.querySelector("#desk").getBoundingClientRect().bottom)})`);
          await ev(`dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))`); await wait(300);
          out.zenExitedByEsc = await ev(`!document.body.classList.contains("zen")`);
          await ev(`document.querySelector("#bareall").click()`); await wait(200);
          out.bareAllOn = await ev(`[...document.querySelectorAll(".win")].map(w=>w.classList.contains("bare"))`);
          await ev(`document.querySelector("#bareall").click()`); await wait(200);
          out.bareAllOff = await ev(`[...document.querySelectorAll(".win")].map(w=>w.classList.contains("bare"))`);
          await ev(`${w0}.querySelector('button[title^="Hide title bar"]').click()`); await wait(200);   // first window back to bare+TV for the detach tests
          out.savedLook = tilesFile().map((t) => [t.name, t.look, t.frame]);

          // --- taskbar: numbered entries with per-window controls toggle and menu ---
          out.taskbar = await ev(`[...document.querySelectorAll("#tasks .tk")].map(t=>t.querySelector(".nm").textContent)`);
          await ev(`document.querySelectorAll("#tasks .tk .tg")[1].click()`); await wait(200);
          out.taskToggle = await ev(`[...document.querySelectorAll(".win")].map(w=>w.classList.contains("bare"))`);
          await ev(`document.querySelectorAll("#tasks .tk .tg")[1].click()`); await wait(200);
          await ev(`document.querySelectorAll("#tasks .tk .mn")[0].click()`); await wait(200);
          out.taskMenu = await ev(`[...document.querySelectorAll("#menu button")].map(b=>b.textContent).slice(0,2)`);
          await ev(`document.body.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))`); await wait(100);

          // --- calmer look: auto-hide bars, loft layout, extra frames ---
          out.autoHide = await ev(`({headerH:document.querySelector("header").offsetHeight, auto:document.body.classList.contains("auto"), headerShift:getComputedStyle(document.querySelector("header")).transform, deskTop:Math.round(document.querySelector("#desk").getBoundingClientRect().top), deskBottomGap:Math.round(innerHeight-document.querySelector("#desk").getBoundingClientRect().bottom)})`);
          await ev(`document.querySelector("#hotTop").dispatchEvent(new MouseEvent("mouseenter"))`); await wait(350);
          out.peekTop = await ev(`({peek:document.body.classList.contains("peekTop"), headerTransform:getComputedStyle(document.querySelector("header")).transform})`);
          await ev(`document.querySelector("header").dispatchEvent(new MouseEvent("mouseleave"))`); await wait(800);
          out.peekGone = await ev(`({gone:!document.body.classList.contains("peekTop"), headerTransform:getComputedStyle(document.querySelector("header")).transform, tasksTransform:getComputedStyle(document.querySelector("#tasks")).transform})`); await wait(300);
          await ev(`document.querySelector("#grid").click()`); await wait(300);
          out.loft = await ev(`[...document.querySelectorAll(".win")].map(w=>{const r=w.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})`);
          await ev(`document.querySelector("#tile").click()`); await wait(300);
          out.wall = await ev(`[...document.querySelectorAll(".win")].map(w=>{const r=w.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})`);
          for (const f of ["crt", "panel"]) {
            await ev(`${w0}.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:300,clientY:200}))`); await wait(150);
            await ev(`[...document.querySelectorAll("#menu button")].find(b=>b.textContent==="Frame: ${f === "crt" ? "CRT" : "panel"}").click()`); await wait(200);
            (out.frames = out.frames || {})[f] = await ev(`({classes:[...${w0}.classList].filter(c=>c.startsWith("f-")), pad:getComputedStyle(${w0}).paddingBottom, radius:getComputedStyle(${w0}).borderTopLeftRadius})`);
          }
          await ev(`${w0}.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:300,clientY:200}))`); await wait(150);
          await ev(`[...document.querySelectorAll("#menu button")].find(b=>b.textContent==="Frame: TV").click()`); await wait(200);

          // --- maximize stays inside the app and keeps a name badge ---
          await ev(`${w0}.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:300,clientY:200}))`); await wait(150);
          await ev(`[...document.querySelectorAll("#menu button")].find(b=>b.textContent==="Maximize").click()`); await wait(300);
          out.maxInApp = await ev(`(()=>{const w=${w0},r=w.getBoundingClientRect(),d=document.querySelector("#desk").getBoundingClientRect();
            return {fillsDesk:Math.abs(r.width-d.width)<2&&Math.abs(r.height-d.height)<2, insideWindow:r.right<=innerWidth+1&&r.bottom<=innerHeight+1, noBadge:!w.querySelector(".badge")}})()`);
          out.appFullscreen = { before: win.isFullScreen(), returned: await ev(`window.feed.toggleFullscreen()`) }; await wait(500);
          out.appFullscreen.during = win.isFullScreen();
          await ev(`window.feed.toggleFullscreen()`); await wait(500); out.appFullscreen.after = win.isFullScreen();
          await ev(`${w0}.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:300,clientY:200}))`); await wait(150);
          await ev(`[...document.querySelectorAll("#menu button")].find(b=>b.textContent==="Restore size").click()`); await wait(300);

          // --- OBS mode: fixed canvas, clean backdrop, F9 toggles ---
          out.obs = { before: win.getContentSize() };
          out.obs.on = await ev(`(async()=>{ const r = await window.feed.obsMode(true,1280,720); document.body.classList.add("obs","zen"); dispatchEvent(new Event("resize")); return r })()`); await wait(400);
          out.obs.size = win.getContentSize(); out.obs.resizable = win.isResizable();
          out.obs.deskBg = await ev(`getComputedStyle(document.querySelector("#desk")).backgroundColor`);
          await ev(`window.feed.obsMode(false)`); await wait(400); out.obs.after = win.getContentSize(); out.obs.resizableAfter = win.isResizable();
          await ev(`document.body.classList.remove("obs","zen")`);
          out.obs.f9 = await ev(`(async()=>{ dispatchEvent(new KeyboardEvent("keydown",{key:"F9"})); await new Promise(r=>setTimeout(r,700)); const on=document.body.classList.contains("obs"); dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"})); await new Promise(r=>setTimeout(r,700)); return {on, offAfterEsc:!document.body.classList.contains("obs")} })()`);

          // --- stream-safe audio: OBS mode mutes all, F10 panic mute and restore ---
          const muted = () => ev(`[...document.querySelectorAll(".win webview")].map(v=>v.isAudioMuted())`);
          out.audio = { start: await muted() };
          await ev(`dispatchEvent(new KeyboardEvent("keydown",{key:"F9"}))`); await wait(900);
          out.audio.obsOn = await muted();
          await ev(`document.querySelectorAll(".win")[0].querySelector(".title button").click()`); await wait(200);   // first title button = mute: unmute tile 1 on purpose
          out.audio.oneUnmuted = await muted();
          await ev(`dispatchEvent(new KeyboardEvent("keydown",{key:"F10"}))`); await wait(300);
          out.audio.panic = await muted();
          await ev(`dispatchEvent(new KeyboardEvent("keydown",{key:"F10"}))`); await wait(300);
          out.audio.panicReleased = await muted();
          await ev(`dispatchEvent(new KeyboardEvent("keydown",{key:"F9"}))`); await wait(900);
          out.audio.obsOff = await muted();

          // --- on-air panel: separate window, shows audibility, can mute a tile and panic ---
          await ev(`window.feed.openOnAir()`); await wait(2500);
          const panel = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith("onair.html"));
          out.onair = { opened: !!panel, alwaysOnTop: panel ? panel.isAlwaysOnTop() : null };
          if (panel) {
            out.onair.rows = await ev(`document.querySelectorAll(".row").length`, panel);
            out.onair.names = await ev(`[...document.querySelectorAll(".nm")].map(n=>n.textContent)`, panel);
            const before = await ev(`document.querySelectorAll(".win webview")[1].isAudioMuted()`);
            await ev(`document.querySelectorAll(".row button")[1].click()`, panel); await wait(1200);
            out.onair.toggled = { before, after: await ev(`document.querySelectorAll(".win webview")[1].isAudioMuted()`) };
            await ev(`document.querySelector("#panic").click()`, panel); await wait(1200);
            out.onair.panic = await ev(`[...document.querySelectorAll(".win webview")].map(v=>v.isAudioMuted())`);
            out.onair.panicLabel = await ev(`document.querySelector("#panic").textContent`, panel);
            await ev(`document.querySelector("#panic").click()`, panel); await wait(1200);
            out.onair.restored = await ev(`[...document.querySelectorAll(".win webview")].map(v=>v.isAudioMuted())`);
            panel.destroy();
          }

          // --- typing works right after clicking an unfocused window ---
          out.focusFix = await ev(`(async()=>{ const wsn=[...document.querySelectorAll(".win")]; const w=wsn.find(x=>!x.classList.contains("focus")); if(!w) return {skipped:true};
            document.activeElement && document.activeElement.blur && document.activeElement.blur();
            w.querySelector(".shield").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0}));
            await new Promise(r=>setTimeout(r,200));
            return { webviewHasKeyboardFocus: document.activeElement === w.querySelector("webview"), windowNowFocused: w.classList.contains("focus") } })()`);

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
            out.detachedFullscreen = d.win.isFullScreen(); out.detachedBodyClasses = await ev(`[...document.body.classList].join(" ")`, d.win);
            out.savedDisplay = tilesFile().map((t) => [t.name, t.display != null]);
            out.sameSessionKept = (await session.fromPartition(out.detachedPartition).cookies.get({})).map((c) => c.value);
          }
          if (phase === "1") {
            const lastWin = `document.querySelectorAll('.win')[document.querySelectorAll('.win').length-1]`;
            const count = async () => ({ desktopWins: await ev(`document.querySelectorAll(".win").length`), osWindows: BrowserWindow.getAllWindows().length, detachedMain: detached.size });
            // a) return via the button in the detached window
            await ev(`setTimeout(()=>document.querySelector("#back").click(),0)`, d.win); await wait(2500);
            out.afterReturn = await count(); out.savedAfterReturn = tilesFile().map((t) => [t.name, t.display]);

            // b) WINDOWED mode: normal framed window, not fullscreen
            await ev(`${lastWin}.querySelector('button[title="Send to a monitor"]').click()`); await wait(400);
            out.windowButtons = await ev(`document.querySelectorAll("#dlist .winbtn").length`);
            await ev(`document.querySelector("#dlist .winbtn").click()`); await wait(3000);
            const w = [...detached.values()][0];
            out.windowed = w ? { bodyClasses: await ev(`[...document.body.classList].join(" ")`, w.win), fullscreen: w.win.isFullScreen(), bounds: w.win.getBounds(), savedFull: tilesFile().find((t) => t.display != null)?.full } : null;
            // moving it is remembered
            if (w) { w.win.setBounds({ x: 120, y: 90, width: 700, height: 500 }); await wait(1200); out.windowedRemembered = tilesFile().find((t) => t.display != null)?.wb; }
            await ev(`setTimeout(()=>document.querySelector("#back").click(),0)`, w.win); await wait(2500);
            out.afterWindowedReturn = await count();

            // c) UNPLUG: simulate the OS announcing that the display is gone while a full-screen tile is on it
            await ev(`${lastWin}.querySelector('button[title="Send to a monitor"]').click()`); await wait(400);
            await ev(`document.querySelector("#dlist .dispbtn").click()`); await wait(3000);
            const before = await count(); const f = [...detached.values()][0];
            require("electron").screen.emit("display-removed", {}, { id: f.display }); await wait(2500);
            out.unplug = { before, after: await count(), savedDisplays: tilesFile().map((t) => [t.name, t.display]) };

            // d) leave a WINDOWED tile detached for the relaunch check
            await ev(`${lastWin}.querySelector('button[title="Send to a monitor"]').click()`); await wait(400);
            await ev(`document.querySelector("#dlist .winbtn").click()`); await wait(3000);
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
