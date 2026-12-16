// For each level, finds the hardest difficulty the bot can still beat,
// then reports how the shipped LEVEL_DIFF values play.
// Usage: node tools/balance.mjs [calibrate]
import { LEVELS, LEVEL_DIFF } from '../js/data.js';
import { playBot } from './bot.mjs';

const calibrate = process.argv[2] === 'calibrate';
const out = [];
for (let i = 0; i < LEVELS.length; i++) {
  if (calibrate) {
    let lo = 0.2, hi = 4;
    for (let k = 0; k < 9; k++) {
      const mid = (lo + hi) / 2;
      const r = playBot(i, { diff: mid });
      if (r.win) lo = mid; else hi = mid;
    }
    out.push(+lo.toFixed(2));
    console.log(`L${i + 1} ${LEVELS[i].name.padEnd(15)} max diff bot beats: ${lo.toFixed(2)}`);
  } else {
    const r = playBot(i, {});
    const h = playBot(i, { mode: 'hard' });
    console.log(`L${i + 1} ${LEVELS[i].name.padEnd(15)} diff=${LEVEL_DIFF[i]} normal: ${r.win ? 'WIN' : 'lose'} ${r.lives}/${r.maxLives} ★${r.stars} ${(r.t / 60).toFixed(1)}min | hard: ${h.win ? 'WIN' : 'lose'} ${h.lives}/${h.maxLives} wave ${h.wave}`);
  }
}
if (calibrate) console.log(JSON.stringify(out));
