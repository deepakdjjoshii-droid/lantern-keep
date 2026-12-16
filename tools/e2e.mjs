// End-to-end test in a real (headless) browser:
// first visit online -> offline copy is stored -> server stopped + network cut ->
// the game still loads, plays a full level, saves and resumes, in both iPad orientations.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const shots = path.join(root, 'tools', 'shots');
fs.mkdirSync(shots, { recursive: true });
const PORT = 8796, URL0 = `http://localhost:${PORT}/`;
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const p = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(PORT)], { stdio: 'pipe' });
  return new Promise((res) => p.stdout.on('data', () => res(p)));
}

const server = await startServer();
const browser = await chromium.launch({ channel: 'chromium' });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// ---------- 1. first visit while online ----------
await page.goto(URL0);
await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
let controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
if (!controlled) { await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); controlled = true; }
ok('Service worker installed and controlling the page', controlled);
const cached = await page.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).length; });
ok('All game files stored in the offline cache', cached >= 17, `${cached} files cached`);

// ---------- 2. go fully offline: stop server AND cut the network ----------
server.kill();
await sleep(300);
await ctx.setOffline(true);
const netLog = [];
page.on('request', (r) => netLog.push(r));
await page.reload();
await page.waitForSelector('#btnPlay', { state: 'visible' });
await sleep(800);
const external = [];
for (const r of netLog) {
  const resp = await r.response();
  const viaSW = resp ? resp.fromServiceWorker() : false;
  if (!r.url().startsWith('data:') && !r.url().startsWith('blob:') && !viaSW) external.push(r.url());
}
ok('Game loads with server stopped and network offline', await page.isVisible('#btnPlay'));
ok('Every request answered from the device (none went to a network)', external.length === 0, external.length ? external.join(', ') : `${netLog.length} requests, all from offline cache`);
await page.screenshot({ path: path.join(shots, '01-title-landscape.png') });

// ---------- 3. play level 1 through the real UI, offline ----------
await page.tap('#btnPlay');
await page.waitForSelector('.lvl');
await page.screenshot({ path: path.join(shots, '02-levels.png') });
await page.tap('.lvl[data-level="0"]');
await page.tap('[data-go="normal"]');
await page.waitForSelector('#modalCard >> text=How to play');
await page.tap('#modalCard [data-close]');

async function tapPad(i) {
  const pt = await page.evaluate((i) => { const p = __lk.game.world.map.pads[i]; return __lk.rd.toScreen(p.x, p.y); }, i);
  await page.touchscreen.tap(pt.x, pt.y);
}
async function buildAt(i, kind) {
  await tapPad(i);
  await page.tap(`[data-act="pick"][data-kind="${kind}"]`);
  await page.tap(`[data-act="pick"][data-kind="${kind}"]`);
}
// pick pads covering most of the path
const order = await page.evaluate(() => {
  const w = __lk.game.world; const pts = [];
  for (const r of w.map.routes.flat()) for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i]; for (let k = 0; k <= 10; k++) pts.push([ax + (bx - ax) * k / 10, ay + (by - ay) * k / 10]); }
  return w.map.pads.map((p, i) => [i, pts.filter(([x, y]) => Math.hypot(x - p.x, y - p.y) < 2.6).length]).sort((a, b) => b[1] - a[1]).map((a) => a[0]);
});
await buildAt(order[0], 'archer');
await buildAt(order[1], 'archer');
let towers = await page.evaluate(() => __lk.game.state.towers.length);
ok('Towers built by tapping pads and tower buttons', towers === 2, `${towers} towers`);
await page.screenshot({ path: path.join(shots, '03-build-landscape.png') });

// upgrade the first tower through its panel
await tapPad(order[0]);
await page.tap('[data-act="upgrade"]');
const tier = await page.evaluate(() => Math.max(...__lk.game.state.towers.map((t) => t.tier)));
ok('Tower upgrade works', tier === 1);

await page.tap('#btnWave', { force: true });
await sleep(1500);
if (await page.isVisible('#modal:not(.hidden) [data-close]')) await page.tap('#modal [data-close]');
await page.tap('#btnSpeed'); await page.tap('#btnSpeed'); // 3x
// close new-enemy cards as they appear, keep spending gold, until the level ends
const t0 = Date.now();
let midSaved = false;
while (Date.now() - t0 < 240000) {
  const st = await page.evaluate(() => { const s = __lk.game && __lk.game.state; return s ? { over: s.over, wave: s.wave, gold: s.gold, lives: s.lives } : null; });
  if (!st || st.over) break;
  if (await page.isVisible('#modal:not(.hidden) [data-close]')) await page.tap('#modal [data-close]');
  if (st.wave >= 4 && !midSaved) {
    midSaved = true;
    await page.screenshot({ path: path.join(shots, '04-battle-landscape.png') });
    // reload mid-level: the game should offer to continue at the same wave
    await page.reload();
    await page.waitForSelector('#btnContinue:not([hidden])', { timeout: 5000 }).catch(() => {});
    const cont = await page.isVisible('#btnContinue');
    await page.tap('#btnContinue');
    const back = await page.evaluate(() => ({ wave: __lk.game.state.wave, towers: __lk.game.state.towers.length }));
    ok('Progress saved mid-level and resumed after reload (offline)', cont && back.wave >= 4 && back.towers >= 2, `wave ${back.wave}, ${back.towers} towers`);
    await page.tap('[data-resume]');
    continue;
  }
  // spend gold like a player would
  if (st.gold >= 110) {
    const free = await page.evaluate((order) => order.find((i) => !__lk.game.state.towers.some((t) => t.pad === i)), order);
    if (free != null && st.wave < 6) await buildAt(free, ['archer', 'cannon', 'frost'][st.wave % 3]).catch(() => {});
    else {
      const id = await page.evaluate(() => { const t = __lk.game.state.towers.find((t) => t.tier < 2 && t.spec < 0); return t ? t.pad : null; });
      if (id != null) { await tapPad(id); await page.tap('[data-act="upgrade"]').catch(() => {}); await page.tap('[data-act="close"]').catch(() => {}); }
    }
  }
  const clear = await page.evaluate(() => !__lk.game.state.enemies.length && !__lk.game.state.pending.length);
  if (st.wave >= 1 && clear) await page.tap('#btnWave', { force: true }).catch(() => {}); // call the next wave early once the field is clear
  await sleep(400);
}
const end = await page.evaluate(() => ({ over: __lk.game.state.over, lives: __lk.game.state.lives }));
await page.waitForSelector('#modalCard [data-retry]', { timeout: 6000 }).catch(() => {});
await page.screenshot({ path: path.join(shots, '05-result.png') });
ok('Level 1 played to the end through the UI', end.over === 'win', `result: ${end.over}, lives ${end.lives}`);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lanternkeep.save.v1')));
ok('Stars and unlock saved to device storage', saved.levels['0'] && saved.levels['0'].stars >= 1 && saved.unlocked >= 1, `stars ${saved.levels['0'] && saved.levels['0'].stars}, unlocked up to level ${saved.unlocked + 1}`);

// ---------- 4. settings: mute + backup code round trip ----------
await page.tap('#modalCard [data-levels]');
await page.tap('[data-back]');
await page.tap('#btnSettings');
await page.tap('[data-tg="music"]');
await page.tap('[data-export]');
const code = await page.inputValue('#bk textarea');
const mute = await page.evaluate(() => JSON.parse(localStorage.getItem('lanternkeep.save.v1')).settings.music);
ok('Music mute toggle saved', mute === false);
ok('Backup code generated', code.startsWith('LK1-'), code.length + ' characters');
await page.tap('[data-tg="music"]');
await page.tap('#modalCard [data-close]');

// ---------- 5. portrait + other iPad sizes ----------
const sizes = [['ipad-air-portrait', 820, 1180], ['ipad-mini-landscape', 1133, 744], ['ipad-mini-portrait', 744, 1133], ['ipad-pro13-landscape', 1376, 1032]];
await page.tap('#btnPlay');
await page.tap('.lvl[data-level="1"]');
await page.tap('[data-go="normal"]');
let padN = 0;
for (const [name, w, h] of sizes) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(400);
  const m = await page.evaluate(() => {
    const cam = __lk.rd.cam; const p = document.querySelector('#panel').getBoundingClientRect();
    const portrait = document.body.classList.contains('portrait');
    const mapBottom = cam.oy + cam.mh, mapRight = cam.ox + cam.mw;
    const overlap = portrait ? mapBottom > p.top + 1 : mapRight > p.left + 1;
    return { portrait, tile: Math.round(cam.s), overlap, panel: [Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height)] };
  });
  await tapPad(padN++);
  await page.tap('[data-act="pick"][data-kind="archer"]');
  await page.screenshot({ path: path.join(shots, `06-${name}.png`) });
  await page.tap('[data-act="pick"][data-kind="archer"]').catch(() => {});
  ok(`Layout fits ${name} (${w}x${h})`, !m.overlap && m.tile >= 44 && m.portrait === (h > w), `tile ${m.tile}px, ${m.portrait ? 'bottom' : 'side'} panel`);
}

ok('No script errors during the whole run', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
