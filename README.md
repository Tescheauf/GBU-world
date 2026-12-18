# GBU World — final project MVP

Course: Building Agentic AI Products with Vibe Coding — Final Group Project Part 2
Group 13 ("Vibe coding project group") · sponsored project · project name: **GBU World**
Package prepared 2026-12-15.

## What this is

A playable browser prototype of a 3D Great Bay University campus, built for the sponsored
"walkable campus on the web" direction. **This is a concept demo, not an official GBU product,
not a finished Songshan Lake campus, and not a survey of our own.** The 3D campus scene is reused
from the course's public teaching sample `greenquark/gbu-campus`; our additions are the game
layer, the GBU map data, the HUD and the GBU world-building that runs on top of it.

## What the demo currently does

- Opens in Chrome or Edge and plays a 3D campus scene in the browser (no install, no account,
  no backend, no network traffic).
- Walk around with keyboard/mouse; a day/night cycle; a "long howl" mechanic; five keys, only
  one of which opens the computing-centre gate; sentries; a two-level structure (the GBU build).
- An automatic **Watch Demo** mode on level 1 that plays without input, for showing the scene
  quickly to a viewer.

## How to open the demo

**Fastest path (single file, no server needed):** double-click `gbu-world-concept-demo.html`
(or open it in Chrome/Edge). Wait for the menu, then click **Watch Demo**. Do not click
**Start Run** unless you want to play manually.

**From source (needs Node 18+ or Python 3):**

```bash
cd source
node serve.mjs          # then open http://127.0.0.1:5173/
# or: python -m http.server 5173
```

`source/` is the game source (plain ES modules + a vendored Three.js r180 in `source/vendor/`).
`npm install` is not required. Do not open `source/index.html` directly from the file system —
browsers block ES modules on `file://`.

## Demo task and opening / running route (for the pitch video)

1. Open `gbu-world-concept-demo.html` in Chrome/Edge.
2. On the menu, click **Watch Demo** (auto-play, no input needed) — this shows the working
   campus path: the player appears in the campus, moves through it, the scene changes between
   day and night, and the computing-centre gate responds to the one true key.
3. For a manual run: click **Start Run**, use **WASD** to move, **Space** to jump, **Shift** to
   sprint, **T** (hold) to use the howl, **G** to drop a key, **M** to mute, **Esc/P** to pause,
   **R** to restart.

## What is manual / not done

- The university's protected SketchUp model (received 2026-11-30) is **not** in this package
  and cannot be published. The current scene is the course teaching sample, not the official
  Songshan Lake geometry.
- The planned "one area / one welcome quest / end panel with official admissions link" from the
  proposal is **not built yet**; the working artifact is the two-level playable prototype above.
- No real-user trials were completed before this submission (0 of the required 2). This is
  stated in the report, not hidden.
- No public deployment: no permission to publish the campus scene or the model has been given.

## Known limits

- Phone: this build is designed for a laptop/desktop browser; it is not the phone-first
  experience described in the proposal.
- No accessibility variants; keyboard and mouse only.
- Accuracy: the scene is illustrative, not a surveyed reconstruction of the real campus.
- There is no analytics or account system; the demo collects no visitor data.

## Files

| Path | What it is |
|---|---|
| `gbu-world-concept-demo.html` | Standalone built demo (one file, opens directly) |
| `source/` | Game source: `index.html`, `styles.css`, `src/`, `vendor/` (Three.js r180), `serve.mjs` |
| `DEMO-README-original.md` | The team's original 2026-11-27 demo instructions (Chinese) |

## Team

Group 13 — "Vibe coding project group".

| Name | Student ID | GitHub |
|---|---|---|
| 余孟哲 | 26100157 | [@Tescheauf](https://github.com/Tescheauf) |
| 陈宣廷 | 26100016 | [@chaojidafanshu](https://github.com/chaojidafanshu) |
| 李泽厚 | 26100061 | [@lizh00033](https://github.com/lizh00033) |
| 黄肖然 | 26100047 | [@Yan10050420](https://github.com/Yan10050420) |
| 马煜凯 | 26100094 | [@jm08123456](https://github.com/jm08123456) |

## Credits

- 3D campus scene and base layout: course public teaching sample `greenquark/gbu-campus`
  (Week 07). Three.js is MIT-licensed, vendored in `source/vendor/`.
- GBU-specific map, game layer, HUD, howl mechanic, key/gate logic: this group.
- The university's SketchUp model: supplied by the university sponsor as a protected file;
  **not included in this package and not published.**
