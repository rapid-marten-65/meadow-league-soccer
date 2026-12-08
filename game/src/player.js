// A footballer: a body that accelerates toward where its brain (or the human)
// wants to go, a facing, a stamina tank that sprinting drains, and the timers
// that pace tackles and goalkeeper dives. Brains live in ai.js and the human's
// hands in match.js; this file is only the athlete.
import { PLAYER } from './config.js';

export class Player {
  constructor(team, spot, number) {
    this.team = team; // index into TEAMS
    this.role = spot.role;
    this.number = number;
    this.homeX = spot.x; // formation spot, in world metres from his own goal
    this.homeY = spot.y;
    this.x = spot.x;
    this.y = spot.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = team === 0 ? 0 : Math.PI; // radians; 0 faces right
    this.stamina = 1;
    this.intent = { x: 0, y: 0, sprint: false }; // what the brain asks for this step
    this.tackleTimer = 0; // seconds until he can tackle again
    this.controlTimer = 0; // seconds of close control after trapping, when tackles rarely tell
    this.recoverTimer = 0; // seconds spent getting up after a missed slide
    this.diveTimer = 0; // goalkeeper: seconds left of a dive
    this.diveDir = 0; // goalkeeper: sideways direction of the dive
    this.reactionTimer = 0; // goalkeeper: seconds before a read shot becomes a dive
    this.pendingDive = 0; // goalkeeper: the dive he has read and is about to make
    this.holdTimer = 0; // goalkeeper: seconds he holds a caught ball
    this.thinkTimer = Math.random() * 0.15; // brains re-decide on a stagger
    this.runPhase = Math.random() * Math.PI * 2; // leg-swing phase for the drawing
  }

  /** Put him back on his formation spot, fresh and still. */
  resetToSpot(worldSpot) {
    this.x = worldSpot.x;
    this.y = worldSpot.y;
    this.vx = 0;
    this.vy = 0;
    this.stamina = Math.min(1, this.stamina + 0.4);
    this.tackleTimer = 0;
    this.controlTimer = 0;
    this.recoverTimer = 0;
    this.diveTimer = 0;
    this.reactionTimer = 0;
    this.pendingDive = 0;
    this.holdTimer = 0;
    this.intent.x = 0;
    this.intent.y = 0;
    this.intent.sprint = false;
  }

  /** Distance from this player to a point. */
  distanceTo(x, y) {
    return Math.hypot(x - this.x, y - this.y);
  }

  /** His current speed in metres a second. */
  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** True while he is quick enough and fresh enough to be sprinting. */
  sprinting() {
    return this.intent.sprint && this.stamina > 0.04 && this.speed() > PLAYER.walkSpeed * 0.9;
  }

  /**
   * Move one step toward the intent: accelerate, spend or regain stamina,
   * turn the facing toward the motion (or the ball while standing over it).
   */
  update(dt) {
    if (this.tackleTimer > 0) this.tackleTimer -= dt;
    if (this.controlTimer > 0) this.controlTimer -= dt;
    if (this.recoverTimer > 0) this.recoverTimer -= dt;
    if (this.diveTimer > 0) this.diveTimer -= dt;
    if (this.reactionTimer > 0) this.reactionTimer -= dt;
    if (this.holdTimer > 0) this.holdTimer -= dt;

    const want = this.intent;
    const sprintWanted = want.sprint && this.stamina > 0.04;
    const topSpeed = (sprintWanted ? PLAYER.sprintSpeed : PLAYER.walkSpeed)
      * (PLAYER.staminaFloor + (1 - PLAYER.staminaFloor) * this.stamina);
    const wantSpeed = (want.x !== 0 || want.y !== 0) ? topSpeed : 0;
    const targetVx = want.x * wantSpeed;
    const targetVy = want.y * wantSpeed;
    const maxDelta = PLAYER.accel * dt;
    this.vx += clamp(targetVx - this.vx, -maxDelta, maxDelta);
    this.vy += clamp(targetVy - this.vy, -maxDelta, maxDelta);

    // A keeper mid-dive travels on the dive's own velocity instead.
    if (this.diveTimer > 0) {
      this.vx = 0;
      this.vy = this.diveDir * 13;
    }
    if (this.recoverTimer > 0) {
      this.vx *= 0.8;
      this.vy *= 0.8;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (sprintWanted && this.speed() > PLAYER.walkSpeed * 0.9) {
      this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrain * dt);
    } else {
      this.stamina = Math.min(1, this.stamina + PLAYER.staminaRegen * dt);
    }

    const moving = this.speed();
    if (moving > 0.6) {
      const targetFacing = Math.atan2(this.vy, this.vx);
      this.facing = turnToward(this.facing, targetFacing, PLAYER.turnRate * dt);
      this.runPhase += moving * dt * 1.9;
    }
  }
}

/** The value pinned between the two bounds. */
export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** Turn an angle toward another by at most maxStep, the short way round. */
export function turnToward(angle, target, maxStep) {
  let diff = target - angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return angle + Math.sign(diff) * maxStep;
}
