// The renderer: everything the eye sees, drawn on one canvas in world metres.
// A stadium bowl of speckled crowd around a striped pitch, two goals with
// nets, fourteen footballers with numbers on their backs, a ball that lifts
// off its shadow, and the panels and banners the match calls for.
import { BALL, MATCH_LENGTHS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { PHASE } from './match.js';
import { makeRng } from './random.js';

/** The world window the camera shows: the pitch plus the bowl around it. */
const VIEW = { x: -9.5, y: -7, width: 119, height: 76 };

const CROWD_COLOURS = ['#c8b8a2', '#7d8aa0', '#a05a5a', '#5a7da0', '#8a9a6a', '#d9d3c5', '#6a5a7d', '#b0894f'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    this.offsetX = (canvas.width - VIEW.width * this.scale) / 2 - VIEW.x * this.scale;
    this.offsetY = (canvas.height - VIEW.height * this.scale) / 2 - VIEW.y * this.scale;
    this.crowd = this.makeCrowd();
  }

  /** Scatter the crowd once: dots in the bowl, denser with home colours near the ends. */
  makeCrowd() {
    const rng = makeRng(20261207);
    const dots = [];
    for (let i = 0; i < 2600; i += 1) {
      const x = VIEW.x + rng() * VIEW.width;
      const y = VIEW.y + rng() * VIEW.height;
      const onPitch = x > -6.4 && x < PITCH.length + 6.4 && y > -4.6 && y < PITCH.width + 4.6;
      if (onPitch) continue;
      const colour = rng() < 0.16
        ? (x < PITCH.length / 2 ? TEAMS[0].shirt : TEAMS[1].shirt)
        : CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)];
      dots.push({ x, y, colour, phase: rng() * Math.PI * 2, size: 0.32 + rng() * 0.3 });
    }
    return dots;
  }

  /** World metres to canvas pixels. */
  px(x) { return this.offsetX + x * this.scale; }
  py(y) { return this.offsetY + y * this.scale; }

  /** Canvas pixels (CSS pixels in the element) back to world metres, for the mouse. */
  screenToWorld(cssX, cssY) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = (cssX / rect.width) * this.canvas.width;
    const cy = (cssY / rect.height) * this.canvas.height;
    return { x: (cx - this.offsetX) / this.scale, y: (cy - this.offsetY) / this.scale };
  }

  /** Draw the whole scene for this frame. */
  draw(match, time) {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawCrowd(match, time);
    this.drawPitch();
    this.drawGoals();
    this.drawBallShadow(match.ball);
    const ordered = [...match.players].sort((a, b) => a.y - b.y);
    for (const player of ordered) this.drawPlayer(match, player, time);
    this.drawBall(match.ball);
    this.drawParticles(match);
    this.drawOverlays(match, time);
  }

  /** The bowl: stepped rows and a crowd that bounces when the ground shakes. */
  drawCrowd(match, time) {
    const ctx = this.ctx;
    ctx.fillStyle = PALETTE.standStep;
    for (let row = 0; row < 5; row += 1) {
      ctx.fillRect(0, row * 26 + 6, this.canvas.width, 3);
      ctx.fillRect(0, this.canvas.height - row * 26 - 9, this.canvas.width, 3);
    }
    let excitement = 0.12;
    if (match.phase === PHASE.GOAL) excitement = 1;
    else if (match.phase === PHASE.FULLTIME) excitement = 0.55;
    else if (match.ball.owner !== null && Math.abs(match.ball.x - 50) > 34) excitement = 0.3;
    for (const dot of this.crowd) {
      const bounce = Math.abs(Math.sin(time * 0.006 + dot.phase)) * excitement * 0.5;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(this.px(dot.x), this.py(dot.y - bounce), dot.size * this.scale * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Apron, mowing stripes and every painted line of the pitch. */
  drawPitch() {
    const ctx = this.ctx;
    const left = -6.4;
    const top = -4.6;
    ctx.fillStyle = PALETTE.grassApron;
    ctx.fillRect(this.px(left), this.py(top), (PITCH.length + 12.8) * this.scale, (PITCH.width + 9.2) * this.scale);
    const bands = 14;
    for (let i = 0; i < bands; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      const x0 = (PITCH.length / bands) * i;
      ctx.fillRect(this.px(x0), this.py(0), (PITCH.length / bands) * this.scale + 1, PITCH.width * this.scale);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = Math.max(1.4, 0.16 * this.scale);
    ctx.strokeRect(this.px(0), this.py(0), PITCH.length * this.scale, PITCH.width * this.scale);
    // Halfway line and centre circle.
    line(ctx, this.px(PITCH.length / 2), this.py(0), this.px(PITCH.length / 2), this.py(PITCH.width));
    circle(ctx, this.px(PITCH.length / 2), this.py(PITCH.width / 2), PITCH.centreCircle * this.scale, false);
    dot(ctx, this.px(PITCH.length / 2), this.py(PITCH.width / 2), 0.28 * this.scale);
    // Boxes at both ends.
    this.drawBoxes(0, 1);
    this.drawBoxes(PITCH.length, -1);
    // Corner arcs.
    for (const [cx, cy, a0] of [[0, 0, 0], [PITCH.length, 0, Math.PI / 2], [PITCH.length, PITCH.width, Math.PI], [0, PITCH.width, -Math.PI / 2]]) {
      ctx.beginPath();
      ctx.arc(this.px(cx), this.py(cy), PITCH.cornerArc * this.scale, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  /** The penalty and six-yard boxes in front of the goal at goalX, facing `dir`. */
  drawBoxes(goalX, dir) {
    const ctx = this.ctx;
    const centreY = PITCH.width / 2;
    const box = (depth, width) => {
      ctx.strokeRect(
        this.px(dir > 0 ? goalX : goalX - depth),
        this.py(centreY - width / 2),
        depth * this.scale,
        width * this.scale,
      );
    };
    box(PITCH.penaltyBoxDepth, PITCH.penaltyBoxWidth);
    box(PITCH.sixYardDepth, PITCH.sixYardWidth);
    dot(ctx, this.px(goalX + dir * PITCH.penaltySpot), this.py(centreY), 0.24 * this.scale);
    ctx.beginPath();
    ctx.arc(this.px(goalX + dir * PITCH.penaltySpot), this.py(centreY), PITCH.centreCircle * this.scale, dir > 0 ? -0.93 : Math.PI - 0.93, dir > 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }

  /** Both goals: white posts and a net that reaches behind the line. */
  drawGoals() {
    const centreY = PITCH.width / 2;
    const half = PITCH.goalMouth / 2;
    this.drawOneGoal(0, -1, centreY, half);
    this.drawOneGoal(PITCH.length, 1, centreY, half);
  }

  drawOneGoal(goalX, outDir, centreY, half) {
    const ctx = this.ctx;
    const backX = goalX + outDir * PITCH.goalDepth;
    // Net: a pale box with a mesh of faint lines.
    ctx.fillStyle = 'rgba(240, 244, 248, 0.20)';
    ctx.fillRect(this.px(Math.min(goalX, backX)), this.py(centreY - half), Math.abs(backX - goalX) * this.scale, PITCH.goalMouth * this.scale);
    ctx.strokeStyle = 'rgba(240, 244, 248, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const y = centreY - half + (PITCH.goalMouth / 4) * i;
      line(ctx, this.px(goalX), this.py(y), this.px(backX), this.py(y));
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 0.22 * this.scale);
    line(ctx, this.px(goalX), this.py(centreY - half), this.px(backX), this.py(centreY - half));
    line(ctx, this.px(goalX), this.py(centreY + half), this.px(backX), this.py(centreY + half));
    line(ctx, this.px(backX), this.py(centreY - half), this.px(backX), this.py(centreY + half));
    // Posts.
    ctx.fillStyle = '#ffffff';
    for (const y of [centreY - half, centreY + half]) {
      ctx.beginPath();
      ctx.arc(this.px(goalX), this.py(y), 0.30 * this.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** One footballer: shadow, legs, kit, head, number, and his markers. */
  drawPlayer(match, player, time) {
    const ctx = this.ctx;
    const team = TEAMS[player.team];
    const r = PLAYER.radius * this.scale;
    let cx = this.px(player.x);
    let cy = this.py(player.y);
    // The scorer's team hops through the celebration.
    if (match.phase === PHASE.GOAL && match.lastGoal !== null && player.team === match.lastGoal.team) {
      cy -= Math.abs(Math.sin(time * 0.012 + player.number)) * r * 0.45;
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(this.px(player.x), this.py(player.y) + r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs, swinging as he runs.
    const swing = Math.sin(player.runPhase) * r * 0.5 * Math.min(1, player.speed() / 6);
    ctx.fillStyle = team.shorts;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(player.facing + Math.PI / 2) * side * r * 0.4 + Math.cos(player.facing) * swing * side, cy + r * 0.55 + Math.sin(player.facing) * swing * side, r * 0.30, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Body: the keeper wears amber; everyone else his club's shirt.
    const diving = player.diveTimer > 0;
    ctx.fillStyle = player.role === 'GK' ? '#f0a51f' : team.shirt;
    ctx.beginPath();
    if (diving) ctx.ellipse(cx, cy, r * 0.8, r * 1.45, 0, 0, Math.PI * 2);
    else ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = player.role === 'GK' ? '#8a5d00' : team.shirtAlt;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Head.
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(player.facing) * r * 0.34, cy + Math.sin(player.facing) * r * 0.34, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.hair;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(player.facing) * r * 0.26, cy + Math.sin(player.facing) * r * 0.26, r * 0.40, player.facing + Math.PI * 0.6, player.facing + Math.PI * 1.9);
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(r * 0.95)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), cx, cy + 1);
    // The human's man: a gold ring, a bobbing arrow, his stamina and any shot charge.
    if (!match.autopilot && player === match.activePlayer && (match.phase === PHASE.PLAY || match.phase === PHASE.KICKOFF)) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(time * 0.008) * 2.5;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 13 + bob);
      ctx.lineTo(cx - 5, cy - r - 20 + bob);
      ctx.lineTo(cx + 5, cy - r - 20 + bob);
      ctx.closePath();
      ctx.fill();
      // Stamina sliver under his boots.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(cx - r, cy + r + 4, r * 2, 3.4);
      ctx.fillStyle = player.stamina > 0.3 ? '#57d977' : '#e5534b';
      ctx.fillRect(cx - r, cy + r + 4, r * 2 * player.stamina, 3.4);
      if (match.charging) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(cx - r * 1.2, cy - r - 30, r * 2.4, 6);
        ctx.fillStyle = match.charge > 0.75 ? '#e5534b' : PALETTE.gold;
        ctx.fillRect(cx - r * 1.2, cy - r - 30, r * 2.4 * match.charge, 6);
      }
    }
  }

  /** The ball's ground shadow, drawn before the players so it sits under feet. */
  drawBallShadow(ball) {
    const ctx = this.ctx;
    const shrink = Math.max(0.4, 1 - ball.z * 0.10);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.30 * shrink})`;
    ctx.beginPath();
    ctx.ellipse(this.px(ball.x), this.py(ball.y) + 2, BALL.radius * this.scale * shrink, BALL.radius * this.scale * 0.45 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The ball itself, lifted off the turf by its height and patterned to read at speed. */
  drawBall(ball) {
    const ctx = this.ctx;
    const r = BALL.radius * this.scale * (1 + ball.z * 0.045);
    const cx = this.px(ball.x);
    const cy = this.py(ball.y) - ball.z * this.scale * 0.55;
    ctx.fillStyle = '#f7f7f2';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#30343c';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#30343c';
    for (let i = 0; i < 5; i += 1) {
      const angle = ball.spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * r * 0.58, cy + Math.sin(angle) * r * 0.58, r * 0.20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Goal confetti. */
  drawParticles(match) {
    const ctx = this.ctx;
    for (const p of match.particles) {
      ctx.save();
      ctx.translate(this.px(p.x), this.py(p.y));
      ctx.rotate(p.spin);
      ctx.fillStyle = p.colour;
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillRect(-2.4, -1.4, 4.8, 2.8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Panels and banners over the scene, by phase. */
  drawOverlays(match, time) {
    const ctx = this.ctx;
    if (match.phase === PHASE.TITLE) this.drawTitle(match);
    else if (match.phase === PHASE.GOAL && match.lastGoal !== null) this.drawGoalBanner(match);
    else if (match.phase === PHASE.FULLTIME) this.drawFulltime(match);
    else if (match.phase === PHASE.KICKOFF) {
      this.centreLabel(`${TEAMS[match.kickoffTeam].name} to kick off`, 'the whistle is coming…', 'rgba(20, 24, 31, 0.55)');
    }
    if (match.noticeTimer > 0 && match.phase === PHASE.SETPIECE) {
      this.centreLabel(match.notice, '', 'rgba(20, 24, 31, 0.45)');
    }
    void time;
  }

  /** A centred translucent panel label. */
  centreLabel(title, sub, backdrop) {
    const ctx = this.ctx;
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height * 0.30;
    ctx.fillStyle = backdrop;
    roundRect(ctx, cx - 240, cy - 40, 480, sub === '' ? 64 : 84, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, cx, cy - (sub === '' ? 8 : 16));
    if (sub !== '') {
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(sub, cx, cy + 18);
    }
  }

  /** The GOAL banner: scorer's colours, the new score, the noise. */
  drawGoalBanner(match) {
    const ctx = this.ctx;
    const team = TEAMS[match.lastGoal.team];
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height * 0.34;
    ctx.fillStyle = 'rgba(16, 19, 25, 0.72)';
    roundRect(ctx, cx - 300, cy - 78, 600, 156, 16);
    ctx.fill();
    ctx.strokeStyle = team.shirt;
    ctx.lineWidth = 3;
    roundRect(ctx, cx - 300, cy - 78, 600, 156, 16);
    ctx.stroke();
    ctx.fillStyle = team.shirt;
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', cx, cy - 28);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(`${team.name}  ${match.score[0]} — ${match.score[1]}  ${TEAMS[1 - match.lastGoal.team].name}`, cx, cy + 30);
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(match.lastGoal.number > 0 ? `scored by No. ${match.lastGoal.number}` : 'into the net', cx, cy + 58);
  }

  /** The title screen: the clubs, the controls, the match length, the way in. */
  drawTitle(match) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = 'rgba(13, 16, 21, 0.66)';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText('MEADOW LEAGUE SOCCER', cx, 120);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 27px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name}  vs  ${TEAMS[1].name}`, cx, 172);
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Seven-a-side, one pitch, winner takes the Meadow Cup.', cx, 204);
    const lines = [
      'Move  —  Arrow keys or WASD, or hold the mouse on the pitch',
      'Pass / tackle  —  J        Shoot (hold to charge) / slide  —  K',
      'Sprint  —  Shift        Switch player  —  Q        Pause  —  P        Sound  —  M',
    ];
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    lines.forEach((text, i) => ctx.fillText(text, cx, 268 + i * 28));
    // Match length choices; the picked one is lit.
    ctx.font = '700 18px system-ui, sans-serif';
    MATCH_LENGTHS.forEach((seconds, i) => {
      const label = `${seconds / 60} min`;
      const x = cx + (i - 1) * 130;
      const picked = match.titleLengthIndex === i;
      ctx.fillStyle = picked ? PALETTE.gold : 'rgba(255,255,255,0.10)';
      roundRect(ctx, x - 52, 386, 104, 38, 9);
      ctx.fill();
      ctx.fillStyle = picked ? '#191d24' : PALETTE.text;
      ctx.fillText(label, x, 406);
    });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillText('press 1, 2 or 3 — or click — to choose the match length', cx, 448);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click the pitch to kick off', cx, 512);
  }

  /** The final whistle screen: the result, the shots, the way back in. */
  drawFulltime(match) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = 'rgba(13, 16, 21, 0.62)';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText('FULL TIME', cx, 208);
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`${match.score[0]} — ${match.score[1]}`, cx, 292);
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    const verdict = match.score[0] > match.score[1]
      ? `${TEAMS[0].name} win the Meadow Cup!`
      : match.score[1] > match.score[0]
        ? `${TEAMS[1].name} win the Meadow Cup!`
        : 'Honours even — a draw at the Meadow.';
    ctx.fillText(verdict, cx, 352);
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Shots:  ${TEAMS[0].short} ${match.shots[0]}  ·  ${TEAMS[1].short} ${match.shots[1]}`, cx, 392);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', cx, 452);
  }
}

/** A straight line between two points. */
function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** A circle outline. */
function circle(ctx, x, y, r, filled) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (filled) ctx.fill();
  else ctx.stroke();
}

/** A filled dot, for spots on the paint. */
function dot(ctx, x, y, r) {
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A rounded rectangle path (filled or stroked by the caller). */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
