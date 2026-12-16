// Progress lives in this device's storage (localStorage), written after every change.
import { PERKS } from './data.js';

const KEY = 'lanternkeep.save.v1';
const BACKUP_KEY = 'lanternkeep.save.v1.bak';

export function defaultSave() {
  return {
    v: 1, unlocked: 0, levels: {}, endless: {}, perks: [], seen: {},
    tutorial: false, settings: { music: true, sfx: true, musicVol: 0.5, sfxVol: 0.8 },
    current: null, created: Date.now(),
  };
}

export function load() {
  for (const k of [KEY, BACKUP_KEY]) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const s = JSON.parse(raw);
      if (s && s.v === 1) return { ...defaultSave(), ...s, settings: { ...defaultSave().settings, ...(s.settings || {}) } };
    } catch (e) { /* try the backup copy */ }
  }
  return defaultSave();
}

let lastGood = 0;
export function store(save) {
  try {
    const raw = JSON.stringify(save);
    localStorage.setItem(KEY, raw);
    // keep a second copy every so often in case a write is ever interrupted
    if (Date.now() - lastGood > 20000) { localStorage.setItem(BACKUP_KEY, raw); lastGood = Date.now(); }
    return true;
  } catch (e) { return false; }
}

export function starsEarned(save) {
  return Object.values(save.levels).reduce((a, l) => a + (l.stars || 0), 0);
}
export function starsSpent(save) {
  return save.perks.reduce((a, id) => a + (PERKS.find((p) => p.id === id)?.cost || 0), 0);
}

// Backup code: the save as text, with a checksum so typos are caught.
export function exportCode(save) {
  const data = { ...save, current: null };
  const json = JSON.stringify(data);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return 'LK1-' + checksum(b64) + '-' + b64;
}
export function importCode(code) {
  const m = /^LK1-([0-9a-z]+)-(.+)$/.exec(code.trim().replace(/\s+/g, ''));
  if (!m) throw new Error('That does not look like a Lantern Keep backup code.');
  if (checksum(m[2]) !== m[1]) throw new Error('The code is incomplete or has a typo.');
  const s = JSON.parse(decodeURIComponent(escape(atob(m[2]))));
  if (!s || s.v !== 1) throw new Error('Unknown save version.');
  return { ...defaultSave(), ...s };
}
function checksum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not supported */ }
}
