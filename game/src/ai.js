// Team-mate support runs, opponent pressing and marking, keeper dives and
// the AI's attacking build-up. Every non-controlled player asks this once
// per step; it returns a movement direction and at most one action.
import { GOAL, PITCH, PLAYER } from './config.js';
import { clamp, distance, pitchBottom, pitchCentreY, pitchLeft, pitchRight, pitchTop } from './physics.js';

function unit(dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}

function toward(player, x, y, sprint = false) {
  const d = unit(x - player.x, y - player.y);
  return { x: d.x, y: d.y, sprint };
}

function idle() {
  return { x: 0, y: 0, sprint: false };
}

/** Where the ball will be in `seconds`, for interceptions. */
function interceptPoint(ball, seconds) {
  return { x: ball.x + ball.vx * seconds, y: ball.y + ball.vy * seconds };
}

function nearestFoe(state, player) {
  let best = null;
  let bestD = Infinity;
  for (const foe of state.players) {
    if (foe.team === player.team) continue;
    const d = distance(foe.x, foe.y, player.x, player.y);
    if (d < bestD) {
      bestD = d;
      best = foe;
    }
  }
  return { foe: best, dist: bestD };
}

function mostOpenMate(state, player) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'gk') continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(foe.x, foe.y, mate.x, mate.y));
    }
    const forward = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
    const score = Math.min(nearestFoe, 260) + forward * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function keeperDecision(state, player) {
  const ball = state.ball;
  const ownGoalX = player.team === 0 ? pitchLeft : pitchRight;
  const dir = player.team === 0 ? 1 : -1; // stand just inside the pitch
  const guardX = ownGoalX + dir * 22;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingHere = (dir === 1 && ball.vx < -80) || (dir === -1 && ball.vx > 80);
  const ballClose = Math.abs(ball.x - ownGoalX) < 340;
  if (headingHere && ballClose && ballSpeed > 260) {
    // Dive: race the ball to where it crosses the goal line. Keepers
    // guess: the read error is drawn once per shot, so a well-placed
    // shot can beat them to the corner.
    const t = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
    const readError = state.shotInFlight ? state.shotInFlight.diveError : 0;
    const crossY = clamp(ball.y + ball.vy * t, pitchTop + 20, pitchBottom - 20) + readError;
    // A dive is a commitment, not a sprint: the keeper cannot cover the
    // whole mouth in the time a shot takes to arrive.
    const d = toward(player, guardX, crossY, false);
    return { ...d, sprint: false };
  }
  // Shuffle along the line, tracking the ball but never straying far.
  const targetY = clamp(
    pitchCentreY + (ball.y - pitchCentreY) * 0.55,
    pitchCentreY - 78,
    pitchCentreY + 78,
  );
  return toward(player, guardX, targetY);
}

function carrierDecision(state, player) {
  const ball = state.ball;
  const dir = player.team === 0 ? 1 : -1;
  const goalX = dir === 1 ? pitchRight : pitchLeft;
  const goalDist = Math.abs(goalX - player.x);
  const { foe, dist: foeDist } = nearestFoe(state, player);

  // Close to goal with a sight of it: shoot, aiming for the far corner.
  // Shots from distance need space; a crowded carrier lays it off instead.
  // A short cool-down after every shot stops machine-gun rebounds.
  if (player.shootCooldown <= 0 && goalDist < 240 && Math.abs(player.y - pitchCentreY) < 170 && (foeDist > 55 || goalDist < 170)) {
    const power = clamp(1 - goalDist / 420, 0.45, 1);
    const farCorner = pitchCentreY + (player.y < pitchCentreY ? 1 : -1) * GOAL.halfHeight * 0.55;
    const aimError = (state.random() - 0.5) * 44;
    return { x: 0, y: 0, sprint: false, shoot: true, shootPower: power, shootY: farCorner + aimError };
  }
  // A defender breathing down the neck: lay it off to the open team-mate.
  if (foe && foeDist < 38) {
    const mate = mostOpenMate(state, player);
    if (mate) return { x: 0, y: 0, sprint: false, pass: true, passX: mate.x, passY: mate.y };
  }
  // Dribble at the goal, steering around the nearest defender.
  let tx = goalX;
  let ty = pitchCentreY + (player.y - pitchCentreY) * 0.35;
  if (foe && foeDist < 130) {
    const away = unit(player.x - foe.x, player.y - foe.y);
    tx = player.x + dir * 120 + away.x * 90;
    ty = player.y + away.y * 90;
  }
  const d = toward(player, tx, ty, foeDist < 120);
  return { ...d, sprint: foeDist < 120 };
}

function supportDecision(state, player) {
  const ball = state.ball;
  // The intended receiver runs onto the pass.
  if (state.passTarget === player && !state.possessor) {
    const t = clamp(distance(player.x, player.y, ball.x, ball.y) / 520, 0, 0.6);
    const p = interceptPoint(ball, t);
    return { ...toward(player, p.x, p.y, true), sprint: true };
  }
  const dir = player.team === 0 ? 1 : -1;
  // Spread out ahead of the ball, keeping a lane open for the carrier.
  const lane = (player.num % 2 === 0 ? -1 : 1) * 130;
  const tx = clamp(ball.x + dir * 190, pitchLeft + 60, pitchRight - 60);
  const ty = clamp(ball.y + lane, pitchTop + 50, pitchBottom - 50);
  // Drift back toward the home shape when the ball is far behind.
  const hx = player.homeX + (ball.x - player.homeX) * 0.35;
  const hy = player.homeY + (ball.y - player.homeY) * 0.35;
  const targetX = Math.abs(tx - player.x) < 40 ? hx : tx;
  const targetY = Math.abs(tx - player.x) < 40 ? hy : ty;
  if (distance(player.x, player.y, targetX, targetY) < 24) return idle();
  return toward(player, targetX, targetY);
}

function defendDecision(state, player) {
  const ball = state.ball;
  const carrier = state.possessor;
  // The nearest outfielder presses the carrier; the rest drop goalside.
  // One presser, not a pack, so the carrier can actually build an attack.
  const pressers = state.players
    .filter((p) => p.team === player.team && p.role !== 'gk')
    .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
  const pressing = pressers[0] === player;
  if (carrier && pressing) {
    const t = 0.25;
    const p = interceptPoint(ball, t);
    const dist = distance(player.x, player.y, carrier.x, carrier.y);
    const d = toward(player, p.x, p.y, dist < 160);
    const close = dist < 36;
    return { ...d, sprint: dist < 160, tackle: close };
  }
  if (!carrier) {
    // Loose ball: the nearest player chases it.
    if (pressers[0] === player) {
      const t = clamp(distance(player.x, player.y, ball.x, ball.y) / 420, 0, 0.5);
      const p = interceptPoint(ball, t);
      return { ...toward(player, p.x, p.y, true), sprint: true };
    }
  }
  // Fall back between the ball and our own goal, near the home shape.
  const dir = player.team === 0 ? 1 : -1;
  const ownGoalX = player.team === 0 ? pitchLeft : pitchRight;
  const tx = clamp(player.homeX + (ball.x - player.homeX) * 0.55, pitchLeft + 40, pitchRight - 40);
  const ty = clamp(player.homeY + (ball.y - player.homeY) * 0.55, pitchTop + 40, pitchBottom - 40);
  const goalSideX = tx + dir * -30;
  if (distance(player.x, player.y, goalSideX, ty) < 20) return idle();
  return toward(player, goalSideX, ty);
}

/**
 * Decide one AI player's move for this step. The controlled player is
 * driven by the keyboard instead, but the screenshot autopilot calls this
 * for them too, so the same football is played either way.
 */
export function decidePlayer(state, player, dt) {
  void dt;
  if (player.role === 'gk') {
    // A keeper who has just caught the ball distributes it at once.
    if (state.possessor === player) {
      const mate = mostOpenMate(state, player);
      if (mate) return { x: 0, y: 0, sprint: false, pass: true, passX: mate.x, passY: mate.y };
    }
    return keeperDecision(state, player);
  }
  const carrier = state.possessor;
  if (carrier && carrier.team === player.team) {
    if (carrier === player) return carrierDecision(state, player);
    return supportDecision(state, player);
  }
  return defendDecision(state, player);
}
