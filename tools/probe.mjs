import { createGame, makeWorld } from '../js/sim.js';
import { waveSummary } from '../js/waves.js';
const i = +process.argv[2];
const s = createGame({ levelIdx: i }); const w = makeWorld(s);
for (let n = 0; n < w.L.waves; n++) { const ev = w.wave(n); console.log(n+1, JSON.stringify(waveSummary(ev)), 'hp x'+ev[0].hpMul.toFixed(2), 'dur', ev[ev.length-1].t); }
