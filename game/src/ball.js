// The ball: rolling physics, wall bounces, goal detection and kick actions
// (dribble touches, passes that lead a teammate, and shots that can rise).

import { BALL_RADIUS, PITCH } from './config.js';

export function createBall() {
  return {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    vx: 0,
    vy: 0,
    z: 0,        // height off the grass for driven shots
    vz: 0,
    radius: BALL_RADIUS,
    owner: null, // player currently dribbling it
    freeTimer: 0,
  };
}

export function resetBall(ball) {
  ball.x = PITCH.width / 2;
  ball.y = PITCH.height / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.freeTimer = 0;
}

export function kickBall(ball, from, tx, ty, power, lift = 0) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / dist) * power;
  ball.vy = (dy / dist) * power;
  ball.vz = lift;
  ball.owner = null;
  ball.freeTimer = 0.22;
  ball.x = from.x + (dx / dist) * (from.radius + BALL_RADIUS + 2);
  ball.y = from.y + (dy / dist) * (from.radius + BALL_RADIUS + 2);
}

// Pass to a teammate, led a little so he can run onto it.
export function passBall(ball, from, mate, audio) {
  kickBall(ball, from, mate.x + mate.vx * 0.28, mate.y + mate.vy * 0.28, 430);
  from.cooldown = 0.25;
  audio.kick(0.4);
}

// Shoot at a point of the goal mouth; stronger from closer range.
export function shootBall(ball, from, goalX, goalY, audio) {
  const dist = Math.hypot(goalX - from.x, goalY - from.y);
  const power = Math.min(860, 430 + dist * 0.75);
  kickBall(ball, from, goalX, goalY, power, Math.min(260, dist * 0.42));
  from.cooldown = 0.4;
  audio.kick(1);
}

// Returns 'home' or 'away' when the ball crosses a line inside the goal
// mouth (that side's goal was scored INTO, so the other side scores),
// 'out' when it leaves the pitch elsewhere, else null.
export function stepBall(ball, dt) {
  ball.freeTimer = Math.max(0, ball.freeTimer - dt);
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.face * (o.radius + BALL_RADIUS - 1);
    ball.y = o.y + 4;
    ball.vx = o.vx;
    ball.vy = o.vy;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.pow(0.42, dt);
  ball.vx *= friction;
  ball.vy *= friction;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  const midY = PITCH.height / 2;
  const inMouth = Math.abs(ball.y - midY) < PITCH.goalWidth / 2;
  const left = PITCH.margin - PITCH.goalDepth;
  const right = PITCH.width - PITCH.margin + PITCH.goalDepth;
  if (ball.x < left && inMouth) return 'away';
  if (ball.x > right && inMouth) return 'home';
  if (ball.x < PITCH.margin - 14 || ball.x > PITCH.width - PITCH.margin + 14) return 'out';
  if (ball.y < PITCH.margin - 8) { ball.y = PITCH.margin - 8; ball.vy = Math.abs(ball.vy); }
  if (ball.y > PITCH.height - PITCH.margin + 8) { ball.y = PITCH.height - PITCH.margin + 8; ball.vy = -Math.abs(ball.vy); }
  return null;
}
