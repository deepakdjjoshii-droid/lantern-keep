// A simple, decent tower-defence bot used to balance and test every level headlessly.
import { TOWERS, LEVELS } from '../js/data.js';
import { createGame, makeWorld, step, build, upgrade, chooseSpec, callWave, towerUnlocked, upgradeCost, stars } from '../js/sim.js';

export function padCoverage(world) {
  const pts = [];
  const air = world.L.pool.some(([t]) => t === 'moth') || world.L.boss === 'queen';
  const all = world.map.routes.flat().concat(air ? world.map.flyRoutes : []);
  for (const r of all) {
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
      for (let k = 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
  }
  return world.map.pads.map((p, i) => ({ i, cov: pts.filter(([x, y]) => Math.hypot(x - p.x, y - p.y) <= 2.6).length }))
    .sort((a, b) => b.cov - a.cov);
}

export function playBot(levelIdx, { mode = 'normal', diff, perks = [], skill = 1, maxTime = 3600 } = {}) {
  const state = createGame({ levelIdx, mode, perks, diff });
  const world = makeWorld(state);
  const ranked = padCoverage(world);
  const L = LEVELS[levelIdx];
  const hasAir = L.pool.some(([t]) => t === 'moth') || L.boss === 'queen';
  const cycle = ['archer', 'cannon', 'frost', 'archer', 'lantern', 'cannon', 'storm', 'archer', 'lantern', 'storm']
    .filter((k) => towerUnlocked(k, levelIdx) && !(k === 'cannon' && hasAir && Math.random() < 0));
  let ci = 0, specFlip = 0, act = 0;
  const usable = Math.max(3, Math.round(ranked.length * (0.55 + 0.25 * skill)));
  const think = () => {
    for (let guard = 0; guard < 6; guard++) {
      const free = ranked.slice(0, usable).filter((p) => !state.towers.some((t) => t.pad === p.i));
      const kind = cycle[ci % cycle.length];
      const wantBuild = free.length && (state.towers.length < 4 || state.towers.length < state.wave * 0.9 + 3);
      if (wantBuild) {
        if (state.gold >= TOWERS[kind].cost) { build(state, world, free[0].i, kind); ci++; continue; }
        if (state.towers.length < 3) return;
      }
      // cheapest upgrade
      let best = null, bc = Infinity;
      for (const tw of state.towers) {
        const c = upgradeCost(tw);
        const cost = c === 'spec' ? TOWERS[tw.kind].specs[specFlip % 2].cost : c;
        if (cost != null && cost < bc) { bc = cost; best = tw; }
      }
      if (best && state.gold >= bc) {
        if (upgradeCost(best) === 'spec') { chooseSpec(state, world, best.id, specFlip % 2); specFlip++; }
        else upgrade(state, world, best.id);
        continue;
      }
      if (!wantBuild && free.length && state.gold >= TOWERS[kind].cost) { build(state, world, free[0].i, kind); ci++; continue; }
      return;
    }
  };
  think();
  callWave(state, world);
  const dt = 1 / 60;
  const leaks = {};
  while (!state.over && state.t < maxTime) {
    step(state, world, dt);
    for (const ev of world.events) if (ev.k === 'leak') leaks[ev.type] = (leaks[ev.type] || 0) + ev.lives;
    world.events.length = 0;
    act += dt;
    if (act >= 0.5) { act = 0; think(); }
  }
  return { win: state.over === 'win', lives: state.lives, maxLives: state.maxLives, stars: stars(state), wave: state.wave, t: state.t, towers: state.towers.length, gold: state.gold, leaks, kinds: state.towers.map((t) => t.kind[0] + t.tier + (t.spec >= 0 ? 's' + t.spec : '')).join(' ') };
}
