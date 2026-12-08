// The ball: a point with a ground position, a height for lifted shots, a spin
// for the drawing, and an owner when a player has it at his feet. The match
// decides goals and restarts; the ball only knows how to fly, roll and bounce.
import { BALL } from './config.js';

export class Ball {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.spin = 0;
    this.owner = null; // the Player dribbling it, or null while it is free
    this.lastTouch = -1; // team index that played it last, for restarts
    this.trapDelay = 0; // seconds after a kick before anyone can trap it
    this.onBounce = null; // optional callback, wired to the sound engine
  }

  /** Put the ball somewhere, dead still and ownerless. */
  place(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null;
    this.trapDelay = 0;
  }

  /** Kick it: a ground velocity and, for a lifted ball, a vertical one. */
  strike(vx, vy, vz, team) {
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    this.owner = null;
    this.lastTouch = team;
    this.trapDelay = 0.22;
  }

  /** Ground speed in metres a second, ignoring any height. */
  groundSpeed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** True while the ball is up in the air. */
  airborne() {
    return this.z > 0.05 || this.vz > 0;
  }

  /** Move one step: roll with drag, fall with gravity, bounce on the turf. */
  update(dt) {
    if (this.owner !== null) return;
    if (this.trapDelay > 0) this.trapDelay -= dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const keep = Math.pow(BALL.rollDrag, dt);
    this.vx *= keep;
    this.vy *= keep;
    if (this.groundSpeed() < 0.08) {
      this.vx = 0;
      this.vy = 0;
    }
    if (this.z > 0 || this.vz > 0) {
      this.vz -= BALL.gravity * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 2.2) {
          this.vz = -this.vz * BALL.bounceKeep;
          if (this.onBounce !== null) this.onBounce();
        } else {
          this.vz = 0;
        }
      }
    }
    this.spin += this.groundSpeed() * dt * 1.4;
  }
}
