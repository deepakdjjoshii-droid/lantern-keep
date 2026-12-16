# Lantern Keep

A tower defence game for iPad that runs with **no internet at all** once installed.
18 levels across 3 worlds (Meadow, Marsh, Frost), 5 towers each with 3 levels and a choice of 2 final upgrades,
3 bosses, Hard mode with crowns, Endless mode, and star upgrades.
No servers, accounts, ads, fonts or downloads at play time: code, art (drawn in code), sound (synthesised in code)
and saves all live on the iPad.

## Putting it on the iPad (no Mac needed)

The game must be opened **once** from an HTTPS web address so the iPad can store its offline copy.
After that it never needs that address again.

1. With Wi-Fi on, open the game's link in **Safari** (not Chrome; only Safari can add web apps to the Home Screen).
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Open **Lantern Keep from the new Home Screen icon** while still online, and wait until the title screen says
   **"Ready to play offline"** (a second or two). The Home Screen app keeps its own copy, separate from Safari's.

## Checking it really works offline

1. Turn on **Airplane Mode** (or turn Wi-Fi and mobile data off).
2. Swipe Lantern Keep away in the app switcher so it fully closes.
3. Open it from the Home Screen icon. It should start normally. Play a level, close it, reopen: your stars stay.

## Good to know

- **Saves** are automatic (every few seconds, at each wave, and when you leave the app). Leaving mid-level and
  tapping **Continue** resumes the same wave.
- **Backup**: Settings → *Show backup code* gives a text code you can keep in Notes. *Restore from code* brings it back.
- **No sound?** The iPad's silent mode mutes the game; it is set to play nicely alongside your music.
- **Updates** only happen if you tap *Settings → Check for update* while online. Otherwise the installed copy never changes.

## For development

- `node tools/serve.mjs 8795` — local server (http://localhost:8795).
- `node tools/check-maps.mjs` — validates all 18 maps.
- `node tools/balance.mjs [calibrate]` — a bot plays every level (normal + hard) headlessly.
- `cd tools && node e2e.mjs` — real-browser test: installs, goes offline (server stopped and network cut), plays level 1
  through taps, checks save/resume, mute, backup code and 5 iPad layouts. Needs `npm install` in `tools/` and
  `npx playwright install chromium`.
- When you change any game file, bump `CACHE` in `sw.js` so installed copies pick up the update.
