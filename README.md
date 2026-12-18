# GBU World — Final Project Demo (Group 13)

**Project:** GBU World (sponsored project, Group 13, Vibe coding project group)
**Course:** Building Agentic AI Products with Vibe Coding — Final Group Project Part 2
**Version:** 2026-12-18 (public-safe build; protected university model excluded)

**Live demo:** https://tescheauf.github.io/GBU-world/
  - **Day tour** — the main demo (repo root)
  - **Haunted night / After the Last Bell** — https://tescheauf.github.io/GBU-world/night/

**Not an official GBU product, not an official campus reconstruction.** The campus is
reconstructed in code; the university's protected SketchUp model is **not** in this repository
and is not published.

## What this is

A browser-based 3D Great Bay University campus experience built for the sponsored
"walkable campus on the web" direction, made of two parts:

| Part | Where | What it is |
|---|---|---|
| **Day tour** | `/` (repo root) | The main demo: a model-based campus visit — guided visit, explore on foot, map/help panel, and a Dorm A photo-facade test. |
| **After the Last Bell** | `/night/` | A fictional single-player night mystery set on the same campus (four memories, cross the water court, return to the gate). |

## Run it locally

The repo root is a prebuilt static release — no build step, no npm install.

```powershell
# from the repo root
node source/server.mjs
```

Or any static server, e.g. `python -m http.server 8000`, then open
`http://127.0.0.1:8000/`.

## Demo task (for the pitch video and checks)

1. Open the demo → click **Take the guided visit**.
2. In the bottom bar choose **Dormitories** → the three dormitory blocks show the
   **Dorm A photo facade test** (white structural grid, orange recesses, night photos).
3. Alternative path: **Explore on foot**; or switch to **Haunted night** (`/night/`) and start
   a run.

Expected: the scene loads with no console error and the Dorm A facade is visible.
Boundary case (low-end laptop / weak WebGL): not tested.

## 2026-12-18 update

The public build now includes the interior guide/spawn code used by the private local test,
but **not** the protected full-campus model. The local private test uses `?full=1` with a
separately supplied optimized GLB; it hides procedural visuals and starts in the dormitory
interior. That GLB is excluded from this repository and from GitHub Pages.

Public behavior is unchanged by default: the procedural campus and Dorm A photo-facade test
remain available without the protected model.

## Known limits

- The campus is reconstructed in code; do not present it as official or 90%-accurate.
- Dorm A's three night photos were perspective-corrected and applied to all three dorm
  facade planes as a test; the exact A/B/C mapping is still to confirm.
- The texture is night lighting; a daylight variant is not done.
- The protected SketchUp model is not in this package and was not converted into the public build.
- **No real-user trial has been completed at the time of this package (0 of 2 required).**
- No phone layout, account system or analytics.
- Day tour has 3D walk / guided visit and a map; it does not yet include the single welcome
  quest / end panel described in the proposal.

## Source

`source/` contains the app source (`tour/`, `night/`, `shared/`, `tools/`). From `source/`:

```powershell
npm ci
npm run build
```

Do not commit or publish the protected SKP, keys or personal data.

## Evidence in this package

- `screenshots-dorm.png` — Day tour Dormitories stop, Dorm A photo facade test.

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

- Campus scene and base layout: built on the course public teaching sample
  `greenquark/gbu-campus`; Three.js r180 (MIT) is vendored / bundled. Rendered assets and
  photos: this group.
- Dorm A photo-facade test and Day tour / After the Last Bell builds: this group.
- The university's SketchUp model: supplied by the university sponsor as a protected file;
  **not included in this repository**.
