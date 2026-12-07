// Pitch, teams, match and tuning constants for Harbor City Kickoff,
// an original 5-a-side street-soccer game. All sizes are canvas pixels
// on a 1280x800 stage; the world simulates in the same coordinates.
export const CANVAS = { width: 1280, height: 800 };

export const PITCH = { x: 70, y: 96, width: 1140, height: 674 };
export const GOAL = { halfHeight: 82, depth: 30, postRadius: 6 };
export const GOAL_CY = PITCH.y + PITCH.height / 2;

export const MATCH = { halfSeconds: 60, halves: 2 };
export const STEP = 1 / 60;

// One real second of play is 0.75 of a match minute, so a 60-second
// half reads as a 45-minute half on the clock.
export const MATCH_MINUTES_PER_REAL_SECOND = 0.75;

export const TEAMS = [
  {
    key: 'home',
    name: 'Harbor Gulls',
    short: 'GUL',
    shirt: '#0e8f8a',
    shirtDark: '#0a6b68',
    shorts: '#f4f6f5',
    socks: '#0e8f8a',
    attack: 1,
  },
  {
    key: 'away',
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#e86a1c',
    shirtDark: '#b34d10',
    shorts: '#22252b',
    socks: '#e86a1c',
    attack: -1,
  },
];

// Five a side: a keeper, two defenders, a midfielder and a forward.
// fx/fy are fractions across the pitch for the home side (attacking
// right); the away side mirrors them. Names are original.
export const SQUADS = [
  [
    { role: 'GK', num: 1, name: 'Rook' },
    { role: 'DF', num: 2, name: 'Mara' },
    { role: 'DF', num: 3, name: 'Juno' },
    { role: 'MF', num: 4, name: 'Pip' },
    { role: 'FW', num: 5, name: 'Sable' },
  ],
  [
    { role: 'GK', num: 1, name: 'Ash' },
    { role: 'DF', num: 2, name: 'Bram' },
    { role: 'DF', num: 3, name: 'Wren' },
    { role: 'MF', num: 4, name: 'Kip' },
    { role: 'FW', num: 5, name: 'Fenn' },
  ],
];

export const FORMATION = [
  { fx: 0.05, fy: 0.5 },
  { fx: 0.28, fy: 0.28 },
  { fx: 0.28, fy: 0.72 },
  { fx: 0.48, fy: 0.5 },
  { fx: 0.66, fy: 0.5 },
];

export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 9;
export const BASE_SPEED = 168;
export const SPRINT_MULT = 1.38;
export const DRIBBLE_SPEED = 0.9;
