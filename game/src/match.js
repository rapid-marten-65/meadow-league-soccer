// The match itself: clock, halves, kickoffs, goals, tackles, the human's
// actions and the Ember brain. Rendering and sound are handed in as hooks.

import { MATCH, PITCH } from './config.js';
import { createBall, passBall, resetBall, shootBall, stepBall } from './ball.js';
import { buildSquad, integrate, moveHuman, moveOpponentAI, moveTeammateAI, nearestOutfield, resetSquad } from './players.js';

export function createMatch(audio, hooks) {
  const state = {
    phase: 'menu', // menu | play | celebrate | fulltime
    home: buildSquad('home'),
    away: buildSquad('away'),
    ball: createBall(),
    controlled: null,
    score: { home: 0, away: 0 },
    half: 1,
    clock: 0, // seconds into the current half
    pause: 0,
    time: 0,
    mowPhase: 0,
    confetti: [],
    lastScorer: null,
  };
  state.controlled = state.home[3];

  function kickoff(concededSide) {
    resetSquad(state.home);
    resetSquad(state.away);
    resetBall(state.ball);
    state.controlled = nearestOutfield(state.home, state.ball.x, state.ball.y).player;
    // The side that conceded takes the kickoff touch.
    const taker = nearestOutfield(concededSide === 'home' ? state.home : state.away, state.ball.x, state.ball.y).player;
    state.ball.owner = taker;
    state.phase = 'play';
  }

  function startMatch() {
    state.score.home = 0;
    state.score.away = 0;
    state.half = 1;
    state.clock = 0;
    state.mowPhase = 0;
    kickoff('away');
    audio.whistle(1);
    hooks.onScore(state);
    hooks.onClock(state);
  }

  function celebrate(scorerSide) {
    state.phase = 'celebrate';
    state.pause = MATCH.kickoffPause + 0.9;
    state.lastScorer = scorerSide;
    state.score[scorerSide] += 1;
    hooks.onScore(state);
    hooks.onBanner(scorerSide === 'home' ? 'GOAL! ROVERS!' : 'GOAL! EMBER!');
    if (scorerSide === 'home') audio.crowdCheer(); else audio.crowdGroan();
    const colors = scorerSide === 'home' ? ['#1d9e75', '#ffd60a', '#f4efdd'] : ['#e4572e', '#ffd60a', '#2b2b2b'];
    for (let i = 0; i < 46; i++) {
      state.confetti.push({
        x: Math.random() * PITCH.width,
        y: -10 - Math.random() * 120,
        vy: 60 + Math.random() * 90,
        color: colors[i % colors.length],
      });
    }
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2;
      state.clock = 0;
      state.mowPhase = 1;
      audio.whistle(2);
      hooks.onBanner('HALF TIME');
      state.phase = 'celebrate';
      state.pause = 1.6;
      state.lastScorer = null;
      hooks.onClock(state);
    } else {
      state.phase = 'fulltime';
      audio.whistle(3);
      hooks.onFullTime(state);
    }
  }

  function humanActions(dt, input) {
    const me = state.controlled;
    const ball = state.ball;
    moveHuman(me, input.moveVector(), input.sprinting(), dt);
    if (ball.owner === me) {
      if (input.consumeShoot()) {
        const gy = PITCH.height / 2 + (Math.random() * 70 - 35);
        shootBall(ball, me, PITCH.width - PITCH.margin + PITCH.goalDepth, gy, audio);
      } else if (input.consumeClick()) {
        // A click shoots toward the spot clicked - aim at a corner of the goal.
        shootBall(ball, me, input.pointer.x, input.pointer.y, audio);
      } else if (input.consumePass()) {
        // Best mate: the teammate most open ahead of the ball.
        let best = null;
        let bestScore = -Infinity;
        for (const mate of state.home) {
          if (mate === me || mate.role === 'gk') continue;
          const ahead = mate.x - me.x;
          const lane = 240 - Math.abs(mate.y - me.y) * 0.4;
          const score = ahead + lane + Math.random() * 12;
          if (score > bestScore) { bestScore = score; best = mate; }
        }
        if (best) passBall(ball, me, best, audio);
      }
    }
  }

  function claimBall() {
    const ball = state.ball;
    if (ball.owner || ball.freeTimer > 0) return;
    for (const squad of [state.home, state.away]) {
      for (const p of squad) {
        if (p.cooldown > 0) continue;
        if (Math.hypot(p.x - ball.x, p.y - ball.y) < p.radius + ball.radius + 3) {
          ball.owner = p;
          if (p.side === 'home') state.controlled = p.role === 'gk' ? state.controlled : p;
          return;
        }
      }
    }
  }

  function tackles(dt) {
    const ball = state.ball;
    if (!ball.owner) return;
    const carrier = ball.owner;
    const foes = carrier.side === 'home' ? state.away : state.home;
    for (const foe of foes) {
      if (foe.role === 'gk' || foe.cooldown > 0) continue;
      if (Math.hypot(foe.x - carrier.x, foe.y - carrier.y) < foe.radius + carrier.radius + 2) {
        // A shoulder-to-shoulder steal: succeeds on a timer, not every frame.
        if (Math.random() < dt * 2.4) {
          ball.owner = foe;
          foe.cooldown = 0.5;
          carrier.cooldown = 0.6;
          if (foe.side === 'home') state.controlled = foe;
        }
      }
    }
  }

  function goalkeeperSaves() {
    const ball = state.ball;
    if (ball.owner) return;
    for (const gk of [state.home[0], state.away[0]]) {
      if (Math.hypot(gk.x - ball.x, gk.y - ball.y) < gk.radius + ball.radius + 6 && ball.z < 40) {
        // Parry it back into play rather than swallowing every shot.
        ball.vx = (gk.side === 'home' ? 1 : -1) * (240 + Math.random() * 120);
        ball.vy = (Math.random() - 0.5) * 260;
        ball.vz = 60;
        ball.freeTimer = 0.3;
        audio.kick(0.7);
      }
    }
  }

  function opponentBrain(dt) {
    const ball = state.ball;
    const carrier = ball.owner && ball.owner.side === 'away' ? ball.owner : null;
    const ranked = [...state.away]
      .filter((p) => p.role !== 'gk')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    state.away.forEach((p) => {
      moveOpponentAI(p, ball, dt, ranked.indexOf(p), carrier);
    });
    if (carrier) {
      const distGoal = carrier.x - PITCH.margin;
      if (distGoal < 215 && Math.random() < dt * 1.6) {
        shootBall(ball, carrier, PITCH.margin - PITCH.goalDepth, PITCH.height / 2 + (Math.random() * 80 - 40), audio);
      } else if (Math.random() < dt * 0.5) {
        const mate = state.away[Math.floor(Math.random() * state.away.length)];
        if (mate !== carrier && mate.role !== 'gk') passBall(ball, carrier, mate, audio);
      }
    }
  }

  function update(dt, input) {
    state.time += dt;
    for (const c of state.confetti) c.y += c.vy * dt;
    state.confetti = state.confetti.filter((c) => c.y < PITCH.height + 12);
    if (state.phase === 'celebrate') {
      state.pause -= dt;
      if (state.pause <= 0) {
        state.confetti = [];
        hooks.onBanner(null);
        if (state.lastScorer) kickoff(state.lastScorer === 'home' ? 'away' : 'home');
        else kickoff('home');
      }
      return;
    }
    if (state.phase !== 'play') return;

    state.clock += dt;
    hooks.onClock(state);
    if (state.clock >= MATCH.halfSeconds) { endHalf(); return; }

    // Human side.
    const closest = nearestOutfield(state.home, state.ball.x, state.ball.y);
    if (state.ball.owner && state.ball.owner.side === 'home') state.controlled = state.ball.owner;
    else if (closest.player) state.controlled = closest.player;
    for (const p of state.home) {
      if (p === state.controlled) continue;
      moveTeammateAI(p, state.ball, dt, p === closest.player && !state.ball.owner);
    }
    humanActions(dt, input);
    // Goalkeeper is never the controlled player; he minds his line.
    moveTeammateAI(state.home[0], state.ball, dt, false);

    opponentBrain(dt);

    for (const p of [...state.home, ...state.away]) integrate(p, dt);

    // A goalkeeper who gathers the ball punts it back up the pitch.
    if (state.ball.owner && state.ball.owner.role === 'gk') {
      const gk = state.ball.owner;
      shootBall(state.ball, gk, PITCH.width / 2 + (gk.side === 'home' ? 190 : -190), PITCH.height / 2 + (Math.random() * 160 - 80), audio);
    }

    const result = stepBall(state.ball, dt);
    if (result === 'home' || result === 'away') { celebrate(result); return; }
    if (result === 'out') {
      // Throw the ball back to the middle of the nearest edge: play on.
      state.ball.x = Math.max(PITCH.margin + 8, Math.min(PITCH.width - PITCH.margin - 8, state.ball.x));
      state.ball.vx = 0;
      state.ball.vy = 0;
    }
    goalkeeperSaves();
    claimBall();
    tackles(dt);
  }

  return { state, startMatch, update, kickoff };
}

// Format the scoreboard clock: the display races through 45 minutes a half.
export function formatClock(state) {
  const shown = Math.min(MATCH.displayMinutesPerHalf, (state.clock / MATCH.halfSeconds) * MATCH.displayMinutesPerHalf);
  const base = state.half === 2 ? MATCH.displayMinutesPerHalf : 0;
  const total = base + shown;
  const mm = Math.floor(total);
  const ss = Math.floor((total - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
