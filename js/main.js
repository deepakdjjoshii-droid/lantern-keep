// Lantern Keep — app shell: screens, input, game loop, saving.
import { TOWERS, TOWER_ORDER, ENEMIES, LEVELS, WORLDS, PERKS, HARD_HP } from './data.js';
import {
  createGame, makeWorld, step, build, upgrade, chooseSpec, sell, cycleTarget, callWave, canCallWave,
  earlyBonus, towerStats, upgradeCost, sellValue, towerUnlocked, stars, STATE_VERSION,
} from './sim.js';
import { waveSummary } from './waves.js';
import { Renderer, towerIcon, enemyIcon, mapPreview } from './render.js';
import { Audio } from './audio.js';
import * as Save from './save.js';

const VERSION = '1.0.0';
const STEP = 1 / 60;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ico = (n, cls = '') => `<span class="ico ${n} ${cls}"></span>`;

const save = Save.load();
const audio = new Audio();
audio.setSettings(save.settings);
const rd = new Renderer($('#cv'));

let mode = 'title';
let game = null;           // { state, world }
let sel = null;            // { pad, kind } | { tower, spec }
let paused = false;
let modalOpen = false;
let attract = null;
let worldTab = 0;
let ctxKey = '';
let saveTimer = 0;
let pendingResult = null;

// ---------- icons (drawn once, kept as data URLs) ----------
const iconCache = {};
function tImg(kind, spec = -1, tier = 0) {
  const k = `t${kind}${spec}${tier}`;
  if (!iconCache[k]) iconCache[k] = towerIcon(kind, 56, spec, tier).toDataURL();
  return `<img src="${iconCache[k]}" alt="">`;
}
function eImg(type) {
  const k = 'e' + type;
  if (!iconCache[k]) iconCache[k] = enemyIcon(type, 44).toDataURL();
  return `<img src="${iconCache[k]}" alt="" width="30" height="30">`;
}

// ---------- layout ----------
function safeInsets() {
  const cs = getComputedStyle($('#safe'));
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const portrait = H > W;
  document.body.classList.toggle('portrait', portrait);
  const si = safeInsets();
  let area = { x: si.l, y: si.t, w: W - si.l - si.r, h: H - si.t - si.b };
  if (mode === 'game') {
    const r = $('#panel').getBoundingClientRect();
    if (portrait) area = { x: si.l, y: si.t, w: W - si.l - si.r, h: r.top - si.t };
    else area = { x: si.l, y: si.t, w: r.left - si.l, h: H - si.t - si.b };
  }
  rd.resize(W, H, Math.min(window.devicePixelRatio || 1, 2), area);
}
window.addEventListener('resize', () => { layout(); });
window.addEventListener('orientationchange', () => setTimeout(layout, 250));
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('pointerdown', () => audio.unlock(), true);
document.addEventListener('touchend', () => audio.unlock(), true);

// ---------- screens ----------
function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
}
function goTitle() {
  mode = 'title'; game = null; sel = null;
  $('#panel').classList.add('hidden');
  showScreen('scrTitle');
  startAttract();
  audio.setMood('menu');
  refreshTitle();
  layout();
}
function refreshTitle() {
  const cur = save.current;
  const btn = $('#btnContinue');
  if (cur && LEVELS[cur.levelIdx]) {
    btn.hidden = false;
    btn.innerHTML = `Continue <small style="display:block;font-size:14px;opacity:.8">${esc(LEVELS[cur.levelIdx].name)} · wave ${cur.wave}${cur.mode === 'hard' ? ' · Hard' : cur.mode === 'endless' ? ' · Endless' : ''}</small>`;
    $('#btnPlay').classList.remove('primary');
  } else { btn.hidden = true; $('#btnPlay').classList.add('primary'); }
  const free = Save.starsEarned(save) - Save.starsSpent(save);
  $('#perkPill').textContent = free > 0 ? '★ ' + free : '';
}

// attract mode: a self-playing level behind the title
function startAttract() {
  const levelIdx = 1;
  const state = createGame({ levelIdx, mode: 'normal' });
  const world = makeWorld(state);
  state.gold = 99999;
  const plan = [[2, 'archer'], [6, 'cannon'], [9, 'frost'], [0, 'archer'], [11, 'cannon'], [4, 'archer'], [7, 'frost']];
  for (const [p, k] of plan) if (world.map.pads[p]) build(state, world, p, k);
  for (const tw of state.towers) { upgrade(state, world, tw.id); upgrade(state, world, tw.id); }
  world.events.length = 0;
  callWave(state, world);
  attract = { state, world };
  rd.setLevel(levelIdx, world);
}
function stepAttract(dt) {
  const { state, world } = attract;
  for (let i = 0; i < 2; i++) step(state, world, dt / 2);
  for (const ev of world.events) rd.event(ev);
  world.events.length = 0;
  if (state.over || state.wave > 7) startAttract();
  else if (!state.enemies.length && !state.pending.length) callWave(state, world);
}

// ---------- level select ----------
function openLevels() {
  showScreen('scrLevels');
  worldTab = Math.min(2, LEVELS[Math.min(save.unlocked, LEVELS.length - 1)].world);
  renderLevels();
}
function renderLevels() {
  $('#lvlStars').textContent = Save.starsEarned(save) + ' / ' + LEVELS.length * 3;
  const tabs = $('#worldTabs');
  tabs.innerHTML = WORLDS.map((w, i) => {
    const first = LEVELS.findIndex((l) => l.world === i);
    const locked = first > save.unlocked;
    return `<button class="tab ${i === worldTab ? 'on' : ''} ${locked ? 'locked' : ''}" data-world="${i}">${locked ? ico('lock') + ' ' : ''}${esc(w.name)}</button>`;
  }).join('');
  const grid = $('#levelGrid');
  grid.innerHTML = '';
  LEVELS.forEach((L, i) => {
    if (L.world !== worldTab) return;
    const rec = save.levels[i] || {};
    const locked = i > save.unlocked;
    const b = document.createElement('button');
    b.className = 'lvl' + (locked ? ' locked' : '');
    b.dataset.level = i;
    b.appendChild(previewFor(i, 240));
    const st = [0, 1, 2].map((k) => ico('star', k < (rec.stars || 0) ? 'on' : '')).join('');
    b.insertAdjacentHTML('beforeend', `<div class="name"><span><span class="num">${i + 1}</span>${esc(L.name)}</span><span class="stars">${rec.hard ? ico('crown') : ''}${st}</span></div>` + (locked ? `<div class="lockover">${ico('lock')}</div>` : ''));
    grid.appendChild(b);
  });
}
const previewWorlds = {};
function previewFor(i, w) {
  if (!previewWorlds[i]) previewWorlds[i] = makeWorld(createGame({ levelIdx: i }));
  return mapPreview(i, previewWorlds[i], w);
}
$('#worldTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-world]'); if (!b) return;
  const i = +b.dataset.world;
  if (LEVELS.findIndex((l) => l.world === i) > save.unlocked) { toast('Finish the previous world first'); audio.play('deny'); return; }
  worldTab = i; audio.play('tap'); renderLevels();
});
$('#levelGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-level]'); if (!b) return;
  const i = +b.dataset.level;
  if (i > save.unlocked) { toast('Beat the level before it to unlock'); audio.play('deny'); return; }
  audio.play('tap');
  levelModal(i);
});

function levelModal(i) {
  const L = LEVELS[i], rec = save.levels[i] || {};
  const newTypes = L.pool.map(([t]) => t).concat(L.boss ? [L.boss] : []);
  const towersNew = TOWER_ORDER.filter((k) => TOWERS[k].unlock === i && i > 0);
  const card = openModal(`
    <h2>${i + 1}. ${esc(L.name)}</h2>
    <div class="prev"></div>
    <p class="small" style="text-align:center">${L.waves} waves · ${L.gold} gold to start${L.boss ? ' · <b>Boss level</b>' : ''}</p>
    <div class="preview" style="justify-content:center">${newTypes.map((t) => `<span class="en">${eImg(t)}${esc(ENEMIES[t].name)}</span>`).join('')}</div>
    ${towersNew.length ? `<p style="text-align:center">New tower: <b>${towersNew.map((k) => TOWERS[k].name).join(', ')}</b></p>` : ''}
    <div class="stack">
      <button class="btn primary xl" data-go="normal">Play ${rec.stars ? '· best ' + '★'.repeat(rec.stars) : ''}</button>
      <button class="btn xl ${rec.stars ? '' : 'off'}" data-go="hard">${ico('skull')} Hard ${rec.hard ? '· ' + ico('crown') + ' done' : rec.stars ? '' : '· beat Normal first'}</button>
      <button class="btn" data-close>Back</button>
    </div>`);
  card.querySelector('.prev').appendChild(previewFor(i, Math.min(440, window.innerWidth - 80)));
  card.onclick = (e) => {
    const go = e.target.closest('[data-go]');
    if (go) {
      if (go.dataset.go === 'hard' && !rec.stars) { toast('Win this level on Normal first'); audio.play('deny'); return; }
      if (go.dataset.go === 'hard') {
        closeModal();
        confirmBox(`Hard mode: enemies have ${Math.round((HARD_HP - 1) * 100)}% more health and you have only 10 lives. Win to earn a crown.`, 'Start Hard', () => startLevel(i, 'hard'));
        return;
      }
      closeModal(); startLevel(i, go.dataset.go);
    }
  };
}

// ---------- perks ----------
function renderPerks() {
  const free = Save.starsEarned(save) - Save.starsSpent(save);
  $('#perkStars').textContent = free;
  $('#perkList').innerHTML = PERKS.map((p) => {
    const owned = save.perks.includes(p.id);
    return `<div class="perk ${owned ? 'owned' : ''}"><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>
      <button class="btn ${owned ? 'green' : free >= p.cost ? 'primary' : 'off'}" data-perk="${p.id}">${owned ? 'Owned' : ico('star') + ' ' + p.cost}</button></div>`;
  }).join('');
}
$('#perkList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-perk]'); if (!b) return;
  const p = PERKS.find((x) => x.id === b.dataset.perk);
  if (save.perks.includes(p.id)) return;
  const free = Save.starsEarned(save) - Save.starsSpent(save);
  if (free < p.cost) { toast('Earn more stars by winning levels'); audio.play('deny'); return; }
  save.perks.push(p.id); Save.store(save); audio.play('upgrade'); renderPerks();
});
$('#btnRefund').addEventListener('click', () => {
  if (!save.perks.length) return;
  save.perks = []; Save.store(save); audio.play('sell'); renderPerks();
  toast('All stars refunded');
});

// ---------- endless ----------
function renderEndless() {
  const grid = $('#endlessGrid');
  grid.innerHTML = '';
  let any = false;
  LEVELS.forEach((L, i) => {
    if (!(save.levels[i] && save.levels[i].stars)) return;
    any = true;
    const b = document.createElement('button');
    b.className = 'lvl'; b.dataset.endless = i;
    b.appendChild(previewFor(i, 240));
    b.insertAdjacentHTML('beforeend', `<div class="name"><span><span class="num">${i + 1}</span>${esc(L.name)}</span><span class="small">best: ${save.endless[i] || 0} waves</span></div>`);
    grid.appendChild(b);
  });
  if (!any) grid.innerHTML = '<p class="hint" style="grid-column:1/-1">Win your first level to unlock Endless mode on it.</p>';
}
$('#endlessGrid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-endless]'); if (!b) return;
  audio.play('tap'); startLevel(+b.dataset.endless, 'endless');
});

// ---------- title buttons ----------
$('#btnPlay').onclick = () => { audio.play('tap'); openLevels(); };
$('#btnContinue').onclick = () => { audio.play('tap'); resumeSaved(); };
$('#btnEndless').onclick = () => { audio.play('tap'); showScreen('scrEndless'); renderEndless(); };
$('#btnPerks').onclick = () => { audio.play('tap'); showScreen('scrPerks'); renderPerks(); };
$('#btnSettings').onclick = () => { audio.play('tap'); settingsModal(); };
for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => { audio.play('tap'); showScreen('scrTitle'); refreshTitle(); };

// ---------- game ----------
function startLevel(levelIdx, m, resumeState = null) {
  if (game && game.state && !game.state.over && game.state.mode === 'endless') recordEndless(game.state);
  const state = resumeState || createGame({ levelIdx, mode: m, perks: save.perks });
  const world = makeWorld(state);
  game = { state, world }; sel = null; paused = false; attract = null; ctxKey = '';
  mode = 'game';
  showScreen('none');
  $('#panel').classList.remove('hidden');
  layout();
  rd.setLevel(levelIdx, world);
  setMusicForLevel();
  save.current = state; Save.store(save);
  updateHud(true);
  if (levelIdx === 0 && !save.tutorial && !resumeState) howToModal();
  else if (resumeState) { paused = true; pauseModal(true); }
}
function resumeSaved() {
  const st = save.current;
  if (!st || st.v !== STATE_VERSION || !LEVELS[st.levelIdx] || !Array.isArray(st.towers) || !Array.isArray(st.enemies)) { save.current = null; Save.store(save); refreshTitle(); return; }
  startLevel(st.levelIdx, st.mode, st);
}
function setMusicForLevel() {
  if (!game) return;
  const L = LEVELS[game.state.levelIdx];
  const bossOut = game.state.enemies.some((e) => ENEMIES[e.type].boss);
  audio.setMood(bossOut ? 'boss' : WORLDS[L.world].theme);
}
function persist() {
  if (game && !game.state.over) save.current = game.state;
  Save.store(save);
}

function handleEvents() {
  const { state, world } = game;
  for (const ev of world.events) {
    rd.event(ev); audio.event(ev);
    if (ev.k === 'wave') {
      persist();
      let msg = state.mode === 'endless' ? `Wave ${ev.n}` : `Wave ${ev.n} of ${state.total}`;
      const extra = (ev.bonus || 0) + (ev.waveGold || 0);
      if (extra) msg += ` · +${extra} gold`;
      toast(ev.boss ? 'A boss approaches!' : msg);
    }
    if (ev.k === 'boss') { audio.setMood('boss'); }
    if (ev.k === 'leak') bump('#sLives');
    if (ev.k === 'win' || ev.k === 'lose') finish(ev.k === 'win');
  }
  world.events.length = 0;
  // first sighting of an enemy type -> a short card
  for (const e of state.enemies) {
    if (!save.seen[e.type]) {
      save.seen[e.type] = true; Save.store(save);
      enemyModal(e.type);
      break;
    }
  }
}

function finish(win) {
  const st = game.state;
  const i = st.levelIdx;
  save.current = null;
  let starsWon = 0, newCrown = false, firstWin = false;
  if (st.mode === 'endless') recordEndless(st);
  else if (win) {
    starsWon = stars(st);
    const rec = save.levels[i] || (save.levels[i] = { stars: 0, hard: false });
    firstWin = !rec.stars;
    rec.stars = Math.max(rec.stars, starsWon);
    if (st.mode === 'hard' && !rec.hard) { rec.hard = true; newCrown = true; }
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length - 1, i + 1));
  }
  Save.store(save);
  pendingResult = { win, starsWon, newCrown, firstWin, st };
  setTimeout(() => { if (pendingResult) resultModal(pendingResult); pendingResult = null; }, win ? 900 : 1300);
}
function recordEndless(st) {
  const waves = Math.max(0, st.wave - (st.over === 'lose' ? 1 : 0));
  if (waves > (save.endless[st.levelIdx] || 0)) save.endless[st.levelIdx] = waves;
  Save.store(save);
}

// ---------- input on the map ----------
let down = null;
const cv = $('#cv');
cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  if (moved < 16 && mode === 'game' && !modalOpen) tapMap(e.clientX, e.clientY);
});
cv.addEventListener('pointercancel', () => { down = null; });

function tapMap(sx, sy) {
  const { state, world } = game;
  const p = rd.toWorld(sx, sy);
  let best = -1, bd = 0.62;
  world.map.pads.forEach((pad, i) => { const d = Math.hypot(pad.x - p.x, pad.y - p.y); if (d < bd) { bd = d; best = i; } });
  if (best < 0) { if (sel) { sel = null; audio.play('tap'); } return; }
  const tw = state.towers.find((t) => t.pad === best);
  audio.play('tap');
  if (tw) sel = sel && sel.tower === tw.id ? null : { tower: tw.id, spec: null };
  else sel = sel && sel.pad === best ? null : { pad: best, kind: sel && sel.kind && sel.pad != null ? sel.kind : null };
  ctxKey = '';
}

// ---------- panel ----------
$('#ctx').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b || !game) return;
  const { state, world } = game;
  const act = b.dataset.act;
  if (act === 'pick') {
    const kind = b.dataset.kind;
    if (!towerUnlocked(kind, state.levelIdx)) { toast(`${TOWERS[kind].name} unlocks at level ${TOWERS[kind].unlock + 1}`); audio.play('deny'); return; }
    if (sel.kind === kind) doBuild(kind);
    else { sel.kind = kind; audio.play('tap'); }
  } else if (act === 'build') doBuild(sel.kind);
  else if (act === 'upgrade') {
    if (!upgrade(state, world, sel.tower)) { audio.play('deny'); toast('Not enough gold'); }
  } else if (act === 'spec') {
    const si = +b.dataset.spec;
    if (sel.spec === si) {
      if (!chooseSpec(state, world, sel.tower, si)) { audio.play('deny'); toast('Not enough gold'); } else sel.spec = null;
    } else { sel.spec = si; audio.play('tap'); }
  } else if (act === 'specgo') {
    if (!chooseSpec(state, world, sel.tower, sel.spec)) { audio.play('deny'); toast('Not enough gold'); } else sel.spec = null;
  } else if (act === 'target') { cycleTarget(state, sel.tower); audio.play('tap'); }
  else if (act === 'sell') {
    const tw = state.towers.find((t) => t.id === sel.tower);
    if (b.dataset.confirm) { sell(state, world, sel.tower); sel = null; }
    else { b.dataset.confirm = '1'; b.innerHTML = `Tap again to sell · +${sellValue(state, tw)}`; audio.play('tap'); return; }
  } else if (act === 'close') { sel = null; audio.play('tap'); }
  ctxKey = '';
});
function doBuild(kind) {
  const { state, world } = game;
  if (!kind) return;
  if (state.gold < TOWERS[kind].cost) { audio.play('deny'); toast('Not enough gold'); return; }
  if (build(state, world, sel.pad, kind)) {
    const tw = state.towers.find((t) => t.pad === sel.pad);
    sel = { tower: tw.id, spec: null };
    if (state.levelIdx === 0 && state.wave === 0 && state.towers.length === 1) setTimeout(() => toast('Tap Start when you are ready'), 400);
  }
}

function fmt(n) { return Math.round(n * 10) / 10; }
function statRows(kind, s, next) {
  const rows = [];
  const up = (a, b) => (b != null && fmt(b) > fmt(a) ? `<span class="up">→ ${fmt(b)}</span>` : '');
  if (s.dmg != null) rows.push(['Damage', `${fmt(s.dmg)}${up(s.dmg, next && next.dmg)}`]);
  if (s.dps != null) rows.push(['Damage/sec', `${fmt(s.dps)}${up(s.dps, next && next.dps)}${s.ramp ? ` <span class="small">(up to ×${s.ramp})</span>` : ''}`]);
  rows.push(['Range', `${fmt(s.range)}${up(s.range, next && next.range)}`]);
  if (s.rate) rows.push(['Shots/sec', `${fmt(1 / s.rate)}${next && next.rate ? up(1 / s.rate, 1 / next.rate) : ''}`]);
  if (s.slow) rows.push(['Slow', `${Math.round(s.slow * 100)}%${next && next.slow ? up(s.slow * 100, next.slow * 100) : ''}`]);
  if (s.splash) rows.push(['Blast', fmt(s.splash)]);
  if (s.chains) rows.push(['Leaps', `${s.chains}${up(s.chains, next && next.chains)}`]);
  if (s.multi) rows.push(['Targets', s.multi]);
  if (s.beams) rows.push(['Beams', s.beams]);
  rows.push(['Hits flyers', TOWERS[kind].air ? 'Yes' : '<span style="color:var(--red)">No</span>']);
  return `<div class="kv">${rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div>`;
}

function renderCtx() {
  const { state, world } = game;
  const el = $('#ctx');
  const tw = sel && sel.tower != null ? state.towers.find((t) => t.id === sel.tower) : null;
  if (sel && sel.tower != null && !tw) sel = null;
  const key = JSON.stringify([sel, state.gold, tw && [tw.tier, tw.spec, tw.target, tw.kills], state.wave, state.over, rd.cam.portrait]);
  if (key === ctxKey) return;
  ctxKey = key;
  if (!sel) {
    const L = LEVELS[state.levelIdx];
    let html = `<div class="ctxtitle">${esc(L.name)}${state.mode === 'hard' ? ' · Hard' : state.mode === 'endless' ? ' · Endless' : ''}</div>`;
    html += `<p class="tipline">${state.wave === 0 ? 'Tap a <b>stone pad</b> on the map to build a tower, then press <b>Start</b>.' : 'Tap a pad to build, or a tower to upgrade it.'}</p>`;
    if (canCallWave(state)) {
      const sum = waveSummary(world.wave(state.wave));
      html += `<div class="ctxtitle">Next wave</div><div class="preview">${Object.entries(sum).map(([t, n]) => `<span class="en">${eImg(t)}×${n}</span>`).join('')}</div>`;
    }
    el.innerHTML = html;
    return;
  }
  if (sel.pad != null) {
    let html = `<div class="ctxtitle">Build a tower</div><div class="towers">`;
    for (const k of TOWER_ORDER) {
      const T = TOWERS[k], locked = !towerUnlocked(k, state.levelIdx);
      html += `<button class="tbtn ${sel.kind === k ? 'sel' : ''} ${locked ? 'locked' : ''} ${state.gold < T.cost ? 'poor' : ''}" data-act="pick" data-kind="${k}">
        ${locked ? `<span style="height:48px;display:grid;place-items:center;font-size:26px">${ico('lock')}</span>` : tImg(k)}
        <span>${T.name}</span><span class="cost">${locked ? 'Lvl ' + (T.unlock + 1) : T.cost}</span></button>`;
    }
    html += `</div>`;
    if (sel.kind) {
      const T = TOWERS[sel.kind];
      const s = towerStats(state, { kind: sel.kind, tier: 0, spec: -1 });
      html += `<div class="detail"><h3>${T.name}</h3><p>${esc(T.desc)}</p>${rd.cam.portrait ? '' : statRows(sel.kind, s)}
        <button class="btn ${state.gold >= T.cost ? 'primary' : 'off'}" style="width:100%" data-act="build">Build · ${T.cost} gold</button></div>`;
    } else html += `<p class="tipline" style="margin-top:10px">Pick a tower to see its range, then tap again to build.</p>`;
    el.innerHTML = html;
    return;
  }
  // tower selected
  const T = TOWERS[tw.kind];
  const s = towerStats(state, tw);
  const c = upgradeCost(tw);
  const name = tw.spec >= 0 ? T.specs[tw.spec].name : `${T.name} · level ${tw.tier + 1}`;
  let html = `<div class="detail" style="margin-top:0"><h3>${tImg(tw.kind, tw.spec, tw.tier)}${esc(name)}</h3>`;
  if (typeof c === 'number') {
    const next = towerStats(state, tw, tw.kind, tw.tier + 1, -1);
    html += statRows(tw.kind, s, next);
    html += `<button class="btn ${state.gold >= c ? 'primary' : 'off'}" style="width:100%;margin-bottom:8px" data-act="upgrade">Upgrade · ${c} gold</button>`;
  } else if (c === 'spec') {
    html += statRows(tw.kind, s);
    html += `<div class="ctxtitle">Choose a final upgrade</div><div class="specs">${T.specs.map((sp, i) => `
      <button class="spec ${sel.spec === i ? 'sel' : ''} ${state.gold < sp.cost ? 'poor' : ''}" data-act="spec" data-spec="${i}"><b>${esc(sp.name)}</b>${esc(sp.desc)}<br><span class="cost">${sp.cost} gold</span></button>`).join('')}</div>`;
    if (sel.spec != null) html += `<button class="btn ${state.gold >= T.specs[sel.spec].cost ? 'primary' : 'off'}" style="width:100%;margin-bottom:8px" data-act="specgo">Get ${esc(T.specs[sel.spec].name)} · ${T.specs[sel.spec].cost}</button>`;
  } else {
    html += `<p>${esc(T.specs[tw.spec].desc)}</p>` + statRows(tw.kind, s);
  }
  const tl = { first: 'First', last: 'Last', strong: 'Strongest', close: 'Closest' }[tw.target];
  html += `<div class="row">${tw.spec === 0 && tw.kind === 'frost' ? '' : `<button class="btn small" data-act="target">Aim: ${tl}</button>`}
    <button class="btn small" data-act="sell">Sell · +${sellValue(state, tw)}</button></div>
    <p class="small" style="margin:8px 2px 0">Defeated ${tw.kills} · damage ${Math.round(tw.dealt)}</p></div>`;
  el.innerHTML = html;
}

let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function bump(id) { const el = $(id).parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function updateHud(force) {
  if (!game) return;
  if (force) hudCache = {};
  const st = game.state;
  setText('#sLives', String(st.lives));
  setText('#sGold', String(st.gold));
  setText('#sWave', st.mode === 'endless' ? String(st.wave) : `${st.wave}/${st.total}`);
  setText('#btnSpeed', st.speed + '×');
  const btn = $('#btnWave');
  let lbl, sub = '', pulse = false, dis = false;
  if (st.over) { lbl = st.over === 'win' ? 'Victory!' : 'Defeat'; dis = true; }
  else if (st.wave === 0) { lbl = 'Start ▶'; sub = 'first wave'; pulse = true; }
  else if (canCallWave(st)) {
    const b = earlyBonus(st);
    lbl = 'Next wave'; sub = st.countdown != null ? `in ${Math.ceil(st.countdown)}s${b ? ' · +' + b + ' early' : ''}` : '';
  } else { lbl = 'Final wave'; sub = `${st.enemies.length + st.pending.length} left`; dis = true; }
  setText('#waveLbl', lbl); setText('#waveSub', sub);
  btn.classList.toggle('pulse', pulse); btn.classList.toggle('off', dis);
  renderCtx();
}
$('#btnWave').onclick = () => {
  if (!game || game.state.over) return;
  if (!callWave(game.state, game.world)) audio.play('deny');
  ctxKey = '';
};
$('#btnSpeed').onclick = () => {
  if (!game) return;
  game.state.speed = game.state.speed >= 3 ? 1 : game.state.speed + 1;
  audio.play('tap'); updateHud();
};
$('#btnPause').onclick = () => { if (game && !game.state.over) { audio.play('tap'); pauseModal(); } };

// ---------- modals ----------
let modalDone = null;
function openModal(html, onClose) {
  modalOpen = true;
  $('#modal').classList.remove('hidden');
  const card = $('#modalCard');
  card.innerHTML = html; card.onclick = null; card.scrollTop = 0;
  modalDone = onClose || null;
  card.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { audio.play('tap'); closeModal(); }));
  return card;
}
function closeModal() {
  $('#modal').classList.add('hidden');
  modalOpen = false;
  const f = modalDone; modalDone = null;
  if (f) f();
}
function confirmBox(text, okLabel, onOk, danger) {
  const card = openModal(`<p style="text-align:center;font-size:18px">${text}</p><div class="stack">
    <button class="btn ${danger ? 'danger' : 'primary'} xl" data-ok>${okLabel}</button><button class="btn" data-close>Cancel</button></div>`);
  card.querySelector('[data-ok]').onclick = () => { closeModal(); onOk(); };
}

function pauseModal(resumed) {
  paused = true;
  persist();
  const st = game.state;
  const card = openModal(`<h2>${resumed ? 'Welcome back' : 'Paused'}</h2>
    <p style="text-align:center" class="small">${esc(LEVELS[st.levelIdx].name)} · wave ${st.wave}${st.total ? '/' + st.total : ''} · ${st.lives} lives</p>
    <div class="stack">
      <button class="btn primary xl" data-resume>Resume</button>
      <button class="btn xl" data-restart>Restart level</button>
      <button class="btn xl" data-settings>Settings</button>
      <button class="btn xl" data-quit>Save &amp; quit to menu</button>
    </div>`, () => { paused = false; });
  card.querySelector('[data-resume]').onclick = () => { audio.play('tap'); closeModal(); };
  card.querySelector('[data-restart]').onclick = () => {
    audio.play('tap');
    modalDone = null; closeModal();
    confirmBox('Restart this level from wave 1?', 'Restart', () => { const s = game.state; startLevel(s.levelIdx, s.mode); }, true);
    $('#modalCard').querySelector('[data-close]').addEventListener('click', () => pauseModal());
  };
  card.querySelector('[data-settings]').onclick = () => { audio.play('tap'); modalDone = null; closeModal(); settingsModal(() => pauseModal()); };
  card.querySelector('[data-quit]').onclick = () => {
    audio.play('tap'); modalDone = null; closeModal();
    if (game.state.mode === 'endless') recordEndless(game.state);
    persist(); paused = false; goTitle();
  };
}

function howToModal() {
  const card = openModal(`<h2>How to play</h2><div class="howto">
    <div><span class="n">1</span><span>Creatures walk the path toward your <b>keep</b>. Each one that gets in costs lives.</span></div>
    <div><span class="n">2</span><span>Tap a round <b>stone pad</b>, pick a tower and tap again to build it.</span></div>
    <div><span class="n">3</span><span>Tap a tower to <b>upgrade</b> it, change its aim, or sell it.</span></div>
    <div><span class="n">4</span><span>Press <b>Start</b> when ready. Calling waves early earns bonus gold.</span></div>
    <div><span class="n">★</span><span>Keep 90% of your lives for 3 stars. Spend stars on <b>Upgrades</b>.</span></div>
  </div><div class="stack"><button class="btn primary xl" data-close>Let's go</button></div>`, () => { save.tutorial = true; Save.store(save); });
  return card;
}

function enemyModal(type) {
  const E = ENEMIES[type];
  const k = 'big' + type;
  if (!iconCache[k]) iconCache[k] = enemyIcon(type, 84).toDataURL();
  openModal(`<h2>${E.boss ? 'Boss!' : 'New enemy'}</h2>
    <div class="enemycard"><img src="${iconCache[k]}" alt=""><div><h3 style="margin:0 0 6px;font-size:22px">${esc(E.name)}</h3>
    <p style="margin:0">${esc(E.tip)}</p></div></div>
    <div class="stack"><button class="btn primary xl" data-close>Got it</button></div>`);
}

function resultModal({ win, starsWon, newCrown, firstWin, st }) {
  const L = LEVELS[st.levelIdx];
  const next = st.levelIdx + 1 < LEVELS.length && st.mode !== 'endless' && win;
  const free = Save.starsEarned(save) - Save.starsSpent(save);
  let head;
  if (st.mode === 'endless') head = `<h2>Endless over</h2><p style="text-align:center;font-size:20px">You survived <b>${Math.max(0, st.wave - 1)}</b> waves on ${esc(L.name)}.<br><span class="small">Best: ${save.endless[st.levelIdx] || 0}</span></p>`;
  else if (win) head = `<h2>${newCrown ? 'Hard mode conquered!' : 'Victory!'}</h2><div class="bigstars">${[0, 1, 2].map((k) => `<span class="ico star ${k < starsWon ? 'on' : ''}" style="animation-delay:${0.2 + k * 0.25}s"></span>`).join('')}</div>`;
  else head = `<h2>The keep has fallen</h2><p style="text-align:center">Try different towers, or upgrade the ones covering the most path.</p>`;
  const card = openModal(`${head}
    <div class="statgrid"><div><span>Lives kept</span><b>${st.lives}/${st.maxLives}</b></div><div><span>Defeated</span><b>${st.kills}</b></div>
    <div><span>Waves</span><b>${st.wave}${st.total ? '/' + st.total : ''}</b></div><div><span>Time</span><b>${Math.floor(st.t / 60)}:${String(Math.floor(st.t % 60)).padStart(2, '0')}</b></div></div>
    ${win && free > 0 ? `<p style="text-align:center">You have ${ico('star')} <b>${free}</b> to spend on Upgrades.</p>` : ''}
    ${firstWin && st.levelIdx === 5 ? '<p style="text-align:center"><b>World 2 unlocked</b> and Endless mode is open.</p>' : ''}
    ${firstWin && st.levelIdx === 11 ? '<p style="text-align:center"><b>World 3 unlocked!</b></p>' : ''}
    ${win && st.levelIdx === LEVELS.length - 1 && st.mode === 'normal' ? '<p style="text-align:center"><b>You saved the realm!</b> Try Hard mode for crowns, or Endless.</p>' : ''}
    <div class="stack">
      ${next ? '<button class="btn primary xl" data-next>Next level</button>' : ''}
      <button class="btn ${next ? '' : 'primary'} xl" data-retry>${win ? 'Play again' : 'Try again'}</button>
      <button class="btn xl" data-levels>Levels</button>
    </div>`);
  if (win) starsWon && [0, 1, 2].slice(0, starsWon).forEach((k) => setTimeout(() => audio.play('star', { i: k }), 300 + k * 250));
  const q = (s) => card.querySelector(s);
  if (q('[data-next]')) q('[data-next]').onclick = () => { closeModal(); levelModal(st.levelIdx + 1); };
  q('[data-retry]').onclick = () => { closeModal(); startLevel(st.levelIdx, st.mode); };
  q('[data-levels]').onclick = () => { closeModal(); goTitle(); if (st.mode === 'endless') { showScreen('scrEndless'); renderEndless(); } else openLevels(); };
}

function settingsModal(after) {
  const s = save.settings;
  const card = openModal(`<h2>Settings</h2>
    <div class="setting"><span>Music</span><button class="toggle ${s.music ? 'on' : ''}" data-tg="music" aria-label="Music"></button></div>
    <div class="setting"><span>Music volume</span><input type="range" min="0" max="1" step="0.05" value="${s.musicVol}" data-vol="musicVol"></div>
    <div class="setting"><span>Sound effects</span><button class="toggle ${s.sfx ? 'on' : ''}" data-tg="sfx" aria-label="Sound effects"></button></div>
    <div class="setting"><span>Effects volume</span><input type="range" min="0" max="1" step="0.05" value="${s.sfxVol}" data-vol="sfxVol"></div>
    <p class="small">If you hear nothing, check that the iPad's silent switch / mute is off.</p>
    <h3 style="margin:16px 0 6px">Backup</h3>
    <p class="small" style="margin-top:0">Your progress is saved on this iPad automatically. A backup code lets you restore it if website data is ever cleared.</p>
    <div class="row"><button class="btn small" data-export>Show backup code</button><button class="btn small" data-import>Restore from code</button></div>
    <div id="bk"></div>
    <h3 style="margin:16px 0 6px">App</h3>
    <p class="small" style="margin-top:0" id="swStatus">${swStatusText()}</p>
    <div class="row"><button class="btn small" data-update>Check for update</button><button class="btn small danger" data-reset>Reset progress</button></div>
    <p class="small">Lantern Keep ${VERSION} · runs fully offline, no accounts, no ads.</p>
    <div class="stack"><button class="btn primary xl" data-close>Done</button></div>`, after);
  card.onclick = async (e) => {
    const tg = e.target.closest('[data-tg]');
    if (tg) { s[tg.dataset.tg] = !s[tg.dataset.tg]; tg.classList.toggle('on', s[tg.dataset.tg]); audio.setSettings(s); Save.store(save); audio.play('tap'); return; }
    if (e.target.closest('[data-export]')) {
      const code = Save.exportCode(save);
      $('#bk').innerHTML = `<textarea readonly>${esc(code)}</textarea><button class="btn small" data-copy style="width:100%;margin-top:6px">Copy code</button>`;
      return;
    }
    if (e.target.closest('[data-copy]')) {
      const ta = $('#bk textarea'); ta.focus(); ta.select();
      try { await navigator.clipboard.writeText(ta.value); toast('Backup code copied'); } catch (err) { document.execCommand('copy'); toast('Backup code copied'); }
      return;
    }
    if (e.target.closest('[data-import]')) {
      $('#bk').innerHTML = `<textarea placeholder="Paste your backup code here"></textarea><button class="btn small primary" data-doimport style="width:100%;margin-top:6px">Restore</button>`;
      return;
    }
    if (e.target.closest('[data-doimport]')) {
      try {
        const ns = Save.importCode($('#bk textarea').value);
        Object.keys(save).forEach((k) => delete save[k]); Object.assign(save, ns);
        Save.store(save); audio.setSettings(save.settings);
        toast('Progress restored'); closeModal(); goTitle();
      } catch (err) { toast(err.message); audio.play('deny'); }
      return;
    }
    if (e.target.closest('[data-update]')) { checkUpdate(); return; }
    if (e.target.closest('[data-reset]')) {
      modalDone = null; closeModal();
      confirmBox('Erase all stars, upgrades and saved games on this iPad? This cannot be undone.', 'Erase everything', () => {
        const fresh = Save.defaultSave(); fresh.settings = save.settings;
        Object.keys(save).forEach((k) => delete save[k]); Object.assign(save, fresh);
        Save.store(save); goTitle(); toast('Progress reset');
      }, true);
    }
  };
  card.querySelectorAll('[data-vol]').forEach((r) => r.addEventListener('input', () => {
    s[r.dataset.vol] = +r.value; audio.setSettings(s); Save.store(save);
  }));
}

let toastT = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- offline support (service worker) ----------
let swReg = null;
function swStatusText() {
  if (!('serviceWorker' in navigator)) return 'Offline storage is not available in this browser.';
  if (navigator.serviceWorker.controller) return 'Saved on this device: plays with no internet.';
  return 'Preparing offline copy… (open once while online)';
}
async function checkUpdate() {
  if (!swReg) { toast('Offline copy not ready yet'); return; }
  if (!navigator.onLine) { toast('You are offline: nothing to check'); return; }
  try {
    await swReg.update();
    if (swReg.waiting || swReg.installing) updateReady();
    else toast('You have the latest version');
  } catch (e) { toast('Could not reach the update server'); }
}
function updateReady() {
  confirmBox('A new version of Lantern Keep is ready. Restart now to use it? Your progress is kept.', 'Restart', () => {
    persist();
    const w = swReg.waiting || swReg.installing;
    if (w) w.postMessage('skipWaiting');
  });
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    swReg = reg;
    const note = () => { $('#offlineNote').textContent = navigator.serviceWorker.controller ? 'Ready to play offline' : ''; };
    note();
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (sessionStorage.getItem('lk-reloading')) { note(); return; }
      if (reloadOnChange) { sessionStorage.setItem('lk-reloading', '1'); location.reload(); } else note();
    });
  }).catch(() => {});
}
let reloadOnChange = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
sessionStorage.removeItem('lk-reloading');
Save.requestPersistence();

// ---------- lifecycle ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist(); audio.suspend();
    if (mode === 'game' && game && !game.state.over && !modalOpen) pauseModal();
  }
});
window.addEventListener('pagehide', persist);

// ---------- main loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  let visDt = dt;
  if (mode === 'game' && game) {
    if (!paused && !modalOpen && !game.state.over) {
      acc += dt * game.state.speed;
      let n = 0;
      while (acc >= STEP && n < 12) { step(game.state, game.world, STEP); acc -= STEP; n++; }
      if (n >= 12) acc = 0;
      visDt = dt * Math.min(game.state.speed, 2);
      saveTimer += dt;
      if (saveTimer > 5) { saveTimer = 0; persist(); }
    } else if (game.state.over) {
      step(game.state, game.world, 0);
    } else visDt = 0;
    handleEvents();
    if (!game) { requestAnimationFrame(frame); return; }
    let s = null;
    if (sel) {
      if (sel.pad != null) {
        const p = game.world.map.pads[sel.pad];
        s = { pad: sel.pad };
        if (sel.kind) Object.assign(s, { range: towerStats(game.state, { kind: sel.kind, tier: 0, spec: -1 }).range, rx: p.x, ry: p.y });
      } else {
        const tw = game.state.towers.find((t) => t.id === sel.tower);
        if (tw) {
          const st = towerStats(game.state, tw, tw.kind, tw.tier, sel.spec != null ? sel.spec : tw.spec);
          s = { pad: tw.pad, range: st.range, rx: tw.x, ry: tw.y };
        }
      }
    }
    rd.draw(game.state, game.world, s, visDt);
    updateHud();
    if (!game.state.over && Math.random() < 0.02) setMusicForLevel();
  } else if (attract) {
    stepAttract(dt);
    rd.draw(attract.state, attract.world, null, dt);
  }
  requestAnimationFrame(frame);
}

// ---------- boot ----------
goTitle();
requestAnimationFrame(frame);
window.__lk = { save, get game() { return game; }, rd, VERSION, start: (i, m) => startLevel(i, m || 'normal') };
