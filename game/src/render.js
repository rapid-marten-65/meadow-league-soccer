// Drawing: the striped pitch with its markings and goals, the players with
// readable kits, the ball with a height shadow, and little crowd reactions.

import { PITCH } from './config.js';

const L = PITCH.margin;
const R = PITCH.width - PITCH.margin;
const T = PITCH.margin;
const B = PITCH.height - PITCH.margin;
const MID_X = PITCH.width / 2;
const MID_Y = PITCH.height / 2;

function drawPitch(ctx, mowPhase) {
  ctx.fillStyle = '#4a8f3c';
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
  // Mowing stripes along the length of the ground.
  const stripeW = (R - L) / 10;
  for (let i = 0; i < 10; i++) {
    if ((i + mowPhase) % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(L + i * stripeW, T, stripeW, B - T);
  }
  // Crowd banks behind each goal.
  ctx.fillStyle = '#31456b';
  ctx.fillRect(0, 0, L - 14, PITCH.height);
  ctx.fillRect(R + 14, 0, L - 14, PITCH.height);
  ctx.fillStyle = '#e8b34b';
  for (let x = 4; x < L - 18; x += 9) {
    for (let y = 12; y < PITCH.height - 10; y += 13) {
      ctx.fillRect(x, y, 4, 4);
      ctx.fillRect(PITCH.width - x - 4, y, 4, 4);
    }
  }
  // Goals.
  ctx.fillStyle = '#dfe6ea';
  ctx.fillRect(L - PITCH.goalDepth, MID_Y - PITCH.goalWidth / 2, PITCH.goalDepth, PITCH.goalWidth);
  ctx.fillRect(R, MID_Y - PITCH.goalWidth / 2, PITCH.goalDepth, PITCH.goalWidth);
  ctx.strokeStyle = 'rgba(90,90,90,.5)';
  ctx.strokeRect(L - PITCH.goalDepth, MID_Y - PITCH.goalWidth / 2, PITCH.goalDepth, PITCH.goalWidth);
  ctx.strokeRect(R, MID_Y - PITCH.goalWidth / 2, PITCH.goalDepth, PITCH.goalWidth);

  ctx.strokeStyle = '#f7f5ea';
  ctx.lineWidth = 3;
  ctx.strokeRect(L, T, R - L, B - T);
  ctx.beginPath();
  ctx.moveTo(MID_X, T);
  ctx.lineTo(MID_X, B);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, PITCH.spotRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f7f5ea';
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes at both ends.
  for (const flip of [0, 1]) {
    const x0 = flip ? R - PITCH.boxDepth : L;
    ctx.strokeRect(x0, MID_Y - PITCH.boxWidth / 2, PITCH.boxDepth, PITCH.boxWidth);
    const gx = flip ? R - 44 : L;
    ctx.strokeRect(gx, MID_Y - 105, 44, 210);
    const spotX = flip ? R - 76 : L + 76;
    ctx.beginPath();
    ctx.arc(spotX, MID_Y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, p, isActive, time) {
  const bob = Math.sin(time * 10 + p.number * 1.7) * (Math.hypot(p.vx, p.vy) > 20 ? 1.6 : 0.4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + p.radius + 3, p.radius, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isActive) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob * 0.3, p.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body in kit colours.
  ctx.fillStyle = p.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(p.x + p.face * 3, p.y - 3 + bob, 6.2, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.number), p.x, p.y + 9 + bob);
}

function drawBall(ctx, ball) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, ball.radius + ball.z * 0.02, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = ball.y - ball.z * 0.35;
  ctx.fillStyle = '#fdfdf8';
  ctx.beginPath();
  ctx.arc(ball.x, y, ball.radius + ball.z * 0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22252a';
  ctx.beginPath();
  ctx.arc(ball.x - 2, y - 2, 3, 0, Math.PI * 2);
  ctx.arc(ball.x + 3.5, y + 2.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22252a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ball.x, y, ball.radius + ball.z * 0.03, 0, Math.PI * 2);
  ctx.stroke();
}

function drawConfetti(ctx, pieces) {
  for (const c of pieces) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 6, 4);
  }
}

export function drawScene(ctx, state) {
  drawPitch(ctx, state.mowPhase);
  const everyone = [...state.home, ...state.away].sort((a, b) => a.y - b.y);
  for (const p of everyone) drawPlayer(ctx, p, p === state.controlled, state.time);
  drawBall(ctx, state.ball);
  if (state.confetti.length) drawConfetti(ctx, state.confetti);
}
