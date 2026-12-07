// Ball and player physics: free-ball drag and bounces, player movement
// with acceleration, soft player-player separation, trapping, and the
// goal-mouth test. Pure functions over the match state; no rendering here.
import { BALL, GOAL, PITCH, PLAYER } from './config.js';

export const pitchLeft = PITCH.x;
export const pitchRight = PITCH.x + PITCH.width;
export const pitchTop = PITCH.y;
export const pitchBottom = PITCH.y + PITCH.height;
export const pitchCentreY = PITCH.y + PITCH.height / 2;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** True when the ball is inside the goal mouth opening at either end. */
export function inGoalMouth(y) {
  return Math.abs(y - pitchCentreY) < GOAL.halfHeight;
}

/** Step the free ball: drag, wall bounces, goal detection. Returns 'home' | 'away' | null. */
export function stepBall(ball, dt) {
  const drag = Math.exp(-BALL.drag * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  // Goal lines: inside the mouth the ball flies into the net.
  if (ball.x < pitchLeft - 2) {
    if (inGoalMouth(ball.y)) return 'away'; // into the left goal: Crimson scores
    ball.x = pitchLeft - 2;
    ball.vx = Math.abs(ball.vx) * BALL.bounce;
  } else if (ball.x > pitchRight + 2) {
    if (inGoalMouth(ball.y)) return 'home'; // into the right goal: Azure scores
    ball.x = pitchRight + 2;
    ball.vx = -Math.abs(ball.vx) * BALL.bounce;
  }
  if (ball.y < pitchTop + BALL.radius) {
    ball.y = pitchTop + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  } else if (ball.y > pitchBottom - BALL.radius) {
    ball.y = pitchBottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }
  // Inside the net, slow the ball down fast so it settles in the goal.
  if (ball.x < pitchLeft - GOAL.depth || ball.x > pitchRight + GOAL.depth) {
    ball.vx *= 0.9;
    ball.vy *= 0.9;
  }
  return null;
}

/** Move a player toward a wanted velocity, with acceleration and clamping to the pitch. */
export function movePlayer(player, wantX, wantY, dt) {
  const speed = player.speed * (player.sprinting ? PLAYER.sprintMultiplier : 1);
  const tx = wantX * speed;
  const ty = wantY * speed;
  const k = Math.min(1, PLAYER.accel * dt);
  player.vx += (tx - player.vx) * k;
  player.vy += (ty - player.vy) * k;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const margin = PLAYER.radius - 2;
  player.x = clamp(player.x, pitchLeft - GOAL.depth + margin, pitchRight + GOAL.depth - margin);
  player.y = clamp(player.y, pitchTop + margin, pitchBottom - margin);
  if (Math.hypot(player.vx, player.vy) > 20) {
    player.fx = player.vx / Math.hypot(player.vx, player.vy);
    player.fy = player.vy / Math.hypot(player.vx, player.vy);
  }
}

/** Push overlapping players apart so the pack never stacks on one spot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/**
 * Try to trap the ball: a player close enough, with the ball slow enough
 * (or a keeper diving on a shot), takes possession. Returns the player or null.
 * A crisp pass or clearance is protected for a moment: only the intended
 * receiver can take it, so a pass cannot be stolen at the passer's feet.
 */
export function tryTrap(ball, players, random) {
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestD = Infinity;
  for (const player of players) {
    if (player.stun > 0) continue;
    if (ball.passTarget && ball.passTimer > 0 && player !== ball.passTarget) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    const reach = player.role === 'gk' ? PLAYER.keeperReach : PLAYER.trapRadius;
    const allowed = player.role === 'gk' ? speed < 1400 : speed < BALL.trapSpeed;
    if (d < reach && allowed && d < bestD) {
      best = player;
      bestD = d;
    }
  }
  // A keeper parries a fast shot instead of catching it clean: the
  // ball is cleared to the most open team-mate up-field, like a
  // distribution, so the rebound does not fall straight back to an
  // attacker camped in the box. With nobody open, it is booted to a wing.
  if (best && best.role === 'gk' && speed > 620) {
    let mate = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== best.team || p === best) continue;
      const upField = (p.x - best.x) * (best.team === 0 ? 1 : -1);
      if (upField < 60) continue;
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team !== best.team) nearestFoe = Math.min(nearestFoe, distance(foe.x, foe.y, p.x, p.y));
      }
      // Strongly prefer a team-mate far up-field: the clearance must
      // leave the danger area, not drop at a nearby defender's feet.
      const score = upField + Math.min(nearestFoe, 260) * 0.5;
      if (score > bestScore) {
        bestScore = score;
        mate = p;
      }
    }
    if (mate) {
      const dist = distance(best.x, best.y, mate.x, mate.y);
      const flight = dist / 640;
      kick(ball, best.x, best.y, mate.x + mate.vx * flight - best.x, mate.y + mate.vy * flight - best.y, 640);
      ball.passTarget = mate;
      ball.passTimer = 0.35;
      return { parried: best, clearedTo: mate };
    }
    const upField = best.team === 0 ? 0 : Math.PI;
    const outAngle = upField + (random() < 0.5 ? 1 : -1) * 1.1;
    ball.vx = Math.cos(outAngle) * speed * 0.8;
    ball.vy = Math.sin(outAngle) * speed * 0.8;
    ball.x += ball.vx * 0.02;
    ball.y += ball.vy * 0.02;
    return { parried: best };
  }
  return best ? { caught: best } : null;
}

/** Kick the ball from a player: direction (unit) and speed. */
export function kick(ball, fromX, fromY, dirX, dirY, speed, curve = 0) {
  const len = Math.hypot(dirX, dirY) || 1;
  ball.vx = (dirX / len) * speed;
  ball.vy = (dirY / len) * speed;
  // A little sideways bend so shots arc instead of flying dead straight.
  ball.vx += -dirY / len * curve;
  ball.vy += dirX / len * curve;
  ball.x = fromX + (dirX / len) * (PLAYER.radius + BALL.radius + 2);
  ball.y = fromY + (dirY / len) * (PLAYER.radius + BALL.radius + 2);
}
