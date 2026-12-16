# Lantern Keep — notes for Claude

Offline iPad tower-defence game, plain HTML/JS/Canvas, installed as a Home Screen web app (no Mac, no build step).

## Hard rules
- Must run with zero network after install: no CDNs, web fonts, external URLs, analytics or ads. Art is drawn in code
  (`js/render.js`), sound is synthesised (`js/audio.js`), saves are localStorage (`js/save.js`).
- Every file the game loads must be listed in `FILES` in `sw.js`; bump `CACHE` on every change.
- Never publish (GitHub Pages or any host) without the user's explicit OK in chat.

## Layout
- `js/data.js` towers, enemies, perks, 18 ASCII maps, `LEVEL_DIFF` (tuned by `tools/balance.mjs calibrate`, shipped at
  ~0.8× the bot's limit; first 4 levels gentler).
- `js/sim.js` pure simulation, state is plain JSON (saved mid-level and resumed exactly). `js/waves.js` deterministic waves.
- `js/main.js` screens, input, loop, save. `window.__lk` is a debug hook used by tests.
- Portrait rotates the map 90° (renderer `worldTransform`); upright things use `portraitRot()`.

## Status (2026-12-16)
v1.0.0 built and tested locally: `tools/e2e.mjs` 16/16 (Chromium; WebKit browser download failed).
Not yet hosted: waiting on the user's choice of where to publish once for install.
