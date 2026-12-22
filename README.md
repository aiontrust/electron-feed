# electron-feed

A desktop of windows. Every tile is a real browser view (Chromium `<webview>`) with its **own saved login session**,
so you sign in to each site once, inside its tile, and it stays signed in. Tiles never share cookies, so one tile's
watching can't shape another's recommendations. Drag, resize, minimize, maximize, tile or cascade them like OS windows.

- Logins live only on your machine, in per-tile Chromium partitions (`persist:tile-<id>`). The app never sees or stores passwords.
- Layout (names, URLs, window positions) is saved to `tiles.json` in the app's user-data folder.
- Removing a tile (✕) wipes that tile's cookies, storage and cache, unless a saved layout still includes it (see Layouts).
- **Send to monitor (⧉):** pick a screen, then **Full-screen** (covers that monitor) or **Window** (a normal resizable window with a title bar, handy with one screen).
  The tile keeps its login either way. Move the mouse to show the control strip; **Esc** or **Return to desktop** brings it back.
  Windowed tiles remember where you put them. Detached tiles reopen on the same screen at next launch.
- **Unplugging a monitor** sends any tile that was on it back to the desktop automatically.
- **Ambient (✨):** optional glow, scanlines and vignette, for the look of a wall of screens in a dim room.
- A tile is just a URL, so it can also hold the companion feed server: add a tile for `http://localhost:3000/wall.html`.

## Run (Debian)
```bash
sudo apt install nodejs npm        # Node 18+
npm install
npm start                          # runs with --no-sandbox for development
```
`npm run start:sandboxed` uses Chromium's sandbox; on Debian this needs unprivileged user namespaces
(`sysctl kernel.unprivileged_userns_clone=1` on older kernels) or `chrome-sandbox` set-uid root.

## Bare ("headless") windows

Any window can drop its title bar and nav bar and become just the picture inside a frame:

- **Frames:** `line` (thin border), `tv` (bezel and glare), `crt` (deep rounded bezel, bowed glass), `panel` (thin modern bezel with a chin) or `none`. New tiles start bare and cycle through CRT, panel, none, TV.
- **Make one bare:** the `▯` button on its title bar, or right-click it. **Bare all:** the `▣ Bare` header button.
- **Bare controls:** drag the frame to move, faint corner grip to resize, double-click to maximize, right-click for a menu (show title bar, frame style, mute, send to monitor, maximize, minimize, remove).
- **Zen mode:** `◫ Zen` (or right-click the desk) hides the header and taskbar. `Esc` exits.
- **Detached tiles** keep their look. A windowed bare detach has no OS frame; the frame ring is the drag handle.

## Calm by default

- **Auto-hide controls:** the top bar and the numbered taskbar slide away. Touch the top or bottom edge of the screen to bring them back. `⇥ Auto-hide` (or the desk right-click menu) turns this off.
- **Layouts:** `▤ Wall` hangs screens in tidy aligned rows with a small even gap (the multi-screen wall look). `▦ Loft` scatters them at mixed sizes. An even grid is in the right-click menu.
- **Colors:** warm dark with an amber accent, no blue.

## Maximize and full screen

- **Maximize (▢ or double-click)** fills the Electron Feed desk only. It never takes over the display. Double-click again to restore. Names stay on the taskbar, not on the frames.
- **Full screen (`⛶` on the top bar, or the desk right-click menu)** makes the whole app fill the display. `Esc` leaves it.

## Schedule

**🗓 Schedule** (or right-click the desk → *Schedule…*) sets timed programming. A slot has a page, a start and end time, the days it runs, an optional title and whether to unmute during it. Pick what it plays in:

- **＋ New window** (the default): a window opens for the show, comes to the front and closes when it ends. It appears in the taskbar like any other window. If you close it yourself during the show it stays closed until the next one.
- **An existing window**: at the start it shows the page, and at the end it goes back to what it was showing. A choice sets how it starts: *Bring to front*, *Bring to front, full size* (put back to its old size at the end) or *Just switch the page*.

Overnight slots (such as 22:00–02:00) work and belong to the day they start on. It uses this computer's clock, runs only while Electron Feed is open, and is saved in your user data folder. If you open the app in the middle of a slot, the slot is already playing. Windows sent to another monitor aren't scheduled. Panic mute (F10) wins: a slot won't unmute a window while it's held. If a slot's window was removed, the slot is marked with a warning and can't run.

**Show-times banner.** Give a slot a title and a TV-guide strip appears along the bottom of the desk: *Now playing: Night of the Living Dead until 9:00 PM ◆ Next: 9:00 PM Nosferatu*. It crawls when the line is too long, hides itself when nothing is scheduled, and shows in OBS mode, so the stream carries it. Turn it off with the checkbox in the Schedule window.

## Backdrop

**🎨 Backdrop** (or right-click the desk → *Backdrop colors…*) sets the background behind the windows: eight gradient presets (Sky, Dusk, Amber, Mint, Slate, Midnight, Plum, Paper) or your own two colors and an angle. It is remembered, and it shows in OBS mode too, so with OBS capturing the whole window it is exactly what the stream shows. Choosing the green-key OBS mode still gives plain green. *Default* restores the original look.

## OBS mode (one source for the whole wall)

`● OBS` on the top bar, **F9**, or the desk right-click menu puts the app in a fixed 16:9 canvas (1280×720 by default; 1920×1080 from the menu). The window can't be resized, the bars are hidden and the backdrop is plain black, or chroma green if you pick "green backdrop". A canvas bigger than your screen is scaled down to fit and says so. **F9** or **Esc** leaves it.

In OBS, add a **Window Capture** source and pick "Electron Feed". Turn off "Capture Cursor" in the source's properties. On Wayland, OBS asks you to pick the window through the portal. Arrange the screens first with `▤ Wall` or `▦ Loft`.

**Stream-safe audio:** entering OBS mode mutes every tile. Unmute only the ones that are safe to broadcast, using the mute button on a window or the `⋯` menu. Leaving OBS mode puts every tile's mute back the way it was. **F10** is a panic mute: everything goes silent at once, and pressing it again restores the state from just before. This reduces slips; it can't tell what is copyrighted, and the video itself can still be flagged.

Audio from every tile comes out of one Electron process, so OBS sees one audio source. DRM services (Netflix etc.) won't play or capture. Streaming other people's video or music can get flagged by the platform.

## Streaming guide

**One-time setup in OBS**
1. Settings → Video: set Base and Output resolution to match the canvas you will use (1280×720 or 1920×1080).
2. Add a **Window Capture** source and choose "Electron Feed". Untick **Capture Cursor**.
3. Add your mic as an audio source. Tile audio comes out of one Electron process, so on Linux add an **Audio Output Capture** or PipeWire application capture for it.
4. On your channel, **turn off saving past streams** (Twitch: VODs and clips; YouTube: set live replays to unlisted or off). Most copyright trouble comes from replays, not the live moment.

**Each time you go live**
1. Arrange the screens with `▤ Wall` or `▦ Loft`.
2. Open the **◉ On air** panel and put it on a second screen or beside OBS. It is a separate window, so Window Capture doesn't include it. A Display Capture would.
3. Press **F9** (OBS mode). Every tile mutes. Unmute only what is safe to broadcast.
4. Look through each tile for account names, emails, notifications and anything private. Logged-in tiles show your real accounts.
5. Start the stream. **F10** mutes everything at once, and again restores the previous state. The panel's Panic button does the same.
6. When you finish, press **F9** or **Esc**. Your mutes go back to how they were.

**What the panel shows:** red means a tile is audible and unmuted, so it is going out. Amber means it is playing but muted. Grey means silent. Click a row's speaker to mute or unmute that tile.

**Be realistic about copyright.** Muting reduces slips, but it can't identify copyrighted material, and the picture itself can be flagged. A claim or strike counts the same whether or not you earn money, and a new channel opened after a ban is treated as evasion. Streaming other people's content is your decision and your risk.

## Presets and the ambient set

The **+ Tile** menu has presets for public-data screens: USGS earthquakes, Windy, Blitzortung lightning, NOAA radar, NASA live, Wikipedia recent changes, Stellarium sky, AirNow, a live dolphin-sightings map (Chesapeake DolphinWatch), Reddit r/all and a world clock, plus AP and BBC News headline pages. **Add ambient set** in that dialog adds seven of them at once as bare windows and lays them out as a wall.

## Layouts (recover from closing everything)

`☰ Layouts` on the top bar (or the desk right-click menu) saves the windows you have open under a name and brings any earlier set back with **Restore**.

- **Automatic safety copies:** the app keeps the last five itself, taken when you close the app and just before you remove a window. They show up as "Auto".
- **Fresh start:** if the app opens with no windows and there is a saved layout, the Layouts list opens by itself so you can pick one.
- **Restore is undoable:** the current set is saved as an Auto layout first. A restore swaps every window, including ones sent to other monitors, and brings back each one's position, frame and look.
- **Logins:** removing a window (✕) keeps its login as long as any saved layout still includes it, so a restored window comes back signed in. Deleting that layout, or `Wipe removed logins` in the Layouts window, deletes the login for good.

## Package a .deb
```bash
npm run dist                       # outputs ./dist/*.deb and an AppImage
sudo apt install ./dist/electron-feed_*.deb
```
Edit `author`/`maintainer` in `package.json` first (deb packaging requires an email).

## Security model
- App shell: `contextIsolation`, `sandbox`, no Node in the renderer, strict CSP, one tiny preload bridge (load/save tiles, forget a tile).
- Tiles: only `http(s)` URLs; only partitions named `persist:tile-<hex>`; no preload, no Node, `webSecurity` on. Anything else is refused at attach time.
- Permissions in tiles: camera, microphone, location and notifications are denied; fullscreen and clipboard-write are allowed.
- Popups inside a tile (including OAuth pop-ups) load in the same tile instead of opening new windows.

## Known limits
- **DRM video (Netflix, Disney+, etc.)** needs Widevine, which stock Electron does not ship. Open those in Google Chrome instead
  (the Chrome `.deb` includes Widevine), or look at castLabs' Widevine-enabled Electron builds.
- **Google sign-in** often refuses embedded browsers ("This browser may not be secure"). Sites that use "Sign in with Google" may not work in a tile.
- Some sites (X, Instagram) may show extra bot-checks to an embedded browser. Nothing here bypasses them.
