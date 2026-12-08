// Meadow League Soccer — the boot and the loop. Wires the page to the match:
// the fixed-step simulation, the human's keys and mouse, the scoreboard HUD,
// the pause and mute keys, and the staged scenes behind ?shot= that the
// screenshots in screenshots/ were taken with.
import { MATCH_LENGTHS, STEP } from './config.js';
import { SoundEngine } from './audio.js';
import { Input } from './input.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';

const params = new URLSearchParams(window.location.search);
const seed = params.has('seed') ? Number(params.get('seed')) || 1 : undefined;

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new SoundEngine();
const match = new Match(seed);
match.sound = sound;
match.titleLengthIndex = 1;

const input = new Input(canvas);
const hud = {
  score: document.getElementById('score'),
  clock: document.getElementById('match-clock'),
  phase: document.getElementById('phase-label'),
};

let paused = false;
let lastHudText = '';

/** The pointer, in world metres, for aiming and for running to a click. */
function updatePointer() {
  const world = renderer.screenToWorld(input.mouse.x, input.mouse.y);
  match.pointer.x = world.x;
  match.pointer.y = world.y;
  match.pointer.inside = input.mouse.inside;
  match.pointer.down = input.mouse.down;
}

/** Keys that work outside the match's own controls: start, lengths, pause, mute. */
function handleMetaKeys() {
  if (input.wasPressed('mute')) {
    sound.ensure();
    sound.toggleMute();
  }
  if (match.phase === PHASE.TITLE) {
    for (let i = 0; i < MATCH_LENGTHS.length; i += 1) {
      if (input.held.has(`Digit${i + 1}`) && input.edges.has(`Digit${i + 1}`)) match.titleLengthIndex = i;
    }
    if (input.wasPressed('confirm') || input.mouse.clicked) {
      sound.ensure();
      sound.click();
      match.startMatch(MATCH_LENGTHS[match.titleLengthIndex]);
    }
    return;
  }
  if (match.phase === PHASE.FULLTIME && input.wasPressed('confirm')) {
    sound.ensure();
    match.phase = PHASE.TITLE;
    return;
  }
  if (input.wasPressed('pause') && (match.phase === PHASE.PLAY || match.phase === PHASE.KICKOFF)) {
    paused = !paused;
  }
}

/** Refresh the scoreboard bar when anything it shows has changed. */
function updateHud() {
  const phaseText = {
    [PHASE.TITLE]: 'MEADOW CUP — TITLE',
    [PHASE.KICKOFF]: 'KICK OFF',
    [PHASE.PLAY]: 'LIVE',
    [PHASE.GOAL]: 'GOAL!',
    [PHASE.SETPIECE]: match.notice || 'RESTART',
    [PHASE.FULLTIME]: 'FULL TIME',
  }[match.phase];
  const text = `${match.scoreLine()}|${match.clockText()}|${phaseText}`;
  if (text === lastHudText) return;
  lastHudText = text;
  hud.score.textContent = match.scoreLine();
  hud.clock.textContent = match.clockText();
  hud.phase.textContent = phaseText;
  document.getElementById('status').textContent = `${match.scoreLine()}, ${match.clockText()}, ${phaseText}`;
}

/** The staged scenes for screenshots: real play, driven by the brain, from a seed. */
function stageShot(name) {
  match.autopilot = true;
  if (name === 'play') {
    match.startMatch(120);
    stepSeconds(38);
    let guard = 0;
    while (match.phase !== PHASE.PLAY && guard < 900) { match.update(STEP, null); guard += 1; }
  } else if (name === 'goal') {
    // Replay seeded matches until one produces a goal, then sit in its celebration.
    for (const offset of [0, 101, 202, 303, 404]) {
      const attempt = new Match((seed ?? 1) + offset);
      attempt.autopilot = true;
      attempt.startMatch(120);
      let guard = 0;
      while (attempt.phase !== PHASE.GOAL && guard < 60 * 180) { attempt.update(STEP, null); guard += 1; }
      if (attempt.phase !== PHASE.GOAL) continue;
      for (let i = 0; i < 26; i += 1) attempt.update(STEP, null);
      Object.assign(match, attempt);
      match.sound = sound;
      break;
    }
  } else if (name === 'end') {
    match.startMatch(45);
    let guard = 0;
    while (match.phase !== PHASE.FULLTIME && guard < 60 * 120) { match.update(STEP, null); guard += 1; }
  } else {
    match.startMatch(120); // 'start': the kickoff scene, teams lined up
  }
}

function stepSeconds(seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) match.update(STEP, null);
}

const shotName = params.get('shot');
if (shotName !== null) stageShot(shotName);

// A handle for the smoke tests (and only for them): the running match itself.
window.__meadow = { match, renderer, sound };

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - lastTime) / 1000;
  lastTime = now;
  if (elapsed > 0.25) elapsed = 0.25;
  updatePointer();
  if (shotName === null) {
    handleMetaKeys();
    if (!paused) {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        match.update(STEP, input);
        accumulator -= STEP;
        steps += 1;
      }
      if (steps === 5) accumulator = 0;
    }
  }
  renderer.draw(match, now);
  if (paused) drawPaused();
  updateHud();
  input.endFrame();
}

/** A plain PAUSED stamp over the frozen scene. */
function drawPaused() {
  const ctx = renderer.ctx;
  ctx.fillStyle = 'rgba(13, 16, 21, 0.5)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f2f5f7';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
}

requestAnimationFrame(frame);
