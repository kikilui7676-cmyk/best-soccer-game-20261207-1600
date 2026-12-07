// Ember Cup Soccer — data catalog: clubs, formations, player names, commentary.
// Every name here is invented for this game; no real club or player is used.

export const PITCH = { w: 1000, h: 600, goalHalf: 62, goalDepth: 26, centerR: 80 };
export const CANVAS = { w: 1280, h: 720 };

// 12 fictional clubs. atk/def/spd are 60..95. col = shirt, trim = shorts/socks accent.
export const TEAMS = [
  { id: 'ember',   name: 'Ember City',      short: 'EMB', col: '#e8442e', trim: '#ffd23f', atk: 88, def: 82, spd: 84, style: 'High press, fast wings' },
  { id: 'azure',   name: 'Azure Rovers',    short: 'AZR', col: '#2e7fe8', trim: '#ffffff', atk: 84, def: 86, spd: 80, style: 'Patient build-up' },
  { id: 'vipers',  name: 'Golden Vipers',   short: 'VIP', col: '#f2b705', trim: '#1d3557', atk: 90, def: 76, spd: 86, style: 'All-out attack' },
  { id: 'falcons', name: 'Jade Falcons',    short: 'JAD', col: '#1fae6b', trim: '#f4f4f4', atk: 82, def: 84, spd: 88, style: 'Counter-attack kings' },
  { id: 'tide',    name: 'Crimson Tide',    short: 'CRI', col: '#8e1f2f', trim: '#ffd23f', atk: 85, def: 83, spd: 79, style: 'Set-piece specialists' },
  { id: 'wolves',  name: 'Silver Wolves',   short: 'WOL', col: '#c8ccd4', trim: '#232a35', atk: 80, def: 88, spd: 82, style: 'Iron defence' },
  { id: 'neon',    name: 'Neon Strikers',   short: 'NEO', col: '#ff7a1a', trim: '#14213d', atk: 87, def: 78, spd: 90, style: 'Sprint and shoot' },
  { id: 'oaks',    name: 'Royal Oaks',      short: 'OAK', col: '#7b2fbe', trim: '#ffd23f', atk: 83, def: 85, spd: 78, style: 'Possession football' },
  { id: 'storm',   name: 'Storm Breakers',  short: 'STO', col: '#0fb5ae', trim: '#ffffff', atk: 81, def: 84, spd: 85, style: 'Wing overloads' },
  { id: 'hammers', name: 'Iron Hammers',    short: 'HAM', col: '#3a3f4a', trim: '#ffcf3f', atk: 79, def: 90, spd: 74, style: 'Park the bus, then strike' },
  { id: 'sailors', name: 'Sunset Sailors',  short: 'SUN', col: '#ff5d8f', trim: '#ffffff', atk: 86, def: 80, spd: 87, style: 'Flair on the flanks' },
  { id: 'owls',    name: 'Midnight Owls',   short: 'OWL', col: '#232a4d', trim: '#8ecae6', atk: 82, def: 86, spd: 81, style: 'Night-shift pressing' },
];

// Formations for 7-a-side (GK + 6 outfield). Each entry: [role, x, y] in 0..1
// pitch coords, x = toward opponent goal, y = across. Mirrored for the away side.
export const FORMATIONS = {
  '2-3-1': [
    ['GK', 0.05, 0.50], ['DF', 0.24, 0.28], ['DF', 0.24, 0.72],
    ['MF', 0.46, 0.20], ['MF', 0.46, 0.50], ['MF', 0.46, 0.80],
    ['FW', 0.68, 0.50],
  ],
  '3-2-1': [
    ['GK', 0.05, 0.50], ['DF', 0.24, 0.20], ['DF', 0.22, 0.50], ['DF', 0.24, 0.80],
    ['MF', 0.48, 0.32], ['MF', 0.48, 0.68],
    ['FW', 0.68, 0.50],
  ],
  '2-2-2': [
    ['GK', 0.05, 0.50], ['DF', 0.24, 0.30], ['DF', 0.24, 0.70],
    ['MF', 0.48, 0.32], ['MF', 0.48, 0.68],
    ['FW', 0.70, 0.28], ['FW', 0.70, 0.72],
  ],
  '3-1-2': [
    ['GK', 0.05, 0.50], ['DF', 0.24, 0.20], ['DF', 0.22, 0.50], ['DF', 0.24, 0.80],
    ['MF', 0.46, 0.50],
    ['FW', 0.68, 0.30], ['FW', 0.68, 0.70],
  ],
  '1-3-2': [
    ['GK', 0.05, 0.50], ['DF', 0.24, 0.50],
    ['MF', 0.44, 0.20], ['MF', 0.46, 0.50], ['MF', 0.44, 0.80],
    ['FW', 0.68, 0.30], ['FW', 0.68, 0.70],
  ],
};
export const FORMATION_NAMES = Object.keys(FORMATIONS);

// Invented player surnames, mixed so every club squad reads differently.
export const SURNAMES = [
  'Kova', 'Marsh', 'Delgado', 'Okafor', 'Lindqvist', 'Tanaka', 'Reyes', 'Novak',
  'Barros', 'Keller', 'Iversen', 'Costa', 'Haddad', 'Petrov', 'Larsen', 'Mbeki',
  'Sorensen', 'Vidal', 'Kaur', 'Osei', 'Brandt', 'Silva', 'Moreau', 'Holt',
  'Nakamura', 'Ferraro', 'Berg', 'Dube', 'Kauranen', 'Voss', 'Adeyemi', 'Lund',
  'Marino', 'Quist', 'Rahn', 'Solberg', 'Toure', 'Varga', 'Wells', 'Yilmaz',
  'Zielinski', 'Ashford', 'Boone', 'Crane', 'Dawson', 'Ellery', 'Frost', 'Grange',
];
export const FIRST_NAMES = [
  'Alex', 'Bruno', 'Cato', 'Dario', 'Emil', 'Felix', 'Gus', 'Hugo', 'Ivan', 'Jonas',
  'Kai', 'Leo', 'Milo', 'Nico', 'Oscar', 'Pavel', 'Quinn', 'Ravi', 'Sven', 'Tomas',
  'Umar', 'Viktor', 'Wren', 'Yusuf', 'Zane', 'Arlo', 'Beck', 'Cole', 'Dante', 'Ezra',
];

// Commentary lines. {p} = player, {t} = team, {m} = minute.
export const COMMENTARY = {
  kickoff: ["{t} get us under way here at Ember Park.", "And we're off — {t} kick off.", "The referee blows, {t} start with the ball."],
  goal: ["GOAL! {p} finds the net for {t}!", "{p} SCORES! The crowd erupts!", "What a finish from {p}! {t} celebrate!"],
  save: ["Huge save! The keeper denies {p}.", "{p} is stopped — brilliant goalkeeping!", "The keeper gets a strong hand to it!"],
  wide: ["{p} drags it wide — inches away!", "Off target from {p}, the crowd groans.", "{p} blazes over the bar!"],
  post: ["OFF THE POST! {p} is so unlucky!", "It rattles the woodwork! {p} can't believe it."],
  tackle: ["{p} wins it back with a crunching tackle.", "Clean challenge from {p}."],
  foul: ["That's a foul — {p} goes in too hard.", "Free kick given against {p}."],
  corner: ["Corner for {t}. The big men come up.", "{t} win a corner — danger here."],
  throwin: ["Throw-in for {t}.", "{t} restart from the touchline."],
  goalkick: ["Goal kick for {t}.", "{t} take it short from the back."],
  half: ["Half-time here, and it's been a cracker.", "The whistle goes for half-time."],
  full: ["Full time! What a match at Ember Park.", "And that's it — the referee calls time."],
  press: ["{t} press high — no time on the ball.", "{p} closes down relentlessly."],
  counter: ["{t} break at pace — this could be it!", "Lightning counter from {t}!"],
  stamina: ["{p} looks leggy now — the sprinting has taken its toll.", "{p} is blowing hard, hands on hips."],
};

export const CHANTS = [
  'EM-BER! EM-BER!', 'OLE OLE OLE!', 'DE-FENCE! DE-FENCE!', 'LET’S GO, LET’S GO!',
  'SHOOT! SHOOT! SHOOT!', 'COME ON YOU REDS!', 'AL-LEZ! AL-LEZ! AL-LEZ!',
];

export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiReact: 0.55, aiSpeed: 0.86, aiError: 0.30, gk: 0.55 },
  pro:     { label: 'Pro',     aiReact: 0.80, aiSpeed: 0.96, aiError: 0.16, gk: 0.75 },
  legend:  { label: 'Legend',  aiReact: 1.00, aiSpeed: 1.05, aiError: 0.07, gk: 0.92 },
};

export const MATCH_LENGTHS = [
  { id: 'short', label: '2 min · Blitz', seconds: 120 },
  { id: 'std',   label: '4 min · Classic', seconds: 240 },
  { id: 'long',  label: '6 min · Epic', seconds: 360 },
];

export const MODES = [
  { id: 'quick',    label: 'Quick Match',   desc: 'One match. Pick your club, pick a rival, settle it.' },
  { id: 'cup',      label: 'Ember Cup',     desc: '8-club knockout. Win three ties, lift the cup.' },
  { id: 'league',   label: 'Ember League',  desc: '6 clubs, 5 rounds. Most points takes the title.' },
  { id: 'pens',     label: 'Penalty Shootout', desc: 'Five kicks each. Nerves of steel required.' },
  { id: 'training', label: 'Training Ground', desc: 'No clock, no pressure. Practise passing and shooting.' },
];

// Deterministic RNG (mulberry32) for seeded screenshot scenes.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function fmtClock(elapsedSeconds, totalSeconds = 5400) {
  // Map real seconds onto a 90-minute match clock.
  const frac = clamp(elapsedSeconds / totalSeconds, 0, 1);
  const m = Math.floor(frac * 90);
  const s = Math.floor((frac * 90 * 60) % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
