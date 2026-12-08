// The brains: every player who is not holding the human's controller is
// steered from here — the Rovers outright, the Comets' other six, and both
// goalkeepers. A brain only sets a player's intent and asks the match for
// passes, shots and tackles; the match owns the ball and the rules.
import { BALL, KEEPER, PITCH, PLAYER } from './config.js';

/** The goal a team attacks: Rovers shoot at x = 0, Comets at x = PITCH.length. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.length : 0;
}

/** The goal a team defends. */
export function defendGoalX(team) {
  return team === 0 ? 0 : PITCH.length;
}

/** Unit vector from (x, y) toward (tx, ty), or zero when already there. */
export function toward(x, y, tx, ty) {
  const dx = tx - x;
  const dy = ty - y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) return { x: 0, y: 0 };
  return { x: dx / length, y: dy / length };
}

/** The nearest player of `team` (optionally not `except`) to a point. */
export function nearestOfTeam(world, team, x, y, except) {
  let best = null;
  let bestDist = Infinity;
  for (const player of world.players) {
    if (player.team !== team || player === except) continue;
    const dist = player.distanceTo(x, y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** The nearest opponent to a point. */
export function nearestOpponent(world, player, x, y) {
  return nearestOfTeam(world, 1 - player.team, x, y, null);
}

/** How much room a player has: the distance to his nearest opponent. */
export function spaceAround(world, player) {
  const foe = nearestOpponent(world, player, player.x, player.y);
  return foe === null ? 99 : foe.distanceTo(player.x, player.y);
}

/**
 * Pick the pass a player should make: a teammate who is open, within range,
 * and — when an aim direction is given — roughly where the passer is aiming.
 * Returns the teammate, or null when nobody is worth passing to.
 */
export function choosePassTarget(world, player, aim) {
  const ball = world.ball;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dist = mate.distanceTo(ball.x, ball.y);
    if (dist < 4 || dist > 34) continue;
    const dir = toward(ball.x, ball.y, mate.x, mate.y);
    let score = 0;
    if (aim !== null) {
      const alignment = dir.x * aim.x + dir.y * aim.y;
      if (alignment < 0.25) continue;
      score += alignment * 3;
    }
    const progress = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
    score += progress * 0.06;
    score += Math.min(spaceAround(world, mate), 14) * 0.16;
    score -= Math.abs(dist - 14) * 0.05;
    if (mate.role === 'GK') score -= 2.5;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Steer one player for this step. The match calls this for every CPU player. */
export function steerPlayer(world, player, dt) {
  player.thinkTimer -= dt;
  const ball = world.ball;
  if (player.role === 'GK') {
    steerKeeper(world, player);
    return;
  }
  if (ball.owner === player) {
    steerCarrier(world, player);
    return;
  }
  if (ball.owner !== null && ball.owner.team === player.team) {
    steerSupporter(world, player);
    return;
  }
  if (ball.owner !== null) {
    steerDefender(world, player);
    return;
  }
  steerLooseBall(world, player);
}

/** The man on the ball: dribble at the goal, shoot in range, pass under pressure. */
function steerCarrier(world, player) {
  const ball = world.ball;
  const goalX = attackGoalX(player.team);
  const distGoal = player.distanceTo(goalX, PITCH.width / 2);
  const pressure = spaceAround(world, player);
  const think = player.thinkTimer <= 0;
  if (think) {
    player.thinkTimer = 0.14;
    if (distGoal < 31 && ball.z === 0) {
      const power = Math.min(1, Math.max(0.4, 1.18 - distGoal / 36));
      world.requestShoot(player, power, null);
      return;
    }
    if (pressure < 4.2 && world.rng() < 0.75) {
      const target = choosePassTarget(world, player, null);
      if (target !== null) {
        world.requestPass(player, target);
        return;
      }
    }
    // Build up: a forward team-mate in space is worth the ball.
    const target = choosePassTarget(world, player, null);
    if (target !== null) {
      const progress = (target.x - player.x) * (player.team === 0 ? 1 : -1);
      if (progress > 11 && spaceAround(world, target) > 6 && world.rng() < 0.5) {
        world.requestPass(player, target);
        return;
      }
    }
  }
  // Dribble: at the goal, veering away from the nearest marker.
  const foe = nearestOpponent(world, player, player.x, player.y);
  const dir = toward(player.x, player.y, goalX, PITCH.width / 2 + (player.y < PITCH.width / 2 ? 3 : -3));
  if (foe !== null && foe.distanceTo(player.x, player.y) < 6) {
    const away = toward(foe.x, foe.y, player.x, player.y);
    dir.x += away.x * 0.9;
    dir.y += away.y * 0.9;
  }
  const length = Math.hypot(dir.x, dir.y) || 1;
  player.intent.x = dir.x / length;
  player.intent.y = dir.y / length;
  player.intent.sprint = pressure > 4 && player.stamina > 0.35;
}

/** A teammate while we have the ball: hold the shape, offer an angle, run in behind. */
function steerSupporter(world, player) {
  const spot = world.formationSpot(player);
  let tx = spot.x;
  let ty = spot.y;
  if (player.role === 'FW') {
    // The striker leans on the last line, ready to run in behind.
    const push = player.team === 0 ? 9 : -9;
    tx += push * Math.min(1, Math.abs(world.ball.x - PITCH.length / 2) / 30 + 0.3);
  }
  moveTo(player, tx, ty, false);
}

/** A player whose team has lost the ball: press, cover, or fall back into shape. */
function steerDefender(world, player) {
  const carrier = world.ball.owner;
  const rank = rankAmongTeam(world, player, carrier.x, carrier.y);
  if (rank === 0) {
    // Press the carrier and tackle when close enough.
    moveTo(player, carrier.x, carrier.y, carrier.distanceTo(player.x, player.y) > 5);
    if (player.distanceTo(carrier.x, carrier.y) < PLAYER.tackleRange && player.tackleTimer <= 0) {
      world.requestTackle(player, world.rng() < 0.25);
    }
    return;
  }
  if (rank === 1) {
    // Second man: goal-side of the carrier, close enough to matter.
    const goalX = defendGoalX(player.team);
    moveTo(player, carrier.x + (goalX - carrier.x) * 0.22, carrier.y * 0.85 + (PITCH.width / 2) * 0.15, false);
    return;
  }
  const spot = world.formationSpot(player);
  moveTo(player, spot.x, spot.y, false);
}

/** Nobody has the ball: the receiver it was played to meets it, the nearest two chase it, the rest take the shape. */
function steerLooseBall(world, player) {
  const ball = world.ball;
  if (ball.receiverHint === player) {
    const lead = 0.3;
    moveTo(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, true);
    return;
  }
  const rank = rankAmongTeam(world, player, ball.x, ball.y);
  if (rank <= 1) {
    const lead = 0.25;
    moveTo(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, player.distanceTo(ball.x, ball.y) > 9);
    return;
  }
  const spot = world.formationSpot(player);
  moveTo(player, spot.x, spot.y, false);
}

/** The rank of `player` among his outfield teammates by distance to a point: 0 is closest. */
function rankAmongTeam(world, player, x, y) {
  let rank = 0;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
    if (mate.distanceTo(x, y) < player.distanceTo(x, y)) rank += 1;
  }
  return rank;
}

function moveTo(player, tx, ty, sprint) {
  const dist = player.distanceTo(tx, ty);
  if (dist < 0.7) {
    player.intent.x = 0;
    player.intent.y = 0;
    player.intent.sprint = false;
    return;
  }
  const dir = toward(player.x, player.y, tx, ty);
  player.intent.x = dir.x;
  player.intent.y = dir.y;
  player.intent.sprint = sprint && dist > 4;
}

/** The goalkeeper: guard the line, read shots, dive, and rush a loose ball. */
function steerKeeper(world, player) {
  const ball = world.ball;
  const goalX = defendGoalX(player.team);
  const out = player.team === 0 ? 1 : -1;
  if (ball.owner === player) {
    player.intent.x = 0;
    player.intent.y = 0;
    player.intent.sprint = false;
    return; // the match distributes the ball when his hold runs out
  }

  // A shot on its way: read where it crosses the line, react, then dive at it.
  const flying = ball.owner === null && ball.groundSpeed() > 12 && Math.sign(ball.vx) === (goalX === 0 ? -1 : 1);
  if (flying) {
    const t = (goalX - ball.x) / ball.vx;
    if (t > 0 && t < 1.1) {
      const yAtLine = ball.y + ball.vy * t;
      const zAtLine = ball.z + ball.vz * t - 0.5 * BALL.gravity * t * t;
      if (zAtLine < BALL.crossbar + 1.2 && Math.abs(yAtLine - player.y) > 1.1 && player.tackleTimer <= 0) {
        if (player.pendingDive === 0) {
          player.pendingDive = Math.sign(yAtLine - player.y);
          player.reactionTimer = KEEPER.reaction + world.rng() * 0.08;
        }
      }
    }
  }
  if (player.pendingDive !== 0 && player.reactionTimer <= 0 && player.diveTimer <= 0) {
    player.diveDir = player.pendingDive;
    player.pendingDive = 0;
    player.diveTimer = KEEPER.diveTime;
    player.tackleTimer = 1.1;
  }
  if (player.diveTimer > 0) return; // the dive carries him; update() applies it

  // A loose ball close to goal with nobody nearer: come and claim it.
  if (ball.owner === null && ball.groundSpeed() < 7) {
    const distGoal = Math.abs(ball.x - goalX);
    const nearestFoe = nearestOfTeam(world, 1 - player.team, ball.x, ball.y, null);
    if (distGoal < KEEPER.rushRange && (nearestFoe === null || player.distanceTo(ball.x, ball.y) < nearestFoe.distanceTo(ball.x, ball.y))) {
      moveTo(player, ball.x, ball.y, true);
      return;
    }
  }

  // Otherwise hold the line: level with the ball, a step out, inside the posts' span.
  const centreY = PITCH.width / 2;
  const halfMouth = PITCH.goalMouth / 2;
  const targetY = clamp(ball.y, centreY - halfMouth - 1.5, centreY + halfMouth + 1.5);
  const farBall = Math.abs(ball.x - goalX) > 55;
  const targetX = goalX + out * (KEEPER.lineOffset + (farBall ? 2.2 : 0));
  moveTo(player, targetX, targetY, false);
}

/** Pin a value between two bounds. */
function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
