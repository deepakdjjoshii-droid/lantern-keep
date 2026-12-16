// Lantern Keep — game content: towers, enemies, perks, worlds and the 18 hand-made maps.
// Map legend: . grass  # path  + path crossing  S spawn  K keep  o build pad
//             t tree   r rock  ~ water (ice in Frost world)

export const COLS = 16, ROWS = 10;

export const TOWERS = {
  archer: {
    name: 'Archer', cost: 70, unlock: 0, air: true, dmgType: 'phys', color: '#d8a45a',
    desc: 'Quick arrows at a single target. Hits flyers.',
    tiers: [
      { range: 2.6, dmg: 9, rate: 0.55 },
      { range: 2.8, dmg: 15, rate: 0.5, cost: 60 },
      { range: 3.0, dmg: 23, rate: 0.45, cost: 110 },
    ],
    specs: [
      { id: 'longbow', name: 'Longbow', cost: 210, desc: 'Huge range. Shots ignore armour.', range: 4.3, dmg: 70, rate: 0.95, pierce: true },
      { id: 'volley', name: 'Volley', cost: 200, desc: 'Fires at 3 targets at once.', range: 3.1, dmg: 24, rate: 0.36, multi: 3 },
    ],
  },
  cannon: {
    name: 'Cannon', cost: 110, unlock: 0, air: false, dmgType: 'phys', color: '#8f8a84',
    desc: 'Explosive shells hurt groups. Cannot hit flyers.',
    tiers: [
      { range: 2.4, dmg: 22, rate: 1.5, splash: 0.95 },
      { range: 2.5, dmg: 36, rate: 1.45, splash: 1.05, cost: 90 },
      { range: 2.6, dmg: 56, rate: 1.4, splash: 1.15, cost: 150 },
    ],
    specs: [
      { id: 'bertha', name: 'Big Bertha', cost: 260, desc: 'Massive shells, huge blast.', range: 3.3, dmg: 150, rate: 2.2, splash: 1.6 },
      { id: 'quake', name: 'Quake', cost: 240, desc: 'Blasts stun enemies briefly.', range: 2.7, dmg: 70, rate: 1.3, splash: 1.25, stun: 0.55 },
    ],
  },
  frost: {
    name: 'Frost', cost: 90, unlock: 0, air: true, dmgType: 'magic', color: '#7fd3f2',
    desc: 'Ice shards slow everything they splash.',
    tiers: [
      { range: 2.3, dmg: 5, rate: 0.9, slow: 0.35, slowDur: 1.6, splash: 0.6 },
      { range: 2.5, dmg: 8, rate: 0.85, slow: 0.42, slowDur: 1.8, splash: 0.7, cost: 80 },
      { range: 2.7, dmg: 12, rate: 0.8, slow: 0.5, slowDur: 2.0, splash: 0.8, cost: 130 },
    ],
    specs: [
      { id: 'blizzard', name: 'Blizzard', cost: 230, desc: 'Constant freezing storm around the tower.', range: 2.6, aura: true, dps: 16, slow: 0.6, slowDur: 0.5 },
      { id: 'shatter', name: 'Shatter', cost: 220, desc: 'Frozen enemies take +35% damage.', range: 2.9, dmg: 20, rate: 0.75, slow: 0.5, slowDur: 2.0, splash: 0.85, vuln: 2.2 },
    ],
  },
  lantern: {
    name: 'Lantern', cost: 150, unlock: 3, air: true, dmgType: 'magic', color: '#ffcf5a',
    desc: 'A steady beam that burns hotter the longer it holds a target.',
    tiers: [
      { range: 2.5, dps: 15, ramp: 3 },
      { range: 2.6, dps: 24, ramp: 3, cost: 120 },
      { range: 2.8, dps: 36, ramp: 3, cost: 180 },
    ],
    specs: [
      { id: 'sun', name: 'Sunbeam', cost: 280, desc: 'One blazing beam, ramps to x4.', range: 3.1, dps: 60, ramp: 4 },
      { id: 'prism', name: 'Prism', cost: 260, desc: 'Splits into three beams.', range: 2.9, dps: 32, ramp: 2.5, beams: 3 },
    ],
  },
  storm: {
    name: 'Storm', cost: 170, unlock: 6, air: true, dmgType: 'magic', color: '#b59cff',
    desc: 'Lightning that leaps between enemies.',
    tiers: [
      { range: 2.5, dmg: 22, rate: 1.4, chains: 3 },
      { range: 2.6, dmg: 34, rate: 1.3, chains: 4, cost: 140 },
      { range: 2.8, dmg: 50, rate: 1.2, chains: 5, cost: 200 },
    ],
    specs: [
      { id: 'tempest', name: 'Tempest', cost: 270, desc: 'Leaps to 9 enemies.', range: 3.0, dmg: 58, rate: 1.0, chains: 9 },
      { id: 'overcharge', name: 'Overcharge', cost: 270, desc: 'Huge bolts that stun.', range: 2.9, dmg: 150, rate: 1.15, chains: 3, stun: 0.5 },
    ],
  },
};
export const TOWER_ORDER = ['archer', 'cannon', 'frost', 'lantern', 'storm'];

export const ENEMIES = {
  grub:     { name: 'Grub', hp: 32, speed: 1.0, gold: 4, lives: 1, r: 0.25, cost: 1, color: '#86c95a', gap: 0.75,
              tip: 'Slow and soft. Any tower will do.' },
  scurrier: { name: 'Scurrier', hp: 20, speed: 1.85, gold: 3, lives: 1, r: 0.21, cost: 0.9, color: '#f0c94a', gap: 0.45,
              tip: 'Very fast. Frost towers slow them down.' },
  shell:    { name: 'Shellback', hp: 95, speed: 0.7, gold: 8, lives: 1, r: 0.31, cost: 2.6, color: '#8f98a8', gap: 1.1, armor: 0.5,
              tip: 'Armour halves Archer and Cannon damage. Frost, Lantern and Storm ignore it.' },
  moth:     { name: 'Moth', hp: 36, speed: 1.25, gold: 5, lives: 1, r: 0.25, cost: 1.3, color: '#cf9cf0', gap: 0.7, flying: true,
              tip: 'Flies straight to your keep. Cannons cannot hit flyers.' },
  wisp:     { name: 'Wisp', hp: 55, speed: 1.1, gold: 6, lives: 1, r: 0.24, cost: 1.8, color: '#78e0ee', gap: 0.8, mres: 0.6,
              tip: 'Resists magic. Arrows and cannons work best.' },
  splitter: { name: 'Splitter', hp: 70, speed: 0.9, gold: 5, lives: 1, r: 0.3, cost: 2.2, color: '#ec8a68', gap: 1.0, split: ['grub', 2],
              tip: 'Bursts into two Grubs when defeated.' },
  mender:   { name: 'Mender', hp: 62, speed: 0.85, gold: 9, lives: 1, r: 0.28, cost: 2.4, color: '#9fe39a', gap: 1.2, heal: { r: 1.6, amt: 0.08, every: 1.6 },
              tip: 'Heals nearby enemies. Take it out first (set towers to Strong or Close).' },
  brute:    { name: 'Brute', hp: 430, speed: 0.55, gold: 26, lives: 3, r: 0.42, cost: 11, color: '#b3746a', gap: 2.0, armor: 0.3,
              tip: 'A huge, slow tank that costs 3 lives if it gets through.' },
  ogre:     { name: 'Ogre King', hp: 2600, speed: 0.42, gold: 150, lives: 10, r: 0.56, cost: 60, color: '#a4b35a', gap: 3, armor: 0.25, boss: true,
              tip: 'The Ogre King! Costs 10 lives if he reaches the keep.' },
  queen:    { name: 'Moth Queen', hp: 3000, speed: 0.5, gold: 180, lives: 10, r: 0.55, cost: 60, color: '#e48ff0', gap: 3, flying: true, mres: 0.3, boss: true, summon: { type: 'moth', n: 3, every: 5 },
              tip: 'The Moth Queen flies and calls moths. Cannons cannot reach her.' },
  colossus: { name: 'Frost Colossus', hp: 6800, speed: 0.36, gold: 300, lives: 15, r: 0.62, cost: 80, color: '#9cc4e6', gap: 3, armor: 0.4, mres: 0.3, boss: true,
              tip: 'The Frost Colossus: armoured, magic-resistant and enormous. Use everything.' },
};

export const WORLDS = [
  { id: 'meadow', name: 'Meadow', theme: 'meadow' },
  { id: 'marsh', name: 'Marsh', theme: 'marsh' },
  { id: 'frost', name: 'Frost', theme: 'frost' },
];

// pool entries: [type, first wave index it can appear]
const W1 = [['grub', 0], ['scurrier', 2]];
const W2 = [['grub', 0], ['scurrier', 0], ['shell', 1], ['moth', 0], ['splitter', 2]];
const W3 = [['grub', 0], ['scurrier', 0], ['shell', 0], ['moth', 0], ['wisp', 1], ['splitter', 1], ['mender', 2]];

export const LEVELS = [
  // ---------------- World 1: Meadow ----------------
  { name: 'Meadow Path', world: 0, waves: 8, gold: 220, pool: W1, map: [
    't..t.....tt....t',
    'S###.o...o..o...',
    '...#..........t.',
    '.o.#.o.#####..r.',
    '...#...#...#.o..',
    't..#####.o.#....',
    '..o....o...#.o..',
    '.t..o...o..####K',
    '........r.......',
    't...tt....t...t.',
  ] },
  { name: 'Old Mill', world: 0, waves: 9, gold: 220, pool: W1, map: [
    '..t.....t...t..t',
    'S############...',
    '.o..o..o..o.#.o.',
    '............#...',
    '..###########o..',
    '..#.o..o..o..o..',
    '..#.........t...',
    '..#############K',
    '.o...o..o..o..t.',
    't...t....t...t..',
  ] },
  { name: 'Twin Ford', world: 0, waves: 10, gold: 240, pool: [...W1, ['shell', 2]], map: [
    't...t....t....t.',
    '.o....o....o....',
    '...#########.o..',
    '.o.#.~~~~~.#....',
    'S###.~~o~~.####K',
    '.o.#.~~~~~.#..o.',
    '...#########....',
    '.o....o....o....',
    '..t.......t.....',
    't....t....t...t.',
  ] },
  { name: 'Hilltop', world: 0, waves: 10, gold: 260, pool: [...W1, ['shell', 1]], map: [
    't..t....t...t..t',
    '.##############.',
    '.#.o..o..o..o.#.',
    '.#..########.o#.',
    '.#.oK.o..o.#..#.',
    '.#........o#.o#.',
    '.###########..#.',
    '..o..o..o..o..#.',
    'S##############.',
    't...t..t...t...t',
  ] },
  { name: 'Crossroads', world: 0, waves: 12, gold: 280, pool: [...W1, ['shell', 1], ['splitter', 2]], map: [
    't..K....t...t..t',
    '.o.#.o..o..o....',
    'S##+#########...',
    '...#.o..o..o#.o.',
    '.o.#........#...',
    '...#.o..o..o#.o.',
    '.o.#........#...',
    '...##########...',
    '..o..o..o..o..t.',
    't.....t....t....',
  ] },
  { name: "Ogre's Gate", world: 0, waves: 12, gold: 320, pool: [...W1, ['shell', 1], ['splitter', 1]], boss: 'ogre', map: [
    't....t...t...t..',
    '.o..o..o...####K',
    'S######..o.#.o..',
    '.o....#.o..#....',
    '...o..######.o..',
    '.o....#..o...o..',
    '......#.o....t..',
    'S######.o.......',
    '.o..o..o.......t',
    't...t....t...t..',
  ] },
  // ---------------- World 2: Marsh ----------------
  { name: 'Reedwater', world: 1, waves: 11, gold: 300, pool: W2, map: [
    '~~~.t.....t..~~~',
    '~~..o..o..o..~~~',
    '~...######.o.~~~',
    '~o..#.o..#.o...~',
    '.o..#.~~.#..o##K',
    'S####.~~~#..o#.~',
    '..o...~~.#.o.#.~',
    '.o...o...#####.~',
    '~.......o...o.~~',
    '~~~.t....t...~~~',
  ] },
  { name: 'Lily Bridges', world: 1, waves: 11, gold: 320, pool: [...W2, ['wisp', 2]], map: [
    '~~~S~~~..t...~~~',
    '~o.#.o......o.~~',
    '~..#........###K',
    '~o.#.~~~.o..#.o~',
    '~..##########..~',
    '~.o.~~~.#.o.o..~',
    '~o..~~~.#..~~..~',
    '~...o...#.o.~~.~',
    'S########.o....~',
    '~~~.t...~~~.t.~~',
  ] },
  { name: 'Sunken Road', world: 1, waves: 12, gold: 300, pool: [...W2, ['wisp', 1], ['mender', 2]], map: [
    '.S..t..t..t..t..',
    '.#..####..####..',
    '.#o.#.o#.o#o.#..',
    '.#..#..#..#..#o.',
    '.#.o#o.#o.#.o#..',
    't#..#..#..#..#o.',
    '.#o.#.o#.o#o.#..',
    '.#..#..#..#..#..',
    '.####..####..#..',
    '.t...t...t...K.t',
  ] },
  { name: 'Heron Lake', world: 1, waves: 12, gold: 340, pool: [...W2, ['wisp', 1], ['mender', 1], ['brute', 4]], map: [
    't...t....t....t.',
    '....###########K',
    '.o..#.o..o..o...',
    'S###+#######o.o.',
    '.o..#.~~~~.#.o..',
    '....#.~~o~.#....',
    '..o.#.~~~~.#.o..',
    '....########....',
    '..o...o...o..o..',
    't....t....t...t.',
  ] },
  { name: 'Willow Maze', world: 1, waves: 13, gold: 360, pool: [...W2, ['wisp', 1], ['mender', 1], ['brute', 3]], map: [
    't..t...S...t..t.',
    '.o...o.#.o...o..',
    '...#########....',
    '.o.#.o.o.o.#.o..',
    '...#.~~~~~.#....',
    '.o.#.~~o~~.#.o..',
    '...#.o...o.#....',
    '.o.#########.o..',
    '.......#........',
    't..t...K...t..t.',
  ] },
  { name: "Queen's Mire", world: 1, waves: 14, gold: 400, pool: [...W2, ['wisp', 1], ['mender', 1], ['brute', 3]], boss: 'queen', map: [
    't....t....t....t',
    'S#############..',
    '.o..o..o..o..#o.',
    '..........####..',
    '.o.o..o.o.#.o...',
    '...#####K##..o..',
    '.o.#..o.o..o....',
    '...#.o....o..o..',
    '...############S',
    't...t....t...t..',
  ] },
  // ---------------- World 3: Frost ----------------
  { name: 'Frostgate', world: 2, waves: 13, gold: 400, pool: [...W3, ['brute', 3]], map: [
    'r..t...r...t...r',
    '...######.o.....',
    '.o.#.o..#.o..o..',
    '...#....#.r..o..',
    'S###.o..#.o.###K',
    '.o...o..#...#.o.',
    '..r.....#.o.#...',
    '......o.#...#.o.',
    '......o.#####...',
    'r...t....r...t.r',
  ] },
  { name: 'Ice Shelf', world: 2, waves: 13, gold: 420, pool: [...W3, ['brute', 3]], map: [
    'r...S....r...r..',
    '..o.#.o..o......',
    '....#..r....o...',
    '..o.#######.o...',
    '......o...#.o.r.',
    '.o..o.....#####K',
    '....o..o..#.o...',
    'S##########..o..',
    '.o..o..o..o..r..',
    'r....r....r....r',
  ] },
  { name: 'Glacier Loop', world: 2, waves: 14, gold: 440, pool: [...W3, ['brute', 2]], map: [
    'r...t...S...o...',
    '......o.#..o.##K',
    '......o.#.o..#..',
    '.o......#....#o.',
    '..######+#####..',
    '.o#..o..#.o..o..',
    '..#.o...#..o....',
    '..#######.o..r..',
    '.o...o....o.....',
    'r....r....r...r.',
  ] },
  { name: 'Avalanche Pass', world: 2, waves: 14, gold: 460, pool: [...W3, ['brute', 2]], map: [
    'r..t....t...r...',
    'S####...#####...',
    '....#.o.#.o.#.o.',
    '.o..#####.o.#...',
    '......o.....##..',
    '....o.....o..##K',
    '......o.....##..',
    '.o..#####.o.#...',
    '....#.o.#.o.#.o.',
    'S####...#####...',
  ] },
  { name: 'Moonlit Ridge', world: 2, waves: 15, gold: 480, pool: [...W3, ['brute', 2]], map: [
    'r...t....r...t..',
    '..############..',
    '..#.o..o..o..#o.',
    '.o#..r....r..#..',
    '..#.o..o..o..#..',
    'S##############K',
    '.o#.o..o..o..#o.',
    '..#..r....r..#..',
    '..############..',
    'r....t....r....t',
  ] },
  { name: 'Colossus Keep', world: 2, waves: 16, gold: 520, pool: [...W3, ['brute', 2]], boss: 'colossus', map: [
    'r..t....r...t..r',
    'S############...',
    '.o..o..o..o.#.o.',
    '.o....o..o..#.o.',
    '...#########+##K',
    '.o.#.o#.o..o#.o.',
    '...#..#.o..o#...',
    '.o.#..#######.o.',
    '...#..o...o...o.',
    'r..S....r....r..',
  ] },
];

// Difficulty multipliers (wave budget) per level, tuned by tools/balance.mjs.
// Kept separate so re-tuning never touches the maps.
export const LEVEL_DIFF = [1.17, 1.65, 0.85, 1.65, 1.3, 0.96, 0.82, 0.74, 0.93, 0.88, 0.62, 0.48, 0.84, 0.59, 0.56, 0.45, 0.47, 0.64];

export const PERKS = [
  { id: 'chest', name: 'War Chest', cost: 2, desc: 'Start every level with 12% more gold.' },
  { id: 'walls', name: 'Stout Walls', cost: 2, desc: '+5 lives in every level.' },
  { id: 'salvage', name: 'Salvage', cost: 2, desc: 'Selling refunds 85% instead of 70%.' },
  { id: 'haste', name: 'Haste Bonus', cost: 2, desc: 'Double gold for calling waves early.' },
  { id: 'fletch', name: 'Fletching', cost: 3, desc: 'Archer damage +15%.' },
  { id: 'powder', name: 'Black Powder', cost: 3, desc: 'Cannon blast radius +20%.' },
  { id: 'cold', name: 'Deep Cold', cost: 3, desc: 'Frost slows 8% more.' },
  { id: 'oil', name: 'Bright Oil', cost: 3, desc: 'Lantern damage +12%.' },
  { id: 'coils', name: 'Copper Coils', cost: 3, desc: 'Storm lightning leaps to 1 more enemy.' },
  { id: 'bounty', name: 'Bounty', cost: 4, desc: '+10% gold from every defeated enemy.' },
  { id: 'treasury', name: 'Treasury', cost: 4, desc: 'Earn 4% interest on your gold at each wave (max 40).' },
  { id: 'watch', name: 'Watchtowers', cost: 5, desc: 'All towers +8% range.' },
];

export const HARD_HP = 1.45;      // enemy health in Hard mode
export const HARD_LIVES = 10;     // lives in Hard mode
export const START_LIVES = 20;
export const WAVE_GAP = 12;       // seconds between waves when not called early
export const SELL_RATE = 0.7;
