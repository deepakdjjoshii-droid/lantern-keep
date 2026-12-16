// Deterministic wave generation. Same level + mode always gives the same waves.
import { ENEMIES, LEVELS, LEVEL_DIFF } from './data.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CAP = { grub: 22, scurrier: 22, moth: 16, wisp: 14, shell: 12, splitter: 10, mender: 4 };

// A wave is a list of spawn events: { t (seconds from wave start), type, spawn, hpMul }
export function makeWave(levelIdx, n, opts = {}) {
  const L = LEVELS[levelIdx];
  const endless = !!opts.endless;
  const r = rng(levelIdx * 7919 + n * 104729 + (endless ? 31337 : 0));
  const diff = (opts.diff ?? LEVEL_DIFF[levelIdx]) * (opts.hpMul ?? 1);
  const nSpawns = opts.spawns || 1;
  const lvlScale = 1 + levelIdx * 0.05;
  const budget = (6 + levelIdx * 0.3) * (1 + 0.27 * n) * (endless ? 1.1 : 1);
  const hpMul = diff * lvlScale * (1 + 0.1 * n + 0.004 * n * n) * (endless ? 1 + 0.02 * n : 1);
  let pool = L.pool.filter(([, from]) => n >= from).map(([t]) => t);
  if (endless) pool = L.pool.map(([t]) => t);

  const events = [];
  const groups = [];
  const k = 1 + (n >= 3 ? 1 : 0) + (n >= 7 && r() < 0.5 ? 1 : 0);
  const brutes = pool.includes('brute');
  let ground = pool.filter((t) => t !== 'brute');
  let left = budget;
  if (brutes && n % 4 === 3) {
    const nb = 1 + Math.floor(n / 10);
    groups.push({ type: 'brute', count: nb });
    left -= nb * ENEMIES.brute.cost * 0.5;
  }
  // Newest enemy type gets a showcase in the wave it first appears.
  const fresh = L.pool.filter(([t, from]) => from === n && t !== 'brute').map(([t]) => t);
  for (let g = 0; g < k && ground.length; g++) {
    const type = g === 0 && fresh.length && !endless ? fresh[0] : ground[Math.floor(r() * ground.length)];
    ground = ground.filter((t) => t !== type);
    const share = Math.max(left / (k - g), 0) * (0.75 + r() * 0.5);
    const count = Math.max(2, Math.min(CAP[type] || 20, Math.round(share / ENEMIES[type].cost)));
    left -= count * ENEMIES[type].cost;
    groups.push({ type, count });
  }
  const last = n === L.waves - 1;
  if (!endless && last && L.boss) groups.push({ type: L.boss, count: 1, boss: true });
  if (endless && n > 0 && n % 10 === 9) {
    const bossType = ['ogre', 'queen', 'colossus'][Math.floor(n / 10) % 3];
    groups.push({ type: bossType, count: 1, boss: true });
  }

  let t0 = 0;
  groups.forEach((g, gi) => {
    const E = ENEMIES[g.type];
    const spawn = nSpawns > 1 ? (gi + n) % nSpawns : 0;
    const both = nSpawns > 1 && g.count >= 8 && r() < 0.4;
    for (let i = 0; i < g.count; i++) {
      events.push({
        t: +(t0 + i * E.gap).toFixed(2), type: g.type,
        spawn: both ? i % nSpawns : spawn,
        hpMul: g.boss ? diff * (endless ? 0.35 * (1 + 0.07 * n) : 1) : hpMul,
      });
    }
    // Groups overlap a little so waves feel like a stream, not separate lumps.
    t0 += g.count * E.gap * 0.6 + 1.5;
  });
  events.sort((a, b) => a.t - b.t);
  return events;
}

export function waveSummary(events) {
  const m = {};
  for (const e of events) m[e.type] = (m[e.type] || 0) + 1;
  return m;
}
