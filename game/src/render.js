// Everything on screen: the stands and crowd, the striped pitch and its
// markings, goals and nets, players and the ball with its trail, the
// scoreboard, the banners, and the title / pause / full-time screens.
import { FIELD, GOAL, PALETTE, PITCH, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { clockText } from './match.js';
import { pitchBottom, pitchCentreY, pitchLeft, pitchRight, pitchTop } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLOURS = ['#f2c94c', '#e0483e', '#2f7fe0', '#ffffff', '#7ee081', '#ff9f43', '#c77dff', '#f4f7fa'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const ctx = canvas.getContext('2d');

  // The crowd is fixed for the page's life, so the stands look the same
  // in every screenshot: same seed, same dots.
  const crowdRandom = createRandom(20261208);
  const crowd = [];
  for (let row = 0; row < 5; row += 1) {
    for (let x = 12; x < FIELD.width - 8; x += 17) {
      crowd.push({
        x: x + crowdRandom() * 8,
        y: 12 + row * 14 + crowdRandom() * 5,
        colour: CROWD_COLOURS[Math.floor(crowdRandom() * CROWD_COLOURS.length)],
        phase: crowdRandom() * Math.PI * 2,
        top: true,
      });
      crowd.push({
        x: x + crowdRandom() * 8,
        y: FIELD.height - 66 + row * 14 + crowdRandom() * 5,
        colour: CROWD_COLOURS[Math.floor(crowdRandom() * CROWD_COLOURS.length)],
        phase: crowdRandom() * Math.PI * 2,
        top: false,
      });
    }
  }

  function drawStands(state, time) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, PITCH.y - 6);
    ctx.fillRect(0, pitchBottom + 6, FIELD.width, FIELD.height - pitchBottom - 6);
    ctx.fillStyle = PALETTE.standEdge;
    ctx.fillRect(0, PITCH.y - 6, FIELD.width, 6);
    ctx.fillRect(0, pitchBottom, FIELD.width, 6);
    const bounce = state.crowd * 7;
    for (const dot of crowd) {
      const lift = Math.abs(Math.sin(time * 5 + dot.phase)) * bounce;
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - lift, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mow stripes.
    const stripes = 12;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, pitchBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, pitchCentreY, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, pitchCentreY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : pitchRight;
      const s = side === 0 ? 1 : -1;
      ctx.strokeRect(x0, pitchCentreY - 130, s * 150, 260);
      ctx.strokeRect(x0, pitchCentreY - 74, s * 62, 148);
      // Penalty spot and arc.
      ctx.beginPath();
      ctx.arc(x0 + s * 106, pitchCentreY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x0 + s * 106, pitchCentreY, 58, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
      // Corner arcs.
      const cy = side === 0 ? PITCH.y : pitchBottom;
      void cy;
    }
    // Corner arcs (quarter circles, inside the pitch).
    const corners = [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [pitchRight, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x, pitchBottom, -Math.PI / 2, 0],
      [pitchRight, pitchBottom, Math.PI, (Math.PI * 3) / 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a1);
      ctx.stroke();
    }
    drawGoals();
  }

  function drawNet(x, y, w, h) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let gx = x + 6; gx < x + w; gx += 7) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y + 6; gy < y + h; gy += 7) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
  }

  function drawGoals() {
    // Nets stick out beyond the pitch, left and right.
    drawNet(pitchLeft - GOAL.depth, pitchCentreY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    drawNet(pitchRight, pitchCentreY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    // Corner flags.
    ctx.fillStyle = '#f2c94c';
    for (const [cx, cy] of [
      [PITCH.x, PITCH.y],
      [pitchRight, PITCH.y],
      [PITCH.x, pitchBottom],
      [pitchRight, pitchBottom],
    ]) {
      ctx.fillRect(cx - 1, cy - 18, 2, 18);
      ctx.beginPath();
      ctx.moveTo(cx + 1, cy - 18);
      ctx.lineTo(cx + 12, cy - 14);
      ctx.lineTo(cx + 1, cy - 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPlayers(state, time) {
    const controlled = state.players[state.controlled];
    for (const player of state.players) {
      const team = TEAMS[player.team];
      const jersey = player.role === 'gk' ? team.keeper : team.jersey;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(player.x + 3, player.y + 5, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring, gently pulsing.
      if (player === controlled && state.phase !== 'over') {
        const pulse = 3 + Math.sin(time * 5) * 1.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 20 + pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(player.x, player.y - 30 - pulse);
        ctx.lineTo(player.x - 6, player.y - 38 - pulse);
        ctx.lineTo(player.x + 6, player.y - 38 - pulse);
        ctx.closePath();
        ctx.fill();
      }
      // Body.
      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Facing tick, so the run direction reads at a glance.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(player.x + player.fx * 12, player.y + player.fy * 12);
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.num), player.x, player.y + 0.5);
      // Stamina bar under the controlled player.
      if (player === controlled && state.phase !== 'over') {
        const w = 34;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(player.x - w / 2, player.y + 19, w, 5);
        ctx.fillStyle = player.stamina > 30 ? '#7ee081' : '#ff9f43';
        ctx.fillRect(player.x - w / 2, player.y + 19, (w * player.stamina) / 100, 5);
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion trail: a fading line back along the path.
    if (ball.trail.length > 1 && speed > 120) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ball.trail[0].x, ball.trail[0].y);
      for (const point of ball.trail) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
    // Shadow, then the spinning ball.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 4, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.spin);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.colour;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    const w = 360;
    const h = 54;
    const x = (FIELD.width - w) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].jersey;
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(TEAMS[0].short, x + 52, y + 21);
    ctx.fillStyle = TEAMS[1].jersey;
    ctx.fillText(TEAMS[1].short, x + w - 52, y + 21);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2, y + 21);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(clockText(state), x + w / 2, y + 43);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('2:00 MATCH', x + 12, y + 43);
    ctx.textAlign = 'right';
    ctx.fillText(state.phase === 'over' ? 'FULL TIME' : '1ST HALF', x + w - 12, y + 43);
    ctx.textAlign = 'center';
  }

  function drawHud(state, ui) {
    // Bottom-left: stamina and, while charging, shot power.
    const x = 16;
    const y = FIELD.height - 52;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, x - 6, y - 18, 216, 46, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('STAMINA  (SHIFT = SPRINT)', x, y - 4);
    const player = state.players[state.controlled];
    const stamina = player ? player.stamina : 100;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y + 2, 180, 8);
    ctx.fillStyle = stamina > 30 ? '#7ee081' : '#ff9f43';
    ctx.fillRect(x, y + 2, (180 * stamina) / 100, 8);
    if (ui.charge !== null && ui.charge !== undefined) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('SHOT POWER  (HOLD K, RELEASE TO SHOOT)', x, y + 26 - 32);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(x, y + 20 - 32, 180, 8);
      ctx.fillStyle = '#ff5a4e';
      ctx.fillRect(x, y + 20 - 32, 180 * ui.charge, 8);
    }
    // Bottom-right: keys and mute state, on a dark pill so the crowd
    // behind it never swallows the text.
    const mute = ui.muted ? 'M: SOUND OFF' : 'M: SOUND ON';
    const hint = `WASD MOVE · SPACE PASS · K SHOOT · S TACKLE · TAB SWITCH · P PAUSE · R RESTART · ${mute}`;
    ctx.font = '12px system-ui, sans-serif';
    const hintW = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, FIELD.width - 16 - hintW - 12, FIELD.height - 30, hintW + 24, 22, 8);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(hint, FIELD.width - 16, FIELD.height - 14);
    ctx.textAlign = 'center';
  }

  function drawBanner(state, time) {
    if (!state.banner || state.bannerT <= 0) return;
    const isGoal = state.banner === 'GOAL!';
    const age = (isGoal ? 3.2 : 1) - state.bannerT;
    const pop = isGoal ? 1 + Math.max(0, 0.35 - age * 0.5) : 1;
    ctx.save();
    ctx.translate(FIELD.width / 2, 330);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${isGoal ? 96 : 54}px system-ui, sans-serif`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(state.banner, 0, 0);
    ctx.fillStyle = isGoal ? PALETTE.gold : PALETTE.text;
    ctx.fillText(state.banner, 0, 0);
    if (isGoal) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText('The crowd goes wild!', 0, 74);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText('The crowd goes wild!', 0, 74);
    }
    ctx.restore();
  }

  function drawOverlay(lines, titleSize = 56) {
    ctx.fillStyle = 'rgba(6, 12, 20, 0.74)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let y = 190;
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.colour;
      ctx.fillText(line.text, FIELD.width / 2, y);
      y += line.gap;
    }
    void titleSize;
  }

  function drawTitle(state, best) {
    drawOverlay([
      { text: "STRIKER'S DAWN", font: 'bold 68px system-ui, sans-serif', colour: PALETTE.text, gap: 84 },
      { text: 'A two-minute street-football shootout — Azure FC vs Crimson FC', font: '21px system-ui, sans-serif', colour: PALETTE.muted, gap: 44 },
      { text: 'WASD / ARROWS — move      SPACE / J — pass      K / L — hold to charge, release to shoot', font: '17px system-ui, sans-serif', colour: PALETTE.text, gap: 32 },
      { text: 'SHIFT — sprint (uses stamina)      S — tackle      TAB — switch player      CLICK — pass that way', font: '17px system-ui, sans-serif', colour: PALETTE.text, gap: 32 },
      { text: 'P — pause      R — restart      M — mute', font: '17px system-ui, sans-serif', colour: PALETTE.text, gap: 58 },
      { text: 'PRESS ENTER OR CLICK TO KICK OFF', font: 'bold 24px system-ui, sans-serif', colour: PALETTE.gold, gap: 40 },
      { text: best ? `Best result so far: won by ${best} goal${best === 1 ? '' : 's'}` : 'First to the final whistle wins — mind the clock.', font: '15px system-ui, sans-serif', colour: PALETTE.muted, gap: 0 },
    ]);
  }

  function drawPaused() {
    drawOverlay([
      { text: 'PAUSED', font: 'bold 56px system-ui, sans-serif', colour: PALETTE.text, gap: 64 },
      { text: 'P or ESC — resume      R — restart the match', font: '19px system-ui, sans-serif', colour: PALETTE.muted, gap: 0 },
    ]);
  }

  function drawOver(state) {
    const stats = state.stats;
    const totalPoss = stats.possSeconds[0] + stats.possSeconds[1];
    const poss0 = totalPoss > 0 ? Math.round((stats.possSeconds[0] / totalPoss) * 100) : 50;
    const winner = state.score[0] > state.score[1] ? TEAMS[0].name : state.score[1] > state.score[0] ? TEAMS[1].name : null;
    drawOverlay([
      { text: 'FULL TIME', font: 'bold 60px system-ui, sans-serif', colour: PALETTE.text, gap: 78 },
      { text: `${TEAMS[0].short}  ${state.score[0]}  –  ${state.score[1]}  ${TEAMS[1].short}`, font: 'bold 46px system-ui, sans-serif', colour: PALETTE.gold, gap: 52 },
      { text: winner ? `${winner} take the match!` : 'Dead level — a draw after two minutes.', font: '21px system-ui, sans-serif', colour: PALETTE.text, gap: 56 },
      { text: `Shots        ${stats.shots[0]}  –  ${stats.shots[1]}`, font: '19px system-ui, sans-serif', colour: PALETTE.muted, gap: 30 },
      { text: `On target    ${stats.onTarget[0]}  –  ${stats.onTarget[1]}`, font: '19px system-ui, sans-serif', colour: PALETTE.muted, gap: 30 },
      { text: `Saves        ${stats.saves[0]}  –  ${stats.saves[1]}`, font: '19px system-ui, sans-serif', colour: PALETTE.muted, gap: 30 },
      { text: `Possession   ${poss0}%  –  ${100 - poss0}%`, font: '19px system-ui, sans-serif', colour: PALETTE.muted, gap: 52 },
      { text: 'PRESS R TO PLAY AGAIN', font: 'bold 22px system-ui, sans-serif', colour: PALETTE.gold, gap: 0 },
    ]);
  }

  return {
    /** Paint one frame. `screen` is title | play | paused | over; `ui` carries the charge bar and mute flag. */
    draw(state, screen, best, ui, time) {
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#0e1a24';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawStands(state, time);
      drawPitch();
      drawPlayers(state, time);
      drawBall(state);
      drawParticles(state);
      drawScoreboard(state);
      if (screen === SCREEN_PLAY) {
        drawBanner(state, time);
        drawHud(state, ui);
      } else if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
      } else if (screen === SCREEN_PAUSED) {
        drawHud(state, ui);
        drawPaused();
      } else if (screen === SCREEN_OVER) {
        drawOver(state);
      }
    },
  };
}
