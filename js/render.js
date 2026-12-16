// Canvas renderer: static map layer + animated towers, enemies and effects.
// The map is 16x10 tiles. In portrait the whole map is turned 90° so it fills a tall screen.
import { COLS, ROWS, TOWERS, ENEMIES, LEVELS, WORLDS } from './data.js';
import { towerStats } from './sim.js';
import { rng } from './waves.js';

export const THEMES = {
  meadow: { bg: '#1d3524', ground: '#78b257', ground2: '#6aa64c', tuft: '#5b9440', path: '#e2c48f', edge: '#b9925c', water: '#4f9fd0', water2: '#7cc3ea',
    tree: ['#3f8f3c', '#4fa046', '#2f7631'], trunk: '#6b4a2c', rock: '#9aa0a6', flower: ['#ffe36e', '#ff9ec7', '#ffffff'], pad: '#c9c3b5', ambient: 'firefly' },
  marsh: { bg: '#2a2418', ground: '#8f9b4f', ground2: '#849248', tuft: '#6f7c3b', path: '#c9a675', edge: '#9a7a4d', water: '#3f8a92', water2: '#6cb6b9',
    tree: ['#d98b3a', '#e3a548', '#b96a2c'], trunk: '#5a3f26', rock: '#8a8f86', flower: ['#f3d36b', '#e89a5a'], pad: '#bdb39e', ambient: 'firefly' },
  frost: { bg: '#141d2e', ground: '#e4edf5', ground2: '#d6e2ee', tuft: '#c3d3e3', path: '#a7b4c6', edge: '#8291a8', water: '#a9d9f2', water2: '#d8f1ff',
    tree: ['#2f6a64', '#3b7d74', '#25554f'], trunk: '#4a3a2e', rock: '#8c99a8', flower: [], pad: '#aab4c2', ambient: 'snow' },
};

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.fx = []; this.parts = []; this.floaters = [];
    this.shake = 0; this.time = 0;
    this.ambient = [];
    this.cam = { s: 40, ox: 0, oy: 0, portrait: false };
  }

  // area = map region in CSS px; full = whole canvas size in CSS px
  resize(fullW, fullH, dpr, area) {
    this.dpr = dpr; this.W = fullW; this.H = fullH;
    this.cv.width = Math.round(fullW * dpr); this.cv.height = Math.round(fullH * dpr);
    this.cv.style.width = fullW + 'px'; this.cv.style.height = fullH + 'px';
    const portrait = area.h > area.w * 1.02;
    const cols = portrait ? ROWS : COLS, rows = portrait ? COLS : ROWS;
    const pad = 10;
    const s = Math.max(8, Math.min((area.w - pad * 2) / cols, (area.h - pad * 2) / rows));
    this.cam = { s, portrait, ox: area.x + (area.w - cols * s) / 2, oy: area.y + (area.h - rows * s) / 2, mw: cols * s, mh: rows * s };
    this.bgDirty = true;
  }

  setLevel(levelIdx, world) {
    this.levelIdx = levelIdx; this.world = world;
    this.theme = THEMES[WORLDS[LEVELS[levelIdx].world].theme];
    this.hasAir = LEVELS[levelIdx].pool.some(([t]) => t === 'moth') || LEVELS[levelIdx].boss === 'queen';
    this.fx = []; this.parts = []; this.floaters = [];
    this.ambient = Array.from({ length: 26 }, (_, i) => ({ x: Math.random() * COLS, y: Math.random() * ROWS, p: Math.random() * 6.28, sp: 0.2 + Math.random() * 0.3 }));
    this.bgDirty = true;
  }

  worldTransform(ctx = this.ctx, dpr = this.dpr, cam = this.cam, sx = 0, sy = 0) {
    const { s, ox, oy, portrait } = cam;
    if (portrait) ctx.setTransform(0, dpr * s, -dpr * s, 0, dpr * (ox + ROWS * s + sx), dpr * (oy + sy));
    else ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + sx), dpr * (oy + sy));
  }
  toScreen(x, y) {
    const { s, ox, oy, portrait } = this.cam;
    return portrait ? { x: ox + (ROWS - y) * s, y: oy + x * s } : { x: ox + x * s, y: oy + y * s };
  }
  toWorld(sx, sy) {
    const { s, ox, oy, portrait } = this.cam;
    return portrait ? { x: (sy - oy) / s, y: ROWS - (sx - ox) / s } : { x: (sx - ox) / s, y: (sy - oy) / s };
  }

  // ---------------- static background ----------------
  buildBackground() {
    const { W, H, dpr } = this;
    const bg = this.bg || (this.bg = document.createElement('canvas'));
    bg.width = this.cv.width; bg.height = this.cv.height;
    const c = bg.getContext('2d');
    const th = this.theme;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createRadialGradient(bg.width / 2, bg.height / 2, 0, bg.width / 2, bg.height / 2, Math.max(bg.width, bg.height) * 0.7);
    g.addColorStop(0, shade(th.bg, 18)); g.addColorStop(1, th.bg);
    c.fillStyle = g; c.fillRect(0, 0, bg.width, bg.height);
    // map shadow
    const { ox, oy, mw, mh } = this.cam;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 30 * dpr; c.shadowOffsetY = 8 * dpr;
    c.fillStyle = th.ground;
    roundRect(c, ox * dpr, oy * dpr, mw * dpr, mh * dpr, 14 * dpr); c.fill();
    c.restore();
    c.save();
    roundRect(c, ox * dpr, oy * dpr, mw * dpr, mh * dpr, 14 * dpr); c.clip();
    this.worldTransform(c);
    drawMapLayer(c, this.world.map, th, this.levelIdx, this.portraitRot());
    c.restore();
    // inner vignette
    c.save();
    roundRect(c, ox * dpr, oy * dpr, mw * dpr, mh * dpr, 14 * dpr); c.clip();
    const v = c.createRadialGradient((ox + mw / 2) * dpr, (oy + mh / 2) * dpr, Math.min(mw, mh) * 0.35 * dpr, (ox + mw / 2) * dpr, (oy + mh / 2) * dpr, Math.max(mw, mh) * 0.75 * dpr);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.28)');
    c.fillStyle = v; c.fillRect(0, 0, bg.width, bg.height);
    c.restore();
    this.bgDirty = false;
  }

  // ---------------- events -> effects ----------------
  event(ev) {
    const P = this.parts;
    switch (ev.k) {
      case 'die': {
        const E = ENEMIES[ev.type];
        const n = E.boss ? 40 : 10;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.28, v = 0.6 + Math.random() * (E.boss ? 3 : 1.6);
          P.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, t: 0, c: E.color, r: 0.05 + Math.random() * 0.05 });
        }
        this.floaters.push({ x: ev.x, y: ev.y, text: '+' + ev.gold, t: 0, c: '#ffd45c' });
        if (E.boss) this.shake = 0.6;
        break;
      }
      case 'boom': {
        this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: ev.r, t: 0, T: 0.35, c: '255,190,90' });
        for (let i = 0; i < (ev.big ? 22 : 12); i++) {
          const a = Math.random() * 6.28, v = 0.8 + Math.random() * 2.2;
          P.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.3, t: 0, c: i % 3 ? '#ffb347' : '#6b6259', r: 0.05 + Math.random() * 0.07 });
        }
        if (ev.big) this.shake = Math.max(this.shake, 0.15);
        break;
      }
      case 'frost':
        this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: ev.r, t: 0, T: 0.3, c: '170,230,255' });
        for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; P.push({ x: ev.x, y: ev.y, vx: Math.cos(a), vy: Math.sin(a), life: 0.4, t: 0, c: '#dff6ff', r: 0.04 }); }
        break;
      case 'aura': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: ev.r, t: 0, T: 0.5, c: '190,235,255', soft: true }); break;
      case 'zap': if (this.cam.portrait) { ev.pts[0] = [ev.pts[0][0] - 0.38, ev.pts[0][1] + 0.35]; } else ev.pts[0][1] -= 0.03;
        this.fx.push({ k: 'zap', pts: ev.pts, t: 0, T: 0.2, big: ev.big, seed: Math.random() * 1000 }); break;
      case 'heal': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: ev.r, t: 0, T: 0.6, c: '140,255,150', soft: true }); break;
      case 'summon': this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: 1.2, t: 0, T: 0.5, c: '230,150,255' }); break;
      case 'build': case 'upgrade':
        this.fx.push({ k: 'ring', x: ev.x, y: ev.y, r: ev.big ? 1.2 : 0.8, t: 0, T: 0.45, c: '255,230,140' });
        for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; P.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 1.4, life: 0.5, t: 0, c: '#ffe9a6', r: 0.04 }); }
        break;
      case 'sell': this.floaters.push({ x: ev.x, y: ev.y, text: 'Sold', t: 0, c: '#ffffff' }); break;
      case 'leak': this.shake = Math.max(this.shake, ev.lives > 1 ? 0.45 : 0.2); this.flash = 0.35; break;
    }
  }

  // ---------------- frame ----------------
  draw(state, world, sel, dt) {
    const ctx = this.ctx, th = this.theme, dpr = this.dpr;
    this.time += dt;
    if (this.bgDirty) this.buildBackground();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake -= dt; const m = this.shake * 10; sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m; }
    const { ox, oy, mw, mh } = this.cam;
    ctx.save();
    roundRect(ctx, ox * dpr, oy * dpr, mw * dpr, mh * dpr, 14 * dpr); ctx.clip();
    this.worldTransform(ctx, dpr, this.cam, sx, sy);
    const map = world.map, t = this.time;

    // water shimmer
    ctx.globalAlpha = 0.35;
    for (const d of map.deco) if (d.c === '~' && th.ambient !== 'snow') {
      const w = (Math.sin(t * 1.4 + d.x * 1.7 + d.y) + 1) / 2;
      ctx.strokeStyle = th.water2; ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(d.x + 0.2 + w * 0.2, d.y + 0.4); ctx.lineTo(d.x + 0.5 + w * 0.2, d.y + 0.4); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // flight line
    if (this.hasAir) {
      ctx.save(); ctx.setLineDash([0.12, 0.22]); ctx.lineDashOffset = -t * 0.4;
      ctx.strokeStyle = 'rgba(214,160,255,0.55)'; ctx.lineWidth = 0.05;
      for (const r of map.flyRoutes) { ctx.beginPath(); ctx.moveTo(r.pts[0][0], r.pts[0][1]); ctx.lineTo(r.pts[1][0], r.pts[1][1]); ctx.stroke(); }
      ctx.restore();
    }

    // spawn portals
    for (const s of map.spawns) drawPortal(ctx, s.x + 0.5, s.y + 0.5, t);
    // keep glow
    ctx.save(); ctx.translate(map.keep.x + 0.5, map.keep.y + 0.5); ctx.rotate(this.portraitRot());
    drawKeepGlow(ctx, 0, 0, t, state ? state.lives / state.maxLives : 1);
    ctx.restore();

    // selection: pad highlight & range preview
    if (sel) {
      if (sel.pad != null) {
        const p = map.pads[sel.pad];
        const pulse = 0.5 + Math.sin(t * 5) * 0.5;
        ctx.strokeStyle = `rgba(255,236,150,${0.6 + pulse * 0.4})`; ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(p.x, p.y, 0.44 + pulse * 0.04, 0, 6.29); ctx.stroke();
      }
      if (sel.range) {
        ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.035;
        ctx.setLineDash([0.15, 0.1]);
        ctx.beginPath(); ctx.arc(sel.rx, sel.ry, sel.range, 0, 6.29); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (state) {
      // towers
      for (const tw of state.towers) {
        ctx.save(); ctx.translate(tw.x, tw.y);
        const s = towerStats(state, tw);
        const recoil = tw.kind === 'cannon' && s.rate ? Math.max(0, tw.cd - s.rate + 0.18) / 0.18 : 0;
        drawTower(ctx, tw.kind, tw.tier, tw.spec, tw.aim, t + tw.id, recoil, this.portraitRot());
        ctx.restore();
      }
      // beams
      const byId = new Map(state.enemies.map((e) => [e.id, e]));
      for (const tw of state.towers) if (tw.kind === 'lantern') for (const b of tw.beams) {
        const e = byId.get(b.id); if (!e) continue;
        const heat = Math.min(1, b.t / 2.5);
        const P = this.cam.portrait;
        drawBeam(ctx, tw.x - (P ? 0.33 : 0), tw.y - (P ? 0 : 0.33), e.x, e.y, heat, t, tw.spec);
      }
      // enemies (ground first, then flyers)
      const list = state.enemies.slice().sort((a, b) => (a.fly - b.fly) || (a.y - b.y));
      for (const e of list) drawEnemy(ctx, e, t, this.cam.portrait);
      // projectiles
      for (const p of state.shots) drawShot(ctx, p, this);
    }

    // effects
    this.fx = this.fx.filter((f) => (f.t += dt) < f.T);
    for (const f of this.fx) {
      const k = f.t / f.T;
      if (f.k === 'ring') {
        ctx.strokeStyle = `rgba(${f.c},${(1 - k) * (f.soft ? 0.5 : 0.9)})`; ctx.lineWidth = f.soft ? 0.05 : 0.08 * (1 - k) + 0.02;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (f.soft ? 1 : 0.3 + k * 0.7), 0, 6.29); ctx.stroke();
        if (!f.soft) { ctx.fillStyle = `rgba(${f.c},${(1 - k) * 0.25})`; ctx.fill(); }
      } else if (f.k === 'zap') drawZap(ctx, f.pts, 1 - k, f.seed + Math.floor(f.t * 30), f.big);
    }
    // particles
    this.parts = this.parts.filter((p) => (p.t += dt) < p.life);
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
      ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ambient
    for (const a of this.ambient) {
      if (th.ambient === 'snow') {
        a.x += Math.sin(t + a.p) * 0.003; a.y += a.sp * dt * 1.2;
        if (a.y > ROWS + 0.2) { a.y = -0.2; a.x = Math.random() * COLS; }
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(a.x, a.y, 0.035, 0, 6.29); ctx.fill();
      } else {
        a.x += Math.cos(t * 0.5 + a.p) * dt * 0.25; a.y += Math.sin(t * 0.7 + a.p * 2) * dt * 0.25;
        const g = (Math.sin(t * 2 + a.p * 3) + 1) / 2;
        ctx.fillStyle = `rgba(255,240,150,${0.15 + g * 0.55})`; ctx.beginPath(); ctx.arc(a.x, a.y, 0.03 + g * 0.02, 0, 6.29); ctx.fill();
      }
    }
    ctx.restore();

    // upright overlays: health bars, floaters
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = this.cam.s;
    if (state) for (const e of state.enemies) {
      const E = ENEMIES[e.type];
      if (e.hp >= e.maxHp && !E.boss) continue;
      const p = this.toScreen(e.x, e.y);
      const w = (E.boss ? 1.3 : 0.6) * S, h = Math.max(3, S * 0.07);
      const y = p.y - (E.r + (e.fly ? 0.45 : 0.18)) * S - h;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, p.x - w / 2 - 1, y - 1, w + 2, h + 2, h); ctx.fill();
      const f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = f > 0.5 ? '#7be36b' : f > 0.25 ? '#f2c94c' : '#ff6b5b';
      roundRect(ctx, p.x - w / 2, y, w * f, h, h / 2); ctx.fill();
    }
    this.floaters = this.floaters.filter((f) => (f.t += dt) < 0.9);
    ctx.font = `700 ${Math.round(S * 0.3)}px ui-rounded, -apple-system, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const p = this.toScreen(f.x, f.y);
      ctx.globalAlpha = 1 - f.t / 0.9;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(f.text, p.x, p.y - S * 0.4 - f.t * S * 0.6);
      ctx.fillStyle = f.c; ctx.fillText(f.text, p.x, p.y - S * 0.4 - f.t * S * 0.6);
    }
    ctx.globalAlpha = 1;
    // stun stars etc. could go here
    if (this.flash > 0) {
      this.flash -= dt;
      ctx.fillStyle = `rgba(255,40,40,${Math.max(0, this.flash) * 0.5})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }
  }

  portraitRot() { return this.cam.portrait ? -Math.PI / 2 : 0; }
}

// ======================= drawing helpers =======================
export function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function drawMapLayer(c, map, th, levelIdx, rot = 0) {
  const R = rng(1000 + levelIdx * 17);
  c.fillStyle = th.ground; c.fillRect(-1, -1, COLS + 2, ROWS + 2);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (R() < 0.5) { c.fillStyle = th.ground2; c.globalAlpha = 0.5 + R() * 0.5; c.fillRect(x, y, 1, 1); }
  }
  c.globalAlpha = 1;
  // soft blotches
  for (let i = 0; i < 40; i++) {
    c.fillStyle = R() < 0.5 ? th.ground2 : shade(th.ground, 8);
    c.globalAlpha = 0.35; c.beginPath(); c.arc(R() * COLS, R() * ROWS, 0.4 + R() * 1.2, 0, 6.29); c.fill();
  }
  c.globalAlpha = 1;
  // tufts and flowers
  c.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = R() * COLS, y = R() * ROWS;
    c.strokeStyle = th.tuft; c.lineWidth = 0.025;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.04, y - 0.1); c.moveTo(x, y); c.lineTo(x + 0.05, y - 0.09); c.stroke();
    if (th.flower.length && R() < 0.12) { c.fillStyle = th.flower[Math.floor(R() * th.flower.length)]; c.beginPath(); c.arc(x + 0.1, y, 0.04, 0, 6.29); c.fill(); }
  }
  // water
  const water = map.deco.filter((d) => d.c === '~');
  c.fillStyle = shade(th.water, -25);
  for (const d of water) { roundRect(c, d.x - 0.08, d.y - 0.04, 1.16, 1.16, 0.35); c.fill(); }
  c.fillStyle = th.water;
  for (const d of water) { roundRect(c, d.x - 0.02, d.y - 0.02, 1.04, 1.04, 0.3); c.fill(); }
  c.strokeStyle = th.water2; c.lineWidth = 0.035; c.globalAlpha = 0.6;
  for (const d of water) if (R() < 0.6) { c.beginPath(); c.moveTo(d.x + 0.2 + R() * 0.3, d.y + 0.3 + R() * 0.4); c.lineTo(d.x + 0.5 + R() * 0.3, d.y + 0.3 + R() * 0.4); c.stroke(); }
  c.globalAlpha = 1;
  // paths
  const routes = map.routes.flat();
  const strokeAll = (w, col) => {
    c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round';
    for (const r of routes) { c.beginPath(); r.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
  };
  strokeAll(0.94, 'rgba(0,0,0,0.12)');
  strokeAll(0.86, th.edge);
  strokeAll(0.72, th.path);
  // pebbles on path
  for (const t of map.pathTiles) for (let k = 0; k < 3; k++) {
    c.fillStyle = R() < 0.5 ? shade(th.path, -22) : shade(th.path, 14);
    c.beginPath(); c.arc(t.x + 0.2 + R() * 0.6, t.y + 0.2 + R() * 0.6, 0.025 + R() * 0.02, 0, 6.29); c.fill();
  }
  // pads
  for (const p of map.pads) {
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(p.x + 0.04, p.y + 0.06, 0.4, 0.38, 0, 0, 6.29); c.fill();
    c.fillStyle = shade(th.pad, -30); c.beginPath(); c.arc(p.x, p.y, 0.39, 0, 6.29); c.fill();
    c.fillStyle = th.pad; c.beginPath(); c.arc(p.x, p.y - 0.02, 0.35, 0, 6.29); c.fill();
    c.strokeStyle = shade(th.pad, -18); c.lineWidth = 0.025;
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.beginPath(); c.moveTo(p.x + Math.cos(a) * 0.17, p.y - 0.02 + Math.sin(a) * 0.17); c.lineTo(p.x + Math.cos(a) * 0.35, p.y - 0.02 + Math.sin(a) * 0.35); c.stroke(); }
    c.beginPath(); c.arc(p.x, p.y - 0.02, 0.17, 0, 6.29); c.stroke();
  }
  // decorations
  for (const d of map.deco) {
    if (d.c === '~') continue;
    c.save(); c.translate(d.x + 0.5, d.y + 0.5); c.rotate(rot);
    const x = 0, y = 0;
    if (d.c === 't') {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x + 0.08, y + 0.12, 0.4, 0.3, 0, 0, 6.29); c.fill();
      if (th.ambient === 'snow') {
        for (let k = 0; k < 3; k++) {
          const yy = y + 0.25 - k * 0.22, w = 0.38 - k * 0.09;
          c.fillStyle = th.tree[k % 3]; c.beginPath(); c.moveTo(x - w, yy); c.lineTo(x + w, yy); c.lineTo(x, yy - 0.36); c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.moveTo(x - w * 0.5, yy - 0.18); c.lineTo(x + w * 0.4, yy - 0.2); c.lineTo(x, yy - 0.36); c.closePath(); c.fill();
        }
      } else {
        c.fillStyle = th.trunk; c.fillRect(x - 0.05, y, 0.1, 0.25);
        const cols = th.tree;
        [[-0.14, -0.02, 0.27], [0.15, 0.0, 0.25], [0, -0.17, 0.3]].forEach(([dx, dy, r], k) => {
          c.fillStyle = cols[k % cols.length]; c.beginPath(); c.arc(x + dx, y + dy, r, 0, 6.29); c.fill();
        });
        c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(x - 0.07, y - 0.25, 0.12, 0, 6.29); c.fill();
      }
    } else if (d.c === 'r') {
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(x + 0.05, y + 0.12, 0.32, 0.2, 0, 0, 6.29); c.fill();
      c.fillStyle = shade(th.rock, -20);
      c.beginPath(); c.moveTo(x - 0.3, y + 0.15); c.lineTo(x - 0.2, y - 0.15); c.lineTo(x + 0.05, y - 0.25); c.lineTo(x + 0.3, y - 0.05); c.lineTo(x + 0.28, y + 0.16); c.closePath(); c.fill();
      c.fillStyle = th.rock;
      c.beginPath(); c.moveTo(x - 0.2, y + 0.05); c.lineTo(x - 0.15, y - 0.12); c.lineTo(x + 0.05, y - 0.2); c.lineTo(x + 0.2, y - 0.05); c.closePath(); c.fill();
      if (th.ambient === 'snow') { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 0.15, y - 0.12); c.lineTo(x + 0.05, y - 0.22); c.lineTo(x + 0.12, y - 0.1); c.closePath(); c.fill(); }
    }
    c.restore();
  }
  // keep (castle)
  c.save(); c.translate(map.keep.x + 0.5, map.keep.y + 0.5); c.rotate(rot);
  drawKeep(c, 0, 0, th);
  c.restore();
}

function drawKeep(c, x, y, th) {
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x + 0.05, y + 0.3, 0.55, 0.25, 0, 0, 6.29); c.fill();
  const wall = th.ambient === 'snow' ? '#7d8796' : '#a89f91', dark = th.ambient === 'snow' ? '#5f6977' : '#857c70';
  c.fillStyle = dark; c.fillRect(x - 0.45, y - 0.15, 0.9, 0.45);
  c.fillStyle = wall; c.fillRect(x - 0.45, y - 0.2, 0.9, 0.4);
  for (const dx of [-0.42, 0.42]) {
    c.fillStyle = dark; c.fillRect(x + dx - 0.13, y - 0.45, 0.26, 0.75);
    c.fillStyle = wall; c.fillRect(x + dx - 0.13, y - 0.5, 0.26, 0.72);
    c.fillStyle = '#b3473e'; c.beginPath(); c.moveTo(x + dx - 0.17, y - 0.48); c.lineTo(x + dx + 0.17, y - 0.48); c.lineTo(x + dx, y - 0.78); c.closePath(); c.fill();
  }
  c.fillStyle = '#5a3a26'; c.beginPath(); c.arc(x, y + 0.08, 0.13, Math.PI, 0); c.fillRect(x - 0.13, y + 0.08, 0.26, 0.12); c.fill();
}

function drawKeepGlow(c, x, y, t, health) {
  const fl = 0.85 + Math.sin(t * 7) * 0.05 + Math.sin(t * 13) * 0.04;
  const g = c.createRadialGradient(x, y - 0.25, 0, x, y - 0.25, 1.1 * fl);
  g.addColorStop(0, `rgba(255,214,110,${0.55 * health + 0.1})`); g.addColorStop(1, 'rgba(255,190,80,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y - 0.25, 1.1 * fl, 0, 6.29); c.fill();
  c.fillStyle = '#5a3a26'; c.fillRect(x - 0.015, y - 0.55, 0.03, 0.22);
  c.fillStyle = `rgba(255,230,150,${0.9})`; c.beginPath(); c.arc(x, y - 0.33, 0.08 * fl, 0, 6.29); c.fill();
}

function drawPortal(c, x, y, t) {
  for (let i = 0; i < 3; i++) {
    c.strokeStyle = `rgba(150,90,220,${0.5 - i * 0.13})`; c.lineWidth = 0.06;
    c.beginPath(); c.arc(x, y, 0.22 + i * 0.12, t * (2 + i) + i, t * (2 + i) + i + 4); c.stroke();
  }
  const g = c.createRadialGradient(x, y, 0, x, y, 0.4);
  g.addColorStop(0, 'rgba(40,10,60,0.8)'); g.addColorStop(1, 'rgba(80,30,120,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, 0.4, 0, 6.29); c.fill();
}

// ---------- towers (drawn around 0,0 in tile units) ----------
export function drawTower(c, kind, tier, spec, aim, t, recoil = 0, rot = 0) {
  const T = TOWERS[kind];
  const lvl = spec >= 0 ? 3 : tier;
  // base
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(0.04, 0.08, 0.38, 0.33, 0, 0, 6.29); c.fill();
  const baseCol = ['#8c8479', '#9a9286', '#a9a196', '#c2a66a'][lvl];
  c.fillStyle = shade(baseCol.startsWith('#') ? baseCol : '#999999', -35); c.beginPath(); c.arc(0, 0.03, 0.34, 0, 6.29); c.fill();
  c.fillStyle = baseCol; c.beginPath(); c.arc(0, 0, 0.32, 0, 6.29); c.fill();
  // tier pips (upright-ish around the base)
  for (let i = 0; i < lvl; i++) {
    const a = rot + Math.PI * 0.5 + (i - (lvl - 1) / 2) * 0.42;
    c.fillStyle = spec >= 0 ? '#ffe17a' : '#fff6d8';
    c.beginPath(); c.arc(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.045, 0, 6.29); c.fill();
  }
  const col = T.color;
  if (kind === 'archer') {
    c.fillStyle = '#7a5332'; c.beginPath(); c.arc(0, 0, 0.21, 0, 6.29); c.fill();
    c.fillStyle = '#9c6d43'; c.beginPath(); c.arc(0, 0, 0.16, 0, 6.29); c.fill();
    c.save(); c.rotate(aim);
    c.strokeStyle = spec === 0 ? '#3d2a1a' : '#5a3d24'; c.lineWidth = 0.06; c.lineCap = 'round';
    const len = spec === 0 ? 0.34 : 0.26;
    c.beginPath(); c.arc(0.02, 0, len, -1.0, 1.0); c.stroke();
    c.strokeStyle = '#efe3c8'; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(0.02 + Math.cos(-1) * len, Math.sin(-1) * len); c.lineTo(-0.08, 0); c.lineTo(0.02 + Math.cos(1) * len, Math.sin(1) * len); c.stroke();
    c.fillStyle = col; c.fillRect(-0.1, -0.025, 0.36, 0.05);
    if (spec === 1) { c.fillRect(-0.1, -0.12, 0.3, 0.035); c.fillRect(-0.1, 0.085, 0.3, 0.035); }
    c.restore();
  } else if (kind === 'cannon') {
    c.fillStyle = '#5d5853'; c.beginPath(); c.arc(0, 0, 0.22, 0, 6.29); c.fill();
    c.save(); c.rotate(aim); c.translate(-recoil * 0.08, 0);
    const w = spec === 0 ? 0.17 : 0.13, l = spec === 0 ? 0.42 : 0.36;
    c.fillStyle = '#2f2c2a'; roundRect(c, -0.05, -w, l, w * 2, 0.05); c.fill();
    c.fillStyle = '#4a4542'; roundRect(c, -0.05, -w * 0.6, l - 0.04, w * 0.8, 0.04); c.fill();
    c.fillStyle = '#1a1817'; c.beginPath(); c.arc(l - 0.05, 0, w * 0.7, 0, 6.29); c.fill();
    c.restore();
    c.fillStyle = spec === 1 ? '#e0b34a' : '#6e6964'; c.beginPath(); c.arc(0, 0, 0.1, 0, 6.29); c.fill();
  } else if (kind === 'frost') {
    const bob = Math.sin(t * 2.2) * 0.03;
    const g = c.createRadialGradient(0, -0.1, 0, 0, -0.1, 0.45);
    g.addColorStop(0, 'rgba(160,230,255,0.55)'); g.addColorStop(1, 'rgba(160,230,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, -0.1, 0.45, 0, 6.29); c.fill();
    c.save(); c.rotate(rot); c.translate(0, -0.08 + bob);
    const n = spec === 0 ? 6 : 4, R = spec >= 0 ? 0.26 : 0.22;
    c.fillStyle = '#bfefff'; c.strokeStyle = '#ffffff'; c.lineWidth = 0.02;
    c.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2 + t * 0.4; const r = i % 2 ? R * 0.45 : R; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = spec === 1 ? '#5bb8ff' : '#e9fbff'; c.beginPath(); c.arc(0, 0, 0.07, 0, 6.29); c.fill();
    c.restore();
  } else if (kind === 'lantern') {
    c.save(); c.rotate(rot);
    c.fillStyle = '#3c3228'; c.fillRect(-0.04, -0.3, 0.08, 0.3);
    const fl = 0.9 + Math.sin(t * 9) * 0.06;
    const g = c.createRadialGradient(0, -0.33, 0, 0, -0.33, 0.5 * fl);
    g.addColorStop(0, spec === 1 ? 'rgba(255,170,255,0.7)' : 'rgba(255,215,110,0.75)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, -0.33, 0.5 * fl, 0, 6.29); c.fill();
    c.fillStyle = '#2b241d'; roundRect(c, -0.13, -0.47, 0.26, 0.27, 0.05); c.fill();
    c.fillStyle = spec === 1 ? '#ffc9ff' : spec === 0 ? '#fff3b0' : '#ffd96a'; roundRect(c, -0.09, -0.43, 0.18, 0.19, 0.04); c.fill();
    c.fillStyle = '#2b241d'; c.beginPath(); c.moveTo(-0.15, -0.47); c.lineTo(0.15, -0.47); c.lineTo(0, -0.58); c.closePath(); c.fill();
    c.restore();
  } else if (kind === 'storm') {
    c.save(); c.rotate(rot);
    c.fillStyle = '#3e3a52'; c.beginPath(); c.moveTo(-0.16, 0.05); c.lineTo(0.16, 0.05); c.lineTo(0.06, -0.3); c.lineTo(-0.06, -0.3); c.closePath(); c.fill();
    c.strokeStyle = '#c58b4a'; c.lineWidth = 0.035;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, -0.05 - i * 0.09, 0.13 - i * 0.025, 0.035, 0, 0, 6.29); c.stroke(); }
    const pulse = 0.85 + Math.sin(t * 6) * 0.15;
    const g = c.createRadialGradient(0, -0.38, 0, 0, -0.38, 0.32);
    g.addColorStop(0, 'rgba(200,180,255,0.9)'); g.addColorStop(1, 'rgba(160,130,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, -0.38, 0.32 * pulse, 0, 6.29); c.fill();
    c.fillStyle = spec === 1 ? '#fff1a0' : '#efe8ff'; c.beginPath(); c.arc(0, -0.38, 0.09, 0, 6.29); c.fill();
    c.restore();
  }
}

function drawBeam(c, x1, y1, x2, y2, heat, t, spec) {
  const w = 0.05 + heat * 0.1 + Math.sin(t * 30) * 0.01;
  const col = spec === 1 ? [255, 150, 255] : [255, 210 - heat * 60, 90 - heat * 50];
  c.lineCap = 'round';
  c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},0.35)`; c.lineWidth = w * 2.6;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},0.95)`; c.lineWidth = w;
  c.stroke();
  c.strokeStyle = 'rgba(255,255,240,0.9)'; c.lineWidth = w * 0.35; c.stroke();
  c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.6)`; c.beginPath(); c.arc(x2, y2, 0.12 + heat * 0.1, 0, 6.29); c.fill();
}

function drawZap(c, pts, a, seed, big) {
  const R = rng(seed | 0);
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [w, col] of [[big ? 0.16 : 0.11, `rgba(160,130,255,${a * 0.45})`], [0.04, `rgba(245,240,255,${a})`]]) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      if (i === 0) c.moveTo(x1, y1);
      const n = 4;
      for (let k = 1; k <= n; k++) {
        const f = k / n, j = k === n ? 0 : 0.14;
        c.lineTo(x1 + (x2 - x1) * f + (R() - 0.5) * j * 2, y1 + (y2 - y1) * f + (R() - 0.5) * j * 2);
      }
    }
    c.stroke();
  }
}

function drawShot(c, p, rd) {
  if (p.k === 'arrow') {
    c.save(); c.translate(p.x, p.y); c.rotate(p.a || 0);
    c.strokeStyle = p.big ? '#3d2a1a' : '#6b4a2c'; c.lineWidth = p.big ? 0.05 : 0.035;
    c.beginPath(); c.moveTo(-0.22, 0); c.lineTo(0.12, 0); c.stroke();
    c.fillStyle = '#d9d9d9'; c.beginPath(); c.moveTo(0.18, 0); c.lineTo(0.1, -0.04); c.lineTo(0.1, 0.04); c.closePath(); c.fill();
    c.restore();
  } else if (p.k === 'shard') {
    c.save(); c.translate(p.x, p.y); c.rotate(p.a || 0);
    c.fillStyle = '#e4f8ff'; c.beginPath(); c.moveTo(0.14, 0); c.lineTo(0, -0.05); c.lineTo(-0.1, 0); c.lineTo(0, 0.05); c.closePath(); c.fill();
    c.fillStyle = 'rgba(150,220,255,0.4)'; c.beginPath(); c.arc(0, 0, 0.1, 0, 6.29); c.fill();
    c.restore();
  } else if (p.k === 'shell') {
    const f = p.t / p.T;
    const x = p.x0 + (p.tx - p.x0) * f, y = p.y0 + (p.ty - p.y0) * f;
    const h = Math.sin(f * Math.PI) * (0.6 + p.T * 0.5);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x, y, 0.09, 0.06, 0, 0, 6.29); c.fill();
    // lift toward the top of the screen in either orientation
    const lx = rd.cam.portrait ? -h : 0, ly = rd.cam.portrait ? 0 : -h;
    c.fillStyle = '#26221f'; c.beginPath(); c.arc(x + lx, y + ly, p.big ? 0.13 : 0.09, 0, 6.29); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(x + lx - 0.03, y + ly - 0.03, 0.03, 0, 6.29); c.fill();
  }
}

// ---------- enemies ----------
export function drawEnemy(c, e, t, portrait) {
  const E = ENEMIES[e.type];
  const r = E.r;
  const lift = portrait ? [-0.45, 0] : [0, -0.45];
  let x = e.x, y = e.y;
  // lateral offset so crowds spread a little
  x += -Math.sin(e.a) * e.off; y += Math.cos(e.a) * e.off;
  const bob = Math.sin(t * 8 + e.id) * 0.03;
  if (e.fly) {
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(x, y, r * 0.8, r * 0.5, 0, 0, 6.29); c.fill();
    x += lift[0] + bob; y += lift[1] + bob;
  } else {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x + 0.03, y + r * 0.55, r * 0.95, r * 0.45, 0, 0, 6.29); c.fill();
  }
  c.save(); c.translate(x, y); c.rotate(e.a);
  const squish = 1 + Math.sin(t * 10 + e.id) * 0.06 * (e.stunT > 0 ? 0 : 1);
  const body = e.hitT > 0 ? '#ffffff' : E.color;
  const dark = e.hitT > 0 ? '#ffffff' : shade(E.color, -45);
  switch (e.type) {
    case 'scurrier': {
      c.strokeStyle = dark; c.lineWidth = 0.03;
      for (let i = -1; i <= 1; i++) { const s = Math.sin(t * 25 + i) * 0.06; c.beginPath(); c.moveTo(i * 0.08, 0); c.lineTo(i * 0.08 + s, -r * 1.1); c.moveTo(i * 0.08, 0); c.lineTo(i * 0.08 - s, r * 1.1); c.stroke(); }
      blob(c, r * 1.2 * squish, r * 0.85, body, dark);
      break;
    }
    case 'shell': {
      blob(c, r * squish, r * 0.95, shade(E.color, -20), dark);
      c.fillStyle = body; c.beginPath(); c.ellipse(-0.03, 0, r * 0.85, r * 0.8, 0, 0, 6.29); c.fill();
      c.strokeStyle = dark; c.lineWidth = 0.025;
      c.beginPath(); c.moveTo(-r * 0.7, 0); c.lineTo(r * 0.6, 0); c.moveTo(-0.03, -r * 0.75); c.lineTo(-0.03, r * 0.75); c.stroke();
      break;
    }
    case 'moth': case 'queen': {
      const f = Math.abs(Math.sin(t * 16 + e.id)) * 0.8 + 0.2;
      c.fillStyle = e.hitT > 0 ? '#fff' : shade(E.color, 25);
      for (const s of [-1, 1]) {
        c.beginPath(); c.ellipse(-r * 0.1, s * r * 0.75 * f, r * 0.75, r * 0.7 * f + 0.02, 0, 0, 6.29); c.fill();
      }
      c.fillStyle = e.hitT > 0 ? '#fff' : 'rgba(255,255,255,0.35)';
      for (const s of [-1, 1]) { c.beginPath(); c.arc(-r * 0.1, s * r * 0.75 * f, r * 0.22, 0, 6.29); c.fill(); }
      blob(c, r * 0.75, r * 0.35, body, dark);
      if (e.type === 'queen') crown(c, r);
      break;
    }
    case 'wisp': {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2);
      g.addColorStop(0, 'rgba(140,240,255,0.6)'); g.addColorStop(1, 'rgba(140,240,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2, 0, 6.29); c.fill();
      c.fillStyle = body;
      c.beginPath(); c.moveTo(r, 0); c.quadraticCurveTo(0, -r * 1.1, -r * 1.6, Math.sin(t * 9) * r * 0.4); c.quadraticCurveTo(0, r * 1.1, r, 0); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(r * 0.2, 0, r * 0.35, 0, 6.29); c.fill();
      break;
    }
    case 'mender': {
      const pulse = (Math.sin(t * 3 + e.id) + 1) / 2;
      c.strokeStyle = `rgba(140,255,150,${0.25 + pulse * 0.3})`; c.lineWidth = 0.03;
      c.beginPath(); c.arc(0, 0, r * 1.6 + pulse * 0.08, 0, 6.29); c.stroke();
      blob(c, r * squish, r, body, dark);
      c.fillStyle = '#ffffff'; c.fillRect(-0.025, -0.1, 0.05, 0.2); c.fillRect(-0.1, -0.025, 0.2, 0.05);
      break;
    }
    case 'brute': case 'ogre': case 'colossus': {
      blob(c, r * squish, r, body, dark);
      c.fillStyle = e.type === 'colossus' ? '#e6f4ff' : '#f2e6cf';
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(r * 0.5, s * r * 0.45); c.lineTo(r * 1.05, s * r * 0.75); c.lineTo(r * 0.65, s * r * 0.2); c.closePath(); c.fill(); }
      if (e.type === 'colossus') { c.fillStyle = 'rgba(200,240,255,0.7)'; for (let i = 0; i < 5; i++) { const a = i * 1.25; c.beginPath(); c.arc(Math.cos(a) * r * 0.55 - 0.05, Math.sin(a) * r * 0.55, r * 0.14, 0, 6.29); c.fill(); } }
      eyes(c, r, e.type === 'brute' ? '#ffde59' : '#ff5a3c');
      if (e.type === 'ogre') crown(c, r);
      break;
    }
    case 'splitter': {
      blob(c, r * squish, r, body, dark);
      c.strokeStyle = dark; c.lineWidth = 0.03;
      c.beginPath(); c.moveTo(-r * 0.8, -0.02); c.lineTo(-r * 0.3, 0.05); c.lineTo(0, -0.04); c.lineTo(r * 0.4, 0.04); c.stroke();
      eyes(c, r);
      break;
    }
    default: { // grub
      for (let i = 2; i >= 1; i--) { c.fillStyle = i === 2 ? dark : shade(E.color, -15); c.beginPath(); c.arc(-r * 0.75 * i, Math.sin(t * 8 + i + e.id) * 0.03, r * (1 - i * 0.18), 0, 6.29); c.fill(); }
      blob(c, r * squish, r * 0.9, body, dark);
      eyes(c, r);
    }
  }
  if (e.type === 'scurrier' || e.type === 'shell' || e.type === 'mender') eyes(c, r);
  c.restore();
  if (e.slowT > 0) {
    c.fillStyle = 'rgba(170,225,255,0.38)'; c.beginPath(); c.arc(x, y, r * 1.12, 0, 6.29); c.fill();
  }
  if (e.vulnT > 0) {
    c.strokeStyle = 'rgba(90,180,255,0.9)'; c.lineWidth = 0.03; c.beginPath(); c.arc(x, y, r * 1.25, 0, 6.29); c.stroke();
  }
  if (e.stunT > 0) {
    c.fillStyle = '#fff59a';
    for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.4 - r, 0.04, 0, 6.29); c.fill(); }
  }
}

function blob(c, rx, ry, body, dark) {
  c.fillStyle = dark; c.beginPath(); c.ellipse(0, 0.02, rx * 1.04, ry * 1.04, 0, 0, 6.29); c.fill();
  c.fillStyle = body; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, 6.29); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(-rx * 0.2, -ry * 0.35, rx * 0.45, ry * 0.3, 0, 0, 6.29); c.fill();
}
function eyes(c, r, col = '#ffffff') {
  for (const s of [-1, 1]) {
    c.fillStyle = col; c.beginPath(); c.arc(r * 0.45, s * r * 0.32, r * 0.2, 0, 6.29); c.fill();
    c.fillStyle = '#1d1d1d'; c.beginPath(); c.arc(r * 0.53, s * r * 0.32, r * 0.1, 0, 6.29); c.fill();
  }
}
function crown(c, r) {
  c.fillStyle = '#ffd23f';
  c.beginPath(); c.moveTo(-r * 0.4, -r * 0.35); c.lineTo(-r * 0.75, -r * 0.2); c.lineTo(-r * 0.6, 0); c.lineTo(-r * 0.75, r * 0.2); c.lineTo(-r * 0.4, r * 0.35); c.closePath(); c.fill();
}

// Small standalone pictures for the menus.
export function towerIcon(kind, size = 56, spec = -1, tier = 0) {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = size * dpr; cv.style.width = cv.style.height = size + 'px';
  const c = cv.getContext('2d');
  c.setTransform(size * dpr * 0.95, 0, 0, size * dpr * 0.95, size * dpr / 2, size * dpr * 0.6);
  drawTower(c, kind, tier, spec, -0.6, 0.5);
  return cv;
}
export function enemyIcon(type, size = 40) {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = size * dpr; cv.style.width = cv.style.height = size + 'px';
  const c = cv.getContext('2d');
  const r = ENEMIES[type].r;
  const k = size * dpr * 0.36 / Math.max(r * 1.6, 0.3);
  c.setTransform(k, 0, 0, k, size * dpr / 2, size * dpr / 2);
  drawEnemy(c, { type, x: 0, y: ENEMIES[type].flying ? 0 : 0, a: 0, off: 0, id: 1, hitT: 0, slowT: 0, vulnT: 0, stunT: 0, fly: false }, 0.3, false);
  return cv;
}
export function mapPreview(levelIdx, world, w = 240) {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const h = w * ROWS / COLS;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const c = cv.getContext('2d');
  c.setTransform(w * dpr / COLS, 0, 0, w * dpr / COLS, 0, 0);
  const th = THEMES[WORLDS[LEVELS[levelIdx].world].theme];
  drawMapLayer(c, world.map, th, levelIdx);
  for (const s of world.map.spawns) drawPortal(c, s.x + 0.5, s.y + 0.5, 0);
  return cv;
}
