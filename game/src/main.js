// Meadow League Soccer - entry point: wires the canvas, HUD, input, sound
// and the match together, and runs the frame loop.

import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createMatch, formatClock } from './match.js';
import { drawScene } from './render.js';
import { MATCH, PITCH } from './config.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const els = {
  scoreHome: document.getElementById('score-home'),
  scoreAway: document.getElementById('score-away'),
  clock: document.getElementById('clock'),
  half: document.getElementById('half-label'),
  banner: document.getElementById('banner'),
  menu: document.getElementById('menu'),
  fulltime: document.getElementById('fulltime'),
  resultTitle: document.getElementById('result-title'),
  resultLine: document.getElementById('result-line'),
  stamina: document.getElementById('stamina-fill'),
  note: document.getElementById('possession-note'),
};

const audio = createAudio();
const input = createInput(canvas);

const hooks = {
  onScore(state) {
    els.scoreHome.textContent = String(state.score.home);
    els.scoreAway.textContent = String(state.score.away);
  },
  onClock(state) {
    els.clock.textContent = formatClock(state);
    els.half.textContent = state.half === 1 ? '1ST HALF' : '2ND HALF';
  },
  onBanner(text) {
    if (text) {
      els.banner.textContent = text;
      els.banner.classList.remove('hidden');
    } else {
      els.banner.classList.add('hidden');
    }
  },
  onFullTime(state) {
    const { home, away } = state.score;
    els.resultTitle.textContent =
      home > away ? 'Rovers win the Meadow League!' : away > home ? 'Ember take the bragging rights' : 'Honours even on the green';
    els.resultLine.textContent = `Meadow Rovers ${home} - ${away} Ember Athletic. ${MATCH.winNote}.`;
    els.fulltime.classList.remove('hidden');
    hooks.onBanner(null);
  },
};

const match = createMatch(audio, hooks);
const state = match.state;

function startFromMenu() {
  audio.unlock();
  els.menu.classList.add('hidden');
  els.fulltime.classList.add('hidden');
  match.startMatch();
}

document.getElementById('kickoff-btn').addEventListener('click', startFromMenu);
document.getElementById('again-btn').addEventListener('click', startFromMenu);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  match.update(dt, input);
  if (state.controlled) {
    els.stamina.style.width = `${Math.round(state.controlled.stamina * 100)}%`;
    els.note.textContent =
      state.ball.owner === state.controlled
        ? 'You have the ball - J to pass, K or click to shoot.'
        : state.ball.owner && state.ball.owner.side === 'home'
          ? 'Rovers have it. Make a run.'
          : 'Ember have it. Press them!';
  }
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
drawScene(ctx, state);
requestAnimationFrame(frame);

// Screenshot and testing hooks: real game states a camera can be pointed at.
window.MeadowLeague = {
  state,
  start: startFromMenu,
  scenario(name) {
    startFromMenu();
    if (name === 'attack') {
      state.clock = 31;
      const fwd = state.home[6];
      fwd.x = PITCH.width * 0.74;
      fwd.y = PITCH.height * 0.44;
      state.ball.owner = fwd;
      state.controlled = fwd;
      state.away[1].x = PITCH.width * 0.82;
      state.away[1].y = PITCH.height * 0.36;
    } else if (name === 'goal') {
      state.clock = 57;
      state.score.home = 1;
      hooks.onScore(state);
      state.ball.x = PITCH.width - PITCH.margin + 10;
      state.ball.y = PITCH.height / 2;
      state.ball.owner = null;
      hooks.onBanner('GOAL! ROVERS!');
    } else if (name === 'late') {
      state.half = 2;
      state.clock = 88;
      state.score.home = 2;
      state.score.away = 1;
      hooks.onScore(state);
      const mid = state.away[3];
      mid.x = PITCH.width * 0.38;
      mid.y = PITCH.height * 0.55;
      state.ball.owner = mid;
    }
    hooks.onClock(state);
    drawScene(ctx, state);
  },
};
