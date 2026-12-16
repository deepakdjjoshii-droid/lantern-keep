// Lantern Keep simulation. Pure logic, no DOM: the whole game state is plain JSON,
// so it can be saved at any moment and resumed exactly.
import { TOWERS, ENEMIES, LEVELS, HARD_HP, HARD_LIVES, START_LIVES, WAVE_GAP, SELL_RATE } from './data.js';
import { parseMap, posAt } from './map.js';
import { makeWave } from './waves.js';

export const STATE_VERSION = 1;
const TARGET_MODES = ['first', 'last', 'strong', 'close'];
const tmp = {};

export function createGame({ levelIdx, mode = 'normal', perks = [], diff }) {
  const L = LEVELS[levelIdx];
  const has = (p) => perks.includes(p);
  const lives = (mode === 'hard' ? HARD_LIVES : START_LIVES) + (has('walls') ? 5 : 0);
  let gold = L.gold + (mode === 'endless' ? 150 : 0);
  if (has('chest')) gold = Math.round(gold * 1.12);
  return {
    v: STATE_VERSION, levelIdx, mode, perks: perks.slice(), diff,
    t: 0, gold, lives, maxLives: lives,
    wave: 0, total: mode === 'endless' ? 0 : L.waves,
    countdown: null, pending: [], enemies: [], towers: [], shots: [],
    routeTick: [], nextId: 1, kills: 0, leaked: 0, goldEarned: 0, over: null, speed: 1,
  };
}

export function makeWorld(state) {
  const L = LEVELS[state.levelIdx];
  const map = parseMap(L.map);
  const cache = new Map();
  return {
    L, map, events: [],
    wave(n) {
      if (!cache.has(n)) cache.set(n, makeWave(state.levelIdx, n, {
        endless: state.mode === 'endless', hpMul: state.mode === 'hard' ? HARD_HP : 1,
        spawns: map.spawns.length, diff: state.diff,
      }));
      return cache.get(n);
    },
  };
}

// ---------- tower stats ----------
export function towerStats(state, tw, kind = tw.kind, tier = tw.tier, spec = tw.spec) {
  const T = TOWERS[kind];
  const base = spec >= 0 ? T.specs[spec] : T.tiers[tier];
  const s = { ...T.tiers[Math.min(tier, 2)], ...base, air: T.air, dmgType: T.dmgType };
  const has = (p) => state.perks.includes(p);
  if (has('watch')) s.range *= 1.08;
  if (kind === 'archer' && has('fletch')) s.dmg *= 1.15;
  if (kind === 'cannon' && has('powder') && s.splash) s.splash *= 1.2;
  if (kind === 'frost' && has('cold')) s.slow = Math.min(0.8, s.slow + 0.08);
  if (kind === 'lantern' && has('oil')) s.dps *= 1.12;
  if (kind === 'storm' && has('coils')) s.chains += 1;
  return s;
}

export function upgradeCost(tw) {
  const T = TOWERS[tw.kind];
  if (tw.spec >= 0) return null;
  if (tw.tier < 2) return T.tiers[tw.tier + 1].cost;
  return 'spec';
}

export function sellValue(state, tw) {
  const rate = state.perks.includes('salvage') ? 0.85 : SELL_RATE;
  return Math.floor(tw.spent * rate);
}

export function towerUnlocked(kind, levelIdx) {
  return levelIdx >= TOWERS[kind].unlock;
}

// ---------- commands ----------
export function build(state, world, pad, kind) {
  if (state.over) return false;
  const T = TOWERS[kind];
  if (!towerUnlocked(kind, state.levelIdx) || state.gold < T.cost) return false;
  if (state.towers.some((t) => t.pad === pad)) return false;
  const p = world.map.pads[pad];
  state.gold -= T.cost;
  state.towers.push({ id: state.nextId++, kind, pad, x: p.x, y: p.y, tier: 0, spec: -1, target: 'first', cd: 0.2, spent: T.cost, aim: -Math.PI / 2, beams: [], dealt: 0, kills: 0 });
  world.events.push({ k: 'build', kind, x: p.x, y: p.y });
  return true;
}

export function upgrade(state, world, id) {
  const tw = state.towers.find((t) => t.id === id);
  if (!tw || state.over) return false;
  const c = upgradeCost(tw);
  if (typeof c !== 'number' || state.gold < c) return false;
  state.gold -= c; tw.spent += c; tw.tier++;
  world.events.push({ k: 'upgrade', x: tw.x, y: tw.y });
  return true;
}

export function chooseSpec(state, world, id, si) {
  const tw = state.towers.find((t) => t.id === id);
  if (!tw || state.over || tw.tier < 2 || tw.spec >= 0) return false;
  const S = TOWERS[tw.kind].specs[si];
  if (state.gold < S.cost) return false;
  state.gold -= S.cost; tw.spent += S.cost; tw.spec = si; tw.beams = [];
  world.events.push({ k: 'upgrade', x: tw.x, y: tw.y, big: true });
  return true;
}

export function sell(state, world, id) {
  const i = state.towers.findIndex((t) => t.id === id);
  if (i < 0 || state.over) return false;
  const tw = state.towers[i];
  state.gold += sellValue(state, tw);
  state.towers.splice(i, 1);
  world.events.push({ k: 'sell', x: tw.x, y: tw.y });
  return true;
}

export function cycleTarget(state, id) {
  const tw = state.towers.find((t) => t.id === id);
  if (!tw) return;
  tw.target = TARGET_MODES[(TARGET_MODES.indexOf(tw.target) + 1) % TARGET_MODES.length];
}

export function canCallWave(state) {
  return !state.over && (state.total === 0 || state.wave < state.total);
}

export function waveBonus(n) { return 20 + n * 5; }

export function earlyBonus(state) {
  if (state.wave === 0 || state.countdown == null) return 0;
  const mult = state.perks.includes('haste') ? 2.4 : 1.2;
  return Math.max(0, Math.round(state.countdown * mult));
}

export function callWave(state, world) {
  if (!canCallWave(state)) return false;
  const bonus = earlyBonus(state);
  state.gold += bonus; state.goldEarned += bonus;
  if (state.perks.includes('treasury') && state.wave > 0) {
    const interest = Math.min(40, Math.floor(state.gold * 0.04));
    state.gold += interest; state.goldEarned += interest;
  }
  const n = state.wave;
  const evs = world.wave(n);
  const waveGold = n === 0 ? 0 : waveBonus(n);
  state.gold += waveGold; state.goldEarned += waveGold;
  let end = 0;
  for (const e of evs) {
    state.pending.push({ t: state.t + e.t, type: e.type, spawn: e.spawn, hpMul: e.hpMul });
    end = Math.max(end, e.t);
  }
  state.pending.sort((a, b) => a.t - b.t);
  state.wave++;
  state.countdown = canCallWave(state) ? end + WAVE_GAP : null;
  world.events.push({ k: 'wave', n: state.wave, bonus, waveGold, boss: evs.some((e) => ENEMIES[e.type].boss) });
  return true;
}

// ---------- enemies ----------
function routeOf(world, e) {
  return e.fly ? world.map.flyRoutes[e.spawn] : world.map.routes[e.spawn][e.route];
}

function spawnEnemy(state, world, type, spawn, hpMul, d = 0, route = null) {
  const E = ENEMIES[type];
  const routes = world.map.routes[spawn];
  if (route == null) {
    const tick = state.routeTick[spawn] || 0;
    state.routeTick[spawn] = tick + 1;
    route = tick % routes.length;
  }
  const hp = Math.round(E.hp * hpMul);
  const e = {
    id: state.nextId++, type, hp, maxHp: hp, hpMul, spawn, route, fly: !!E.flying, d,
    slow: 0, slowT: 0, stunT: 0, vulnT: 0, hitT: 0,
    healT: E.heal ? E.heal.every : 0, summonT: E.summon ? E.summon.every : 0,
    off: ((state.nextId * 37) % 11 - 5) / 5 * 0.16, x: 0, y: 0, a: 0,
  };
  const r = routeOf(world, e);
  posAt(r, d, tmp); e.x = tmp.x; e.y = tmp.y; e.a = tmp.a;
  state.enemies.push(e);
  if (E.boss) world.events.push({ k: 'boss', type });
  return e;
}

function damage(state, world, e, amt, type, tw, pierce, flash = true) {
  if (e.dead) return;
  const E = ENEMIES[e.type];
  const resist = type === 'phys' ? (pierce ? 0 : E.armor || 0) : (E.mres || 0);
  amt *= 1 - resist;
  if (e.vulnT > 0) amt *= 1.35;
  e.hp -= amt; if (flash) e.hitT = 0.1;
  if (tw) tw.dealt += amt;
  if (e.hp <= 0) {
    e.dead = true;
    let g = E.gold;
    if (state.perks.includes('bounty')) g = Math.round(g * 1.1);
    state.gold += g; state.goldEarned += g; state.kills++;
    if (tw) tw.kills++;
    world.events.push({ k: 'die', type: e.type, x: e.x, y: e.y, gold: g, fly: e.fly });
    if (E.split) {
      const [ct, cn] = E.split;
      for (let i = 0; i < cn; i++) spawnEnemy(state, world, ct, e.spawn, e.hpMul, Math.max(0, e.d - 0.25 * i), e.route);
    }
  }
}

function slowEnemy(e, slow, dur) {
  const E = ENEMIES[e.type];
  const s = E.boss ? slow * 0.5 : slow;
  if (s >= e.slow || e.slowT <= 0) e.slow = Math.max(s, e.slowT > 0 ? e.slow : 0);
  e.slowT = Math.max(e.slowT, dur);
}

// ---------- targeting ----------
function inRange(tw, s, e) {
  if (e.dead || (e.fly && !s.air)) return false;
  const dx = e.x - tw.x, dy = e.y - tw.y;
  return dx * dx + dy * dy <= s.range * s.range;
}

function score(world, tw, e) {
  switch (tw.target) {
    case 'last': return routeOf(world, e).len - e.d;
    case 'strong': return e.hp;
    case 'close': return -Math.hypot(e.x - tw.x, e.y - tw.y);
    default: return -(routeOf(world, e).len - e.d);
  }
}

function pickTargets(state, world, tw, s, n = 1) {
  const c = [];
  for (const e of state.enemies) if (inRange(tw, s, e)) c.push(e);
  c.sort((a, b) => score(world, tw, b) - score(world, tw, a));
  return c.slice(0, n);
}

// ---------- main step ----------
export function step(state, world, dt) {
  if (state.over) return;
  state.t += dt;

  // auto next wave
  if (state.countdown != null) {
    state.countdown -= dt;
    if (state.countdown <= 0) callWave(state, world);
  }
  // spawns
  while (state.pending.length && state.pending[0].t <= state.t) {
    const p = state.pending.shift();
    spawnEnemy(state, world, p.type, p.spawn, p.hpMul);
  }

  const byId = new Map();
  for (const e of state.enemies) byId.set(e.id, e);

  // move enemies, abilities
  for (const e of state.enemies) {
    if (e.dead) continue;
    const E = ENEMIES[e.type];
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.hitT > 0) e.hitT -= dt;
    let v = E.speed * (1 - e.slow);
    if (e.stunT > 0) { e.stunT -= dt; v = 0; }
    e.d += v * dt;
    const r = routeOf(world, e);
    posAt(r, e.d, tmp); e.x = tmp.x; e.y = tmp.y; e.a = tmp.a;
    if (E.heal) {
      e.healT -= dt;
      if (e.healT <= 0) {
        e.healT = E.heal.every;
        let any = false;
        for (const o of state.enemies) {
          if (o.dead || o === e || o.hp >= o.maxHp) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y) <= E.heal.r) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * E.heal.amt); any = true; }
        }
        if (any) world.events.push({ k: 'heal', x: e.x, y: e.y, r: E.heal.r });
      }
    }
    if (E.summon) {
      e.summonT -= dt;
      if (e.summonT <= 0) {
        e.summonT = E.summon.every;
        for (let i = 0; i < E.summon.n; i++) spawnEnemy(state, world, E.summon.type, e.spawn, e.hpMul / 3, Math.max(0, e.d - 0.3 * i));
        world.events.push({ k: 'summon', x: e.x, y: e.y });
      }
    }
    if (e.d >= r.len) {
      e.dead = true; e.leaked = true;
      state.lives = Math.max(0, state.lives - E.lives); state.leaked += E.lives;
      world.events.push({ k: 'leak', type: e.type, lives: E.lives });
      if (state.lives <= 0) { state.over = 'lose'; world.events.push({ k: 'lose' }); return; }
    }
  }

  // towers
  for (const tw of state.towers) {
    const s = towerStats(state, tw);
    tw.cd -= dt;
    if (tw.kind === 'lantern') { lanternStep(state, world, tw, s, dt, byId); continue; }
    if (s.aura) {
      if (tw.cd <= 0) {
        tw.cd = 0.25;
        let hit = false;
        for (const e of state.enemies) if (inRange(tw, s, e)) { slowEnemy(e, s.slow, s.slowDur); damage(state, world, e, s.dps * 0.25, 'magic', tw, false, false); hit = true; }
        if (hit) world.events.push({ k: 'aura', x: tw.x, y: tw.y, r: s.range });
      }
      continue;
    }
    if (tw.cd > 0) continue;
    const targets = pickTargets(state, world, tw, s, s.multi || 1);
    if (!targets.length) { tw.cd = 0; continue; }
    tw.cd = s.rate;
    const t0 = targets[0];
    tw.aim = Math.atan2(t0.y - tw.y, t0.x - tw.x);
    if (tw.kind === 'storm') { stormFire(state, world, tw, s, t0); continue; }
    for (const t of targets) fire(state, world, tw, s, t);
  }

  // projectiles
  const keep = [];
  for (const p of state.shots) {
    if (p.k === 'shell') {
      p.t += dt;
      if (p.t >= p.T) { explode(state, world, p); continue; }
      keep.push(p); continue;
    }
    const tgt = byId.get(p.target);
    if (tgt && !tgt.dead) { p.tx = tgt.x; p.ty = tgt.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y, dist = Math.hypot(dx, dy), mv = p.spd * dt;
    if (dist <= mv + 0.05) {
      if (p.k === 'shard') shardHit(state, world, p);
      else if (tgt && !tgt.dead) damage(state, world, tgt, p.dmg, 'phys', twById(state, p.tw), p.pierce);
      world.events.push({ k: 'hit', kind: p.k, x: p.tx, y: p.ty });
      continue;
    }
    p.x += dx / dist * mv; p.y += dy / dist * mv; p.a = Math.atan2(dy, dx);
    keep.push(p);
  }
  state.shots = keep;

  if (state.enemies.some((e) => e.dead)) state.enemies = state.enemies.filter((e) => !e.dead);

  if (state.total && state.wave >= state.total && !state.pending.length && !state.enemies.length) {
    state.over = 'win';
    world.events.push({ k: 'win' });
  }
}

function twById(state, id) { return state.towers.find((t) => t.id === id); }

function fire(state, world, tw, s, t) {
  if (tw.kind === 'archer') {
    state.shots.push({ k: 'arrow', x: tw.x, y: tw.y - 0.1, tx: t.x, ty: t.y, target: t.id, spd: 13, dmg: s.dmg, pierce: !!s.pierce, tw: tw.id, a: tw.aim, big: !!s.pierce });
  } else if (tw.kind === 'frost') {
    state.shots.push({ k: 'shard', x: tw.x, y: tw.y, tx: t.x, ty: t.y, target: t.id, spd: 9, dmg: s.dmg, splash: s.splash, slow: s.slow, slowDur: s.slowDur, vuln: s.vuln || 0, tw: tw.id, a: tw.aim });
  } else if (tw.kind === 'cannon') {
    const dist = Math.hypot(t.x - tw.x, t.y - tw.y);
    const T = 0.35 + dist / 7;
    const E = ENEMIES[t.type];
    const v = t.stunT > 0 ? 0 : E.speed * (1 - t.slow);
    posAt(routeOf(world, t), t.d + v * T, tmp);
    state.shots.push({ k: 'shell', x: tw.x, y: tw.y, x0: tw.x, y0: tw.y, tx: tmp.x, ty: tmp.y, t: 0, T, dmg: s.dmg, splash: s.splash, stun: s.stun || 0, tw: tw.id, big: tw.spec === 0 });
  }
  world.events.push({ k: 'shoot', kind: tw.kind, spec: tw.spec, x: tw.x, y: tw.y });
}

function explode(state, world, p) {
  const tw = twById(state, p.tw);
  for (const e of state.enemies) {
    if (e.dead || e.fly) continue;
    const d = Math.hypot(e.x - p.tx, e.y - p.ty);
    if (d <= p.splash) {
      const fall = d < p.splash * 0.5 ? 1 : 0.6;
      damage(state, world, e, p.dmg * fall, 'phys', tw);
      if (p.stun && !ENEMIES[e.type].boss) e.stunT = Math.max(e.stunT, p.stun);
    }
  }
  world.events.push({ k: 'boom', x: p.tx, y: p.ty, r: p.splash, big: p.big });
}

function shardHit(state, world, p) {
  const tw = twById(state, p.tw);
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - p.tx, e.y - p.ty) <= p.splash) {
      slowEnemy(e, p.slow, p.slowDur);
      if (p.vuln) e.vulnT = Math.max(e.vulnT, p.vuln);
      damage(state, world, e, p.dmg, 'magic', tw);
    }
  }
  world.events.push({ k: 'frost', x: p.tx, y: p.ty, r: p.splash });
}

function stormFire(state, world, tw, s, first) {
  const pts = [[tw.x, tw.y - 0.35]];
  const hit = new Set();
  let cur = first, dmg = s.dmg;
  for (let i = 0; i < s.chains && cur; i++) {
    hit.add(cur.id);
    pts.push([cur.x, cur.y]);
    if (s.stun && !ENEMIES[cur.type].boss) cur.stunT = Math.max(cur.stunT, s.stun);
    damage(state, world, cur, dmg, 'magic', tw);
    dmg *= 0.85;
    let best = null, bd = 1.7;
    for (const e of state.enemies) {
      if (e.dead || hit.has(e.id)) continue;
      const d = Math.hypot(e.x - cur.x, e.y - cur.y);
      if (d < bd) { bd = d; best = e; }
    }
    cur = best;
  }
  world.events.push({ k: 'zap', pts, big: tw.spec === 1 });
}

function lanternStep(state, world, tw, s, dt, byId) {
  const n = s.beams || 1;
  // keep current targets while valid
  tw.beams = tw.beams.filter((b) => { const e = byId.get(b.id); return e && inRange(tw, s, e); });
  if (tw.beams.length < n) {
    const taken = new Set(tw.beams.map((b) => b.id));
    for (const e of pickTargets(state, world, tw, s, n + tw.beams.length)) {
      if (tw.beams.length >= n) break;
      if (!taken.has(e.id)) { tw.beams.push({ id: e.id, t: 0 }); taken.add(e.id); }
    }
  }
  for (const b of tw.beams) {
    const e = byId.get(b.id);
    if (!e || e.dead) continue;
    b.t += dt;
    const mult = 1 + (s.ramp - 1) * Math.min(1, b.t / 2.5);
    tw.aim = Math.atan2(e.y - tw.y, e.x - tw.x);
    damage(state, world, e, s.dps * mult * dt, 'magic', tw, false, false);
  }
  tw.beams = tw.beams.filter((b) => { const e = byId.get(b.id); return e && !e.dead; });
}

export function stars(state) {
  if (state.over !== 'win') return 0;
  const f = state.lives / state.maxLives;
  return f >= 0.9 ? 3 : f >= 0.5 ? 2 : 1;
}
