// Players: building both squads from the formation, moving them, and the
// simple brains that make teammates hold shape and opponents press the ball.

import { FORMATION, PITCH, PLAYER_RADIUS, TEAMS } from './config.js';

const innerW = PITCH.width - PITCH.margin * 2;
const innerH = PITCH.height - PITCH.margin * 2;

export function buildSquad(side) {
  const def = TEAMS[side];
  const mirror = side === 'away';
  return FORMATION.map((spot, i) => {
    const fx = mirror ? 1 - spot.x : spot.x;
    const home = {
      x: PITCH.margin + fx * innerW,
      y: PITCH.margin + spot.y * innerH,
    };
    return {
      side,
      role: spot.role,
      number: i + 1,
      home,
      x: home.x,
      y: home.y,
      vx: 0,
      vy: 0,
      face: mirror ? -1 : 1,
      stamina: 1,
      speed: spot.role === 'gk' ? 205 : spot.role === 'fwd' ? 252 : 232,
      skin: def.skinTones[i % def.skinTones.length],
      kit: def.kit,
      trim: def.trim,
      radius: PLAYER_RADIUS,
      cooldown: 0,
    };
  });
}

export function resetSquad(squad) {
  for (const p of squad) {
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(1, p.stamina + 0.35);
    p.cooldown = 0;
  }
}

function clampToPitch(p) {
  p.x = Math.max(PITCH.margin - 10, Math.min(PITCH.width - PITCH.margin + 10, p.x));
  p.y = Math.max(PITCH.margin - 6, Math.min(PITCH.height - PITCH.margin + 6, p.y));
}

function steer(p, tx, ty, dt, effort = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const speed = p.speed * effort * (0.55 + 0.45 * p.stamina);
  p.vx = (dx / dist) * speed;
  p.vy = (dy / dist) * speed;
  p.face = dx >= 0 ? 1 : -1;
}

export function integrate(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.cooldown = Math.max(0, p.cooldown - dt);
  clampToPitch(p);
}

// Teammates of the human: hold a formation that leans toward the ball,
// and the closest support player offers a passing lane ahead of play.
export function moveTeammateAI(p, ball, dt, isClosest) {
  if (p.role === 'gk') {
    const gy = Math.max(PITCH.height / 2 - 95, Math.min(PITCH.height / 2 + 95, ball.y));
    steer(p, p.home.x, gy, dt, 0.9);
    return;
  }
  const lean = (ball.x - PITCH.width / 2) * 0.16 * (p.side === 'home' ? 1 : -1);
  let tx = p.home.x + lean;
  let ty = p.home.y + (ball.y - PITCH.height / 2) * 0.10;
  if (isClosest) { tx = ball.x; ty = ball.y; }
  steer(p, tx, ty, dt, isClosest ? 1 : 0.72);
}

// Opponents: nearest two press the ball, the rest hold a mirrored shape,
// and whoever wins it dribbles toward the home goal before shooting.
export function moveOpponentAI(p, ball, dt, pressRank, carrier) {
  if (p.role === 'gk') {
    const gy = Math.max(PITCH.height / 2 - 95, Math.min(PITCH.height / 2 + 95, ball.y));
    steer(p, p.home.x, gy, dt, 0.95);
    return;
  }
  if (carrier === p) {
    steer(p, PITCH.margin - 6, ball.y * 0.92 + PITCH.height * 0.04, dt, 0.98);
    return;
  }
  if (pressRank <= 1) {
    steer(p, ball.x, ball.y, dt, pressRank === 0 ? 1 : 0.9);
    return;
  }
  const lean = (ball.x - PITCH.width / 2) * 0.14;
  steer(p, p.home.x + lean, p.home.y + (ball.y - PITCH.height / 2) * 0.08, dt, 0.7);
}

// The human's controlled player: quick feet, sprint drains stamina,
// standing still lets it recover.
export function moveHuman(p, move, sprint, dt) {
  const running = move.active && sprint && p.stamina > 0.05;
  if (running) p.stamina = Math.max(0, p.stamina - dt * 0.34);
  else if (!move.active) p.stamina = Math.min(1, p.stamina + dt * 0.16);
  const speed = p.speed * (running ? 1.32 : 1) * (0.6 + 0.4 * p.stamina);
  p.vx = move.x * speed * (move.active ? 1 : 0);
  p.vy = move.y * speed * (move.active ? 1 : 0);
  if (move.active) p.face = move.x >= 0 ? 1 : -1;
}

// Nearest outfield player of a squad to a point - used for control switching,
// pressing ranks and tackle checks.
export function nearestOutfield(squad, x, y, exclude = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of squad) {
    if (p.role === 'gk' || p === exclude) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return { player: best, dist: bestDist };
}
