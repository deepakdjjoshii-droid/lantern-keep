import { LEVELS, TOWERS } from '../js/data.js';
import { parseMap } from '../js/map.js';
let bad = 0;
LEVELS.forEach((L, i) => {
  try {
    const m = parseMap(L.map);
    const counts = m.routes.map(r => r.length);
    const lens = m.routes.map(rs => rs.map(r => r.len.toFixed(0)).join('/'));
    // pads with no route point within archer range
    const far = m.pads.filter(p => !m.routes.flat().some(r => sample(r).some(([x,y]) => Math.hypot(x-p.x,y-p.y) <= 2.6)));
    console.log(`L${i+1} ${L.name.padEnd(15)} spawns=${m.spawns.length} routes=${counts} len=${lens} pads=${m.pads.length}` + (far.length ? ` FAR:${far.map(p=>`${p.x-0.5},${p.y-0.5}`)}` : ''));
  } catch (e) { bad++; console.log(`L${i+1} ${L.name} ERROR ${e.message}`); }
});
function sample(r){ const out=[]; for(let i=1;i<r.pts.length;i++){const [ax,ay]=r.pts[i-1],[bx,by]=r.pts[i]; const n=Math.ceil(Math.hypot(bx-ax,by-ay)*4); for(let k=0;k<=n;k++) out.push([ax+(bx-ax)*k/n, ay+(by-ay)*k/n]);} return out; }
process.exit(bad);
