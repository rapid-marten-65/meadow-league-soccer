// Meadow League Soccer - shared match configuration.
// Everything about the ground, the two clubs and the length of a match lives here.

export const PITCH = {
  width: 1050,
  height: 620,
  margin: 46,          // grass apron around the touchlines
  goalWidth: 150,      // mouth of each goal, centred on the goal line
  goalDepth: 26,
  boxDepth: 118,       // penalty box depth
  boxWidth: 330,
  spotRadius: 62,      // centre circle radius
};

export const MATCH = {
  halfSeconds: 100,          // real seconds per half
  displayMinutesPerHalf: 45, // the scoreboard clock races to 45:00 each half
  kickoffPause: 1.4,         // seconds the banner holds after a goal
  winNote: 'bragging rights until Sunday',
};

export const TEAMS = {
  home: {
    name: 'Meadow Rovers',
    short: 'MEADOW',
    kit: '#1d9e75',
    trim: '#f4efdd',
    skinTones: ['#f2c79b', '#c68850', '#8a5a33', '#f7d7ae'],
  },
  away: {
    name: 'Ember Athletic',
    short: 'EMBER',
    kit: '#e4572e',
    trim: '#2b2b2b',
    skinTones: ['#c68850', '#f2c79b', '#6f4423', '#f7d7ae'],
  },
};

// Formation spots as fractions of pitch length (x) and width (y), goalkeeper first.
// Home defends the left goal and attacks right; away mirrors these spots.
export const FORMATION = [
  { x: 0.045, y: 0.50, role: 'gk' },
  { x: 0.20, y: 0.24, role: 'def' },
  { x: 0.20, y: 0.76, role: 'def' },
  { x: 0.42, y: 0.50, role: 'mid' },
  { x: 0.52, y: 0.18, role: 'mid' },
  { x: 0.52, y: 0.82, role: 'mid' },
  { x: 0.70, y: 0.50, role: 'fwd' },
];

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;
