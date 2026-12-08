// The match: two 7-a-side teams, a clock, a score, and the state machine that
// runs title -> kickoff -> play -> goal -> kickoff ... -> full time. It owns
// the ball's rules (trapping, blocks, keeper saves, goals, restarts) and the
// human's controls; ai.js steers everyone else, render.js only draws.
import { BALL, DEFAULT_MATCH_LENGTH, KEEPER, PITCH, PLAYER, TEAMS } from './config.js';
import { Ball } from './ball.js';
import { Player, clamp } from './player.js';
import { attackGoalX, choosePassTarget, defendGoalX, nearestOfTeam, steerPlayer, toward } from './ai.js';
import { makeRng } from './random.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  SETPIECE: 'setpiece',
  FULLTIME: 'fulltime',
};

export class Match {
  constructor(seed) {
    this.rng = makeRng(seed === undefined ? (Date.now() % 2147483647) : seed);
    this.sound = null; // a SoundEngine, wired by main.js; every call is guarded
    this.ball = new Ball();
    this.players = [];
    TEAMS.forEach((team, teamIndex) => {
      team.formation.forEach((spot, i) => {
        const player = new Player(teamIndex, spot, i + 1);
        // Formation spots are written from a team's own goal; mirror Rovers.
        player.baseX = teamIndex === 0 ? spot.x : PITCH.length - spot.x;
        player.baseY = teamIndex === 0 ? spot.y : PITCH.width - spot.y;
        player.resetToSpot({ x: player.baseX, y: player.baseY });
        this.players.push(player);
      });
    });
    this.score = [0, 0];
    this.shots = [0, 0];
    this.clock = 0;
    this.matchLength = DEFAULT_MATCH_LENGTH;
    this.phase = PHASE.TITLE;
    this.phaseTimer = 0;
    this.kickoffTeam = 0;
    this.activePlayer = this.players[6]; // the Comets' striker, until play sorts it out
    this.autopilot = false; // staged scenes and tests let the brain drive the Comets too
    this.pointer = { x: PITCH.length / 2, y: PITCH.width / 2, inside: false, down: false };
    this.charge = 0;
    this.charging = false;
    this.wasShootHeld = false;
    this.lastGoal = null; // { team, number } for the banner
    this.titleLengthIndex = 1; // the title screen's picked match length
    this.notice = ''; // THROW-IN / CORNER / GOAL KICK label
    this.noticeTimer = 0;
    this.setpieceTaker = null;
    this.particles = [];
    this.ball.place(PITCH.length / 2, PITCH.width / 2);
  }

  /** Sound helper: silent until main.js wires the engine in. */
  fx(method, ...args) {
    if (this.sound !== null) this.sound[method](...args);
  }

  /** A player's formation spot in world metres, slid toward the ball as a team shape does. */
  formationSpot(player) {
    if (player.role === 'GK') return { x: player.baseX, y: player.baseY };
    const shiftX = (this.ball.x - PITCH.length / 2) * 0.30;
    const shiftY = (this.ball.y - PITCH.width / 2) * 0.16;
    return {
      x: clamp(player.baseX + shiftX, 3, PITCH.length - 3),
      y: clamp(player.baseY + shiftY, 3, PITCH.width - 3),
    };
  }

  /** Start a fresh match of the given length and line up for the first kickoff. */
  startMatch(lengthSeconds) {
    this.matchLength = lengthSeconds;
    this.score = [0, 0];
    this.shots = [0, 0];
    this.clock = 0;
    this.lastGoal = null;
    this.setupKickoff(0);
    this.fx('whistle', 1, false);
  }

  /** Everyone back to their spots; the given team takes the kickoff. */
  setupKickoff(team) {
    this.kickoffTeam = team;
    for (const player of this.players) player.resetToSpot({ x: player.baseX, y: player.baseY });
    const taker = this.players.find((p) => p.team === team && p.role === 'FW');
    taker.x = PITCH.length / 2 - TEAMS[team].attacks * 1.6;
    taker.y = PITCH.width / 2;
    taker.facing = TEAMS[team].attacks > 0 ? 0 : Math.PI;
    this.ball.place(PITCH.length / 2, PITCH.width / 2);
    this.ball.owner = taker;
    this.ball.lastTouch = team;
    this.phase = PHASE.KICKOFF;
    this.phaseTimer = 1.5;
    this.charging = false;
    this.charge = 0;
  }

  /** The main step: advance the state machine by one fixed step. */
  update(dt, input) {
    this.updateParticles(dt);
    if (this.noticeTimer > 0) this.noticeTimer -= dt;
    switch (this.phase) {
      case PHASE.TITLE:
      case PHASE.FULLTIME:
        return;
      case PHASE.KICKOFF: {
        this.phaseTimer -= dt;
        this.walkToSpots();
        this.stepPlayers(dt);
        this.attachBallToOwner();
        if (this.phaseTimer <= 0) {
          this.phase = PHASE.PLAY;
          this.fx('whistle', 1, false);
        }
        return;
      }
      case PHASE.GOAL: {
        this.phaseTimer -= dt;
        this.ball.update(dt);
        this.clampBallInNet();
        for (const player of this.players) {
          player.intent.x = 0;
          player.intent.y = 0;
          player.intent.sprint = false;
        }
        this.stepPlayers(dt);
        if (this.phaseTimer <= 0) this.setupKickoff(1 - this.lastGoal.team);
        return;
      }
      case PHASE.SETPIECE: {
        this.phaseTimer -= dt;
        this.walkToSpots();
        this.stepPlayers(dt);
        this.attachBallToOwner();
        if (this.phaseTimer <= 0) this.phase = PHASE.PLAY;
        return;
      }
      default:
        this.updatePlay(dt, input);
    }
  }

  /** During dead-ball phases, walk everyone (but the taker) to their shape. */
  walkToSpots() {
    for (const player of this.players) {
      if (this.ball.owner === player) {
        player.intent.x = 0;
        player.intent.y = 0;
        player.intent.sprint = false;
        continue;
      }
      const spot = this.formationSpot(player);
      const dir = toward(player.x, player.y, spot.x, spot.y);
      const dist = player.distanceTo(spot.x, spot.y);
      player.intent.x = dist > 0.8 ? dir.x : 0;
      player.intent.y = dist > 0.8 ? dir.y : 0;
      player.intent.sprint = false;
    }
  }

  /** One step of open play: brains and hands, bodies, the ball, the rules. */
  updatePlay(dt, input) {
    this.clock += dt;
    if (this.clock >= this.matchLength) {
      this.clock = this.matchLength;
      this.phase = PHASE.FULLTIME;
      this.fx('whistle', 3, true);
      this.fx('swellCrowd', 0.7, 2.5);
      return;
    }

    // Brains for everyone but the human's man; hands for him.
    for (const player of this.players) {
      if (!this.autopilot && player === this.activePlayer) continue;
      steerPlayer(this, player, dt);
    }
    if (!this.autopilot && input !== null && input !== undefined) this.applyHumanInput(input, dt);

    // A keeper who has held the ball long enough launches it upfield.
    const owner = this.ball.owner;
    if (owner !== null && owner.role === 'GK' && owner.holdTimer <= 0) this.distributeFromKeeper(owner);

    this.stepPlayers(dt);
    this.separatePlayers();
    if (this.ball.owner !== null) this.attachBallToOwner();
    else {
      this.ball.update(dt);
      this.handleFreeBallContacts();
      if (this.phase === PHASE.PLAY) this.handleBoundaries();
    }
    this.pickActivePlayer();
  }

  /** The human's hands on the active Comet: move, pass, charge a shot, tackle. */
  applyHumanInput(input, dt) {
    const player = this.activePlayer;
    const move = input.moveVector();
    let ix = move.x;
    let iy = move.y;
    if (ix === 0 && iy === 0 && this.pointer.down) {
      const dist = player.distanceTo(this.pointer.x, this.pointer.y);
      if (dist > 1.4) {
        const dir = toward(player.x, player.y, this.pointer.x, this.pointer.y);
        ix = dir.x;
        iy = dir.y;
      }
    }
    player.intent.x = ix;
    player.intent.y = iy;
    player.intent.sprint = input.isDown('sprint') || (this.pointer.down && player.distanceTo(this.pointer.x, this.pointer.y) > 14);

    const owner = this.ball.owner;
    if (owner === player) {
      // Aim: the pointer when it is on the pitch, else the run direction, else the facing.
      let aim = null;
      if (this.pointer.inside) aim = toward(player.x, player.y, this.pointer.x, this.pointer.y);
      else if (ix !== 0 || iy !== 0) aim = { x: ix, y: iy };
      if (input.wasPressed('pass')) {
        const target = choosePassTarget(this, player, aim);
        if (target !== null) this.requestPass(player, target);
      }
      if (input.isDown('shoot')) {
        this.charging = true;
        this.charge = Math.min(1, this.charge + dt * 1.5);
      } else if (this.charging) {
        this.charging = false;
        const aimPoint = this.pointer.inside ? { x: this.pointer.x, y: this.pointer.y } : null;
        this.requestShoot(player, 0.35 + 0.65 * this.charge, aimPoint);
        this.charge = 0;
      }
    } else {
      this.charging = false;
      this.charge = 0;
      if (input.wasPressed('pass')) this.requestTackle(player, false);
      if (input.wasPressed('shoot')) this.requestTackle(player, true);
    }
    if (input.wasPressed('switchPlayer')) this.cycleActivePlayer();
  }

  /** Keep the human's man the right one: the carrier, or the closest chaser. */
  pickActivePlayer() {
    const owner = this.ball.owner;
    if (owner !== null && owner.team === 0) {
      this.activePlayer = owner;
      return;
    }
    const candidate = nearestOfTeam(this, 0, this.ball.x, this.ball.y, null);
    if (candidate === null || candidate.role === 'GK') return;
    const current = this.activePlayer;
    if (current === null || current.team !== 0 || current.role === 'GK'
      || candidate.distanceTo(this.ball.x, this.ball.y) + 2 < current.distanceTo(this.ball.x, this.ball.y)) {
      this.activePlayer = candidate;
    }
  }

  /** Manual switch: hand control to the next Comet outfielder, nearest first. */
  cycleActivePlayer() {
    const mates = this.players
      .filter((p) => p.team === 0 && p.role !== 'GK' && p !== this.activePlayer)
      .sort((a, b) => a.distanceTo(this.ball.x, this.ball.y) - b.distanceTo(this.ball.x, this.ball.y));
    if (mates.length > 0) this.activePlayer = mates[0];
  }

  /** Move every body, then keep them all on the park. */
  stepPlayers(dt) {
    for (const player of this.players) {
      player.update(dt);
      player.x = clamp(player.x, -2.5, PITCH.length + 2.5);
      player.y = clamp(player.y, -2.5, PITCH.width + 2.5);
    }
  }

  /** Bodies cannot overlap: push any pair that does gently apart. */
  separatePlayers() {
    const players = this.players;
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2;
        if (dist > 0.001 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  /** A dribbled ball sits at its owner's feet, a touch further ahead at pace. */
  attachBallToOwner() {
    const owner = this.ball.owner;
    if (owner === null) return;
    const reach = 1.35 + owner.speed() * 0.05;
    this.ball.x = owner.x + Math.cos(owner.facing) * reach;
    this.ball.y = owner.y + Math.sin(owner.facing) * reach;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    // Standing over the ball, a player turns to face the goal he attacks.
    if (owner.speed() < 0.5) {
      const goal = { x: attackGoalX(owner.team), y: PITCH.width / 2 };
      const dir = toward(owner.x, owner.y, goal.x, goal.y);
      owner.facing = Math.atan2(dir.y, dir.x);
    }
  }

  /** Pass: lead the receiver, pace by distance, a small skip off the turf. */
  requestPass(player, target) {
    if (this.ball.owner !== player) return false;
    const dist = target.distanceTo(this.ball.x, this.ball.y);
    const speed = clamp(13 + dist * 0.95, 15, 33);
    const leadTime = dist / speed;
    const tx = target.x + target.vx * leadTime * 0.85;
    const ty = target.y + target.vy * leadTime * 0.85;
    const dir = toward(this.ball.x, this.ball.y, tx, ty);
    this.ball.strike(dir.x * speed, dir.y * speed, 0.6, player.team);
    this.ball.receiverHint = target;
    this.fx('kick', 0.35);
    return true;
  }

  /** Shoot: at a corner of the goal, harder and higher the more power behind it. */
  requestShoot(player, power, aimPoint) {
    if (this.ball.owner !== player) return false;
    const goalX = attackGoalX(player.team);
    const keeper = this.players.find((p) => p.team !== player.team && p.role === 'GK');
    const centreY = PITCH.width / 2;
    let targetY;
    if (aimPoint !== null && aimPoint !== undefined) {
      targetY = clamp(aimPoint.y, centreY - PITCH.goalMouth / 2 + 0.8, centreY + PITCH.goalMouth / 2 - 0.8);
    } else if (keeper !== undefined) {
      targetY = keeper.y > centreY ? centreY - PITCH.goalMouth / 2 + 1.6 : centreY + PITCH.goalMouth / 2 - 1.6;
    } else {
      targetY = centreY;
    }
    const dir = toward(this.ball.x, this.ball.y, goalX, targetY);
    const speed = 24 + 18 * power;
    const lift = 2.0 + 5.2 * power;
    this.ball.strike(dir.x * speed, dir.y * speed, lift, player.team);
    this.shots[player.team] += 1;
    this.fx('kick', 0.55 + 0.45 * power);
    return true;
  }

  /** Tackle: a standing poke or a slide, each with its risk and its reward. */
  requestTackle(player, slide) {
    if (player.tackleTimer > 0 || player.recoverTimer > 0) return false;
    const carrier = this.ball.owner;
    player.tackleTimer = slide ? 1.0 : PLAYER.tackleCooldown;
    if (carrier === null || carrier.team === player.team) return false;
    const range = slide ? 3.1 : PLAYER.tackleRange;
    if (player.distanceTo(carrier.x, carrier.y) > range) {
      if (slide) player.recoverTimer = 0.5;
      return false;
    }
    let chance = slide ? 0.52 : 0.40;
    const facingDot = Math.cos(carrier.facing) * (player.x - carrier.x) + Math.sin(carrier.facing) * (player.y - carrier.y);
    if (facingDot > 0) chance += 0.14; // caught him from the blind side
    if (carrier.speed() > PLAYER.walkSpeed) chance -= 0.12;
    if (carrier.controlTimer > 0) chance *= 0.35; // a fresh trap is shielded while he settles
    if (this.rng() < chance) {
      this.ball.owner = player;
      this.ball.place(player.x + Math.cos(player.facing) * 1.3, player.y + Math.sin(player.facing) * 1.3);
      this.ball.owner = player;
      this.ball.lastTouch = player.team;
      player.controlTimer = 0.8;
      return true;
    }
    if (slide) player.recoverTimer = 0.55;
    return false;
  }

  /** The keeper launches a caught ball toward his most open midfielder. */
  distributeFromKeeper(keeper) {
    const mates = this.players.filter((p) => p.team === keeper.team && p.role === 'MF');
    const target = mates.length > 0 ? mates[Math.floor(this.rng() * mates.length)] : keeper;
    const dir = toward(keeper.x, keeper.y, target.x, target.y);
    this.ball.strike(dir.x * 25, dir.y * 25, 9.5, keeper.team);
    this.ball.receiverHint = target;
    this.fx('kick', 0.7);
  }

  /** A free ball meets bodies: keepers claim or parry, outfielders trap or block. */
  handleFreeBallContacts() {
    const ball = this.ball;
    if (ball.z >= 1.6) return;
    for (const player of this.players) {
      const diving = player.diveTimer > 0;
      const reach = PLAYER.radius + BALL.radius + (diving ? 1.3 : 0.1);
      if (player.distanceTo(ball.x, ball.y) > reach) continue;
      if (player.recoverTimer > 0) continue;
      if (player.role === 'GK') {
        this.keeperContact(player);
        if (ball.owner !== null) return;
        continue;
      }
      const speed = ball.groundSpeed();
      const canTrap = ball.trapDelay <= 0 && (speed < 12 || (ball.receiverHint === player && speed < 22));
      if (canTrap) {
        ball.owner = player;
        ball.lastTouch = player.team;
        ball.receiverHint = null;
        player.controlTimer = 0.8;
        return;
      }
      if (speed >= 12 && ball.trapDelay <= 0) {
        // A block: a fierce ball often squirms through; a slower one spills off the body.
        if (speed > 18 && this.rng() >= 0.45) continue;
        const dir = toward(player.x, player.y, ball.x, ball.y);
        ball.vx = dir.x * speed * 0.38 + ball.vx * 0.15;
        ball.vy = dir.y * speed * 0.38 + ball.vy * 0.15;
        ball.trapDelay = 0.15;
        return;
      }
    }
  }

  /** The keeper's hands: catch what he can hold, parry the fierce ones wide. */
  keeperContact(keeper) {
    const ball = this.ball;
    const speed = ball.groundSpeed();
    const diving = keeper.diveTimer > 0;
    if (speed < 20 || (diving && speed < 30)) {
      ball.owner = keeper;
      ball.lastTouch = keeper.team;
      ball.receiverHint = null;
      keeper.holdTimer = 0.9;
      this.fx('kick', 0.15);
      return;
    }
    const out = keeper.team === 0 ? 1 : -1;
    ball.vx = out * 11;
    ball.vy += ball.y < keeper.y ? -7 : 7;
    ball.vz = 4;
    ball.trapDelay = 0.3;
    this.fx('kick', 0.5);
  }

  /** Goals, goal kicks, corners and throw-ins: what a dead ball means. */
  handleBoundaries() {
    const ball = this.ball;
    const centreY = PITCH.width / 2;
    const inMouth = Math.abs(ball.y - centreY) < PITCH.goalMouth / 2;
    if (ball.x < 0 || ball.x > PITCH.length) {
      const atLeft = ball.x < 0;
      const defendingTeam = atLeft ? 0 : 1;
      const attackingTeam = 1 - defendingTeam;
      if (inMouth && ball.z < BALL.crossbar) {
        this.onGoal(attackingTeam);
        return;
      }
      if (inMouth) {
        this.notice = 'OVER THE BAR — GOAL KICK';
        this.noticeTimer = 1.6;
        this.startGoalKick(defendingTeam);
        return;
      }
      if (ball.lastTouch === attackingTeam) {
        this.notice = 'GOAL KICK';
        this.noticeTimer = 1.6;
        this.startGoalKick(defendingTeam);
      } else {
        this.notice = 'CORNER KICK';
        this.noticeTimer = 1.6;
        this.startCorner(attackingTeam, atLeft);
      }
      return;
    }
    if (ball.y < 0 || ball.y > PITCH.width) {
      const team = 1 - ball.lastTouch;
      this.notice = 'THROW-IN';
      this.noticeTimer = 1.4;
      this.startThrowIn(team, clamp(ball.x, 2, PITCH.length - 2), ball.y < 0 ? 0.6 : PITCH.width - 0.6);
    }
  }

  /** A goal: update the score, loose the confetti, start the celebration. */
  onGoal(team) {
    this.score[team] += 1;
    const scorer = this.ball.lastTouch === team ? this.nearestScorer(team) : null;
    this.lastGoal = { team, number: scorer !== null ? scorer.number : 0 };
    this.phase = PHASE.GOAL;
    this.phaseTimer = 2.8;
    this.charging = false;
    this.charge = 0;
    const goalX = team === 0 ? PITCH.length : 0;
    this.spawnConfetti(goalX, this.ball.y, team);
    this.fx('goalRoar');
    this.fx('whistle', 1, false);
  }

  /** The player of the scoring team nearest the ball, for the banner's shirt number. */
  nearestScorer(team) {
    return nearestOfTeam(this, team, this.ball.x, this.ball.y, null);
  }

  /** Goal kick: the defending keeper restarts from his own box. */
  startGoalKick(team) {
    const keeper = this.players.find((p) => p.team === team && p.role === 'GK');
    const out = team === 0 ? 1 : -1;
    const goalX = defendGoalX(team);
    keeper.x = goalX + out * 8;
    keeper.y = PITCH.width / 2 + (this.rng() < 0.5 ? -4 : 4);
    keeper.holdTimer = 1.1;
    this.ball.place(keeper.x + out * 1.2, keeper.y);
    this.ball.owner = keeper;
    this.ball.lastTouch = team;
    this.phase = PHASE.SETPIECE;
    this.phaseTimer = 0.8;
    this.setpieceTaker = keeper;
  }

  /** Corner: the attacking team swings it in from the nearest corner arc. */
  startCorner(team, atLeft) {
    const x = atLeft ? 0.8 : PITCH.length - 0.8;
    const y = this.ball.y < PITCH.width / 2 ? 0.8 : PITCH.width - 0.8;
    const taker = nearestOfTeam(this, team, x, y, null);
    taker.x = x;
    taker.y = y;
    this.ball.place(x, y);
    this.ball.owner = taker;
    this.ball.lastTouch = team;
    this.phase = PHASE.SETPIECE;
    this.phaseTimer = 1.0;
    this.setpieceTaker = taker;
  }

  /** Throw-in: the nearest man of the team takes it from the touchline. */
  startThrowIn(team, x, y) {
    const taker = nearestOfTeam(this, team, x, y, null);
    if (taker.role === 'GK') {
      const outfield = this.players.filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, b) => a.distanceTo(x, y) - b.distanceTo(x, y))[0];
      this.startThrowInWith(outfield, x, y);
      return;
    }
    this.startThrowInWith(taker, x, y);
  }

  startThrowInWith(taker, x, y) {
    taker.x = x;
    taker.y = y;
    this.ball.place(x, y);
    this.ball.owner = taker;
    this.ball.lastTouch = taker.team;
    this.phase = PHASE.SETPIECE;
    this.phaseTimer = 0.9;
    this.setpieceTaker = taker;
  }

  /** During the celebration the ball nestles into the net and stops. */
  clampBallInNet() {
    const ball = this.ball;
    const centreY = PITCH.width / 2;
    ball.vx *= 0.86;
    ball.vy *= 0.86;
    if (ball.x < -PITCH.goalDepth + 0.4) { ball.x = -PITCH.goalDepth + 0.4; ball.vx = 0; }
    if (ball.x > PITCH.length + PITCH.goalDepth - 0.4) { ball.x = PITCH.length + PITCH.goalDepth - 0.4; ball.vx = 0; }
    ball.y = clamp(ball.y, centreY - PITCH.goalMouth / 2 + 0.4, centreY + PITCH.goalMouth / 2 - 0.4);
  }

  /** Confetti in the scoring team's colours, for the goal celebration. */
  spawnConfetti(x, y, team) {
    const colours = [TEAMS[team].shirt, TEAMS[team].shorts, '#f5c542', '#ffffff'];
    for (let i = 0; i < 110; i += 1) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 6,
        y: y + (this.rng() - 0.5) * 10,
        vx: (this.rng() - 0.5) * 7,
        vy: (this.rng() - 0.5) * 7,
        life: 1.4 + this.rng() * 0.9,
        colour: colours[Math.floor(this.rng() * colours.length)],
        spin: this.rng() * Math.PI,
      });
    }
  }

  /** Confetti falls and fades. */
  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += 3.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.spin += dt * 6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** The scoreboard line for the HUD: "COM 2 — 1 ROV". */
  scoreLine() {
    return `${TEAMS[0].short} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].short}`;
  }

  /** The match clock as M:SS. */
  clockText() {
    const total = Math.floor(this.clock);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
}
