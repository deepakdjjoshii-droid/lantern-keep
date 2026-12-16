// Parses an ASCII map into tiles, pads and enemy routes.
import { COLS, ROWS } from './data.js';

const PATHLIKE = new Set(['#', '+', 'K']);
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function parseMap(rows) {
  if (rows.length !== ROWS) throw new Error('map needs ' + ROWS + ' rows');
  const grid = rows.map((r, y) => {
    if (r.length !== COLS) throw new Error(`row ${y} has ${r.length} chars`);
    return r.split('');
  });
  const spawns = [], pads = [], deco = [];
  let keep = null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = grid[y][x];
    if (c === 'S') spawns.push({ x, y });
    else if (c === 'K') keep = { x, y };
    else if (c === 'o') pads.push({ x: x + 0.5, y: y + 0.5 });
    else if (c === 't' || c === 'r' || c === '~') deco.push({ x, y, c });
  }
  if (!keep) throw new Error('map has no keep');
  const at = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? ' ' : grid[y][x];

  // Every simple route from each spawn to the keep. '+' tiles are crossings:
  // walkers must go straight through them, and may cross them once per axis.
  const routes = spawns.map((s) => {
    const found = [];
    const seen = new Set();
    const walk = (x, y, dir, trail) => {
      if (found.length > 8) return;
      const c = at(x, y);
      if (c === 'K') { found.push(trail.slice()); return; }
      const dirs = c === '+' ? [dir] : DIRS.map((_, i) => i);
      for (const di of dirs) {
        if (di === ((dir + 2) & 3) && trail.length > 1) continue;
        const nx = x + DIRS[di][0], ny = y + DIRS[di][1];
        const nc = at(nx, ny);
        if (!PATHLIKE.has(nc)) continue;
        const key = nc === '+' ? `${nx},${ny},${di & 1}` : `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key); trail.push([nx, ny]);
        walk(nx, ny, di, trail);
        trail.pop(); seen.delete(key);
      }
    };
    seen.add(`${s.x},${s.y}`);
    walk(s.x, s.y, -1 & 3, [[s.x, s.y]]);
    if (!found.length) throw new Error(`spawn ${s.x},${s.y} cannot reach the keep`);
    return found.map((tiles) => makeRoute(simplify(withEntry(tiles))));
  });

  // Flyers go straight from the spawn to the keep.
  const flyRoutes = spawns.map((s) => {
    const r = routes[spawns.indexOf(s)][0];
    return makeRoute([r.pts[0], [keep.x + 0.5, keep.y + 0.5]]);
  });

  const pathTiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (PATHLIKE.has(grid[y][x]) || grid[y][x] === 'S') pathTiles.push({ x, y });
  return { grid, spawns, keep, pads, deco, routes, flyRoutes, pathTiles };
}

// Tile list -> points at tile centres, starting one tile outside the map edge.
function withEntry(tiles) {
  const pts = tiles.map(([x, y]) => [x + 0.5, y + 0.5]);
  const [a, b] = pts;
  const dx = Math.sign(a[0] - b[0]), dy = Math.sign(a[1] - b[1]);
  pts.unshift([a[0] + dx * 1.2, a[1] + dy * 1.2]);
  return pts;
}

function simplify(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = out[out.length - 1], c = pts[i], n = pts[i + 1];
    const d1x = Math.sign(c[0] - p[0]), d1y = Math.sign(c[1] - p[1]);
    const d2x = Math.sign(n[0] - c[0]), d2y = Math.sign(n[1] - c[1]);
    if (d1x !== d2x || d1y !== d2y) out.push(c);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function makeRoute(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}

// Position and heading at distance d along a route.
export function posAt(route, d, out = {}) {
  const { pts, cum } = route;
  if (d <= 0) { out.x = pts[0][0]; out.y = pts[0][1]; out.a = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]); return out; }
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const t = Math.min(1, (d - cum[i - 1]) / seg);
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
  out.x = ax + (bx - ax) * t; out.y = ay + (by - ay) * t; out.a = Math.atan2(by - ay, bx - ax);
  return out;
}
