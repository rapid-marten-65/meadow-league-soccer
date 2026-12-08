// Meadow League Soccer — every tuning number, team sheet and colour in one place.
// The world is measured in "metres": the pitch is 100 x 62, drawn to fit the canvas
// by the renderer, so no rule below depends on the screen size.

/** Fixed simulation step, in seconds: 60 updates a second at any display rate. */
export const STEP = 1 / 60;

/** The playable pitch: goal lines at x = 0 and x = PITCH.length, touchlines at y = 0 and y = PITCH.width. */
export const PITCH = {
  length: 100,
  width: 62,
  goalMouth: 12, // the gap in each goal line the ball can score through
  goalDepth: 3.2, // how far the net reaches behind the line
  penaltyBoxDepth: 14,
  penaltyBoxWidth: 34,
  sixYardDepth: 5,
  sixYardWidth: 20,
  centreCircle: 9.15,
  penaltySpot: 10,
  cornerArc: 1.2,
};

/** Match lengths the title screen offers, in seconds of playing time. */
export const MATCH_LENGTHS = [60, 120, 240];
export const DEFAULT_MATCH_LENGTH = 120;

/** Ball physics: a light match ball that grips the grass and can be lifted. */
export const BALL = {
  radius: 0.55,
  friction: 0.55, // fraction of ground speed kept per second at low speed is handled in ball.js
  rollDrag: 0.72, // per-second velocity retention while rolling
  bounceKeep: 0.55, // vertical speed kept when the ball bounces
  gravity: 22, // metres per second squared, pulls a lifted ball back down
  crossbar: 2.6, // a shot higher than this at the line goes over the bar
  maxSpeed: 46,
};

/** Outfield player physics and stamina. */
export const PLAYER = {
  radius: 1.05,
  walkSpeed: 7.2,
  sprintSpeed: 11.4,
  accel: 42,
  turnRate: 14, // how fast the facing direction follows the wanted direction
  staminaDrain: 0.30, // per second while sprinting
  staminaRegen: 0.14, // per second while not sprinting
  staminaFloor: 0.25, // speed never drops below this share of fresh pace
  tackleRange: 2.1,
  tackleCooldown: 0.55,
  controlRange: 1.75, // distance at which a player can trap a slow ball
};

/** Goalkeeper tuning: the same body as an outfielder, with a keeper's reach and nerve. */
export const KEEPER = {
  lineOffset: 1.6, // how far in front of the goal line he stands
  reach: 2.5, // a dive covers this much ground to either side
  diveTime: 0.34,
  reaction: 0.16, // seconds before he reads a shot and moves
  rushRange: 13, // a loose ball this close with no owner tempts him out
};

/** The two clubs: invented names, kits and 7-a-side shapes (x, y in metres from their own goal line). */
export const TEAMS = [
  {
    id: 'comets',
    name: 'Crimson Comets',
    short: 'COM',
    shirt: '#d92b3a',
    shirtAlt: '#a31621',
    shorts: '#ffffff',
    skin: '#f2c79b',
    hair: '#2b2118',
    attacks: 1, // plays left to right
    formation: [
      { role: 'GK', x: 2.5, y: 31 },
      { role: 'DF', x: 16, y: 12 },
      { role: 'DF', x: 13, y: 31 },
      { role: 'DF', x: 16, y: 50 },
      { role: 'MF', x: 30, y: 20 },
      { role: 'MF', x: 30, y: 42 },
      { role: 'FW', x: 42, y: 31 },
    ],
  },
  {
    id: 'rovers',
    name: 'Azure Rovers',
    short: 'ROV',
    shirt: '#2456d6',
    shirtAlt: '#173a8f',
    shorts: '#10233f',
    skin: '#c68863',
    hair: '#101010',
    attacks: -1, // plays right to left
    formation: [
      { role: 'GK', x: 2.5, y: 31 },
      { role: 'DF', x: 16, y: 12 },
      { role: 'DF', x: 13, y: 31 },
      { role: 'DF', x: 16, y: 50 },
      { role: 'MF', x: 30, y: 20 },
      { role: 'MF', x: 30, y: 42 },
      { role: 'FW', x: 42, y: 31 },
    ],
  },
];

/** Colours of the ground, the paint and the stadium around the pitch. */
export const PALETTE = {
  grassA: '#3f9e4d',
  grassB: '#359145',
  grassApron: '#2c7a3a',
  line: '#f4f7f0',
  stand: '#232936',
  standStep: '#2b3245',
  pageBg: '#14181f',
  panelBg: '#1d232e',
  text: '#f2f5f7',
  muted: '#9aa7b4',
  gold: '#f5c542',
};

/** How the canvas is introduced to screen readers and the tab. */
export const GAME_TITLE = 'Meadow League Soccer';
