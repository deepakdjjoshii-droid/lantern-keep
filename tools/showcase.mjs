// Screenshots of later worlds with every tower type, upgrades and bosses in action.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const PORT = 8797;
const srv = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(PORT)]);
await new Promise((r) => srv.stdout.on('data', r));
const browser = await chromium.launch({ channel: 'chromium' });
const errors = [];
for (const [lvl, w, h, name] of [[11, 1180, 820, 'marsh-boss-landscape'], [17, 820, 1180, 'frost-boss-portrait'], [8, 1180, 820, 'marsh-landscape'], [15, 1133, 744, 'frost-mini']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.evaluate(() => { __lk.save.tutorial = true; for (const t of ['grub','scurrier','shell','moth','wisp','splitter','mender','brute','ogre','queen','colossus']) __lk.save.seen[t] = true; });
  await page.evaluate((lvl) => __lk.start(lvl, 'normal'), lvl);
  await page.evaluate(async () => {
    const sim = await import('./js/sim.js');
    const { state, world } = __lk.game;
    state.gold = 99999;
    const kinds = ['archer', 'cannon', 'frost', 'lantern', 'storm'];
    world.map.pads.forEach((p, i) => { if (i % 2 === 0) sim.build(state, world, i, kinds[(i / 2) % 5]); });
    state.towers.forEach((t, i) => { sim.upgrade(state, world, t.id); sim.upgrade(state, world, t.id); if (i % 3 !== 2) sim.chooseSpec(state, world, t.id, i % 2); });
    // jump to the boss wave
    while (state.wave < state.total - 1) { state.wave++; }
    sim.callWave(state, world);
    state.speed = 2;
  });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(root, 'tools', 'shots', `07-${name}.png`) });
  await page.close();
}
console.log(errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no script errors');
await browser.close(); srv.kill();
