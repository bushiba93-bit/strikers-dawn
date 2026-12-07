// The match itself: state, kick-off, the fixed-step update, goals,
// celebrations, full time, and the stats the end screen shows.
// Rendering lives in render.js, decisions in ai.js, physics in physics.js.
import {
  BALL,
  CELEBRATION_SECONDS,
  FORMATION,
  GOAL,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  SHOOT,
  STEP,
  TEAMS,
} from './config.js';
import {
  clamp,
  distance,
  inGoalMouth,
  kick,
  movePlayer,
  pitchBottom,
  pitchCentreY,
  pitchLeft,
  pitchRight,
  pitchTop,
  separatePlayers,
  stepBall,
  tryTrap,
} from './physics.js';
import { decidePlayer } from './ai.js';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_GOAL = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_SAVE = 8;
export const EVENT_TACKLE = 16;
export const EVENT_WHISTLE = 32;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

function makePlayer(team, slot, mirror) {
  const f = FORMATION[slot];
  const fx = mirror ? 1 - f.fx : f.fx;
  const x = PITCH.x + fx * PITCH.width;
  const y = PITCH.y + f.fy * PITCH.height;
  return {
    team,
    role: f.role,
    num: f.num,
    x,
    y,
    vx: 0,
    vy: 0,
    fx: TEAMS[team].attackDir,
    fy: 0,
    homeX: x,
    homeY: y,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    stun: 0,
    tackleCooldown: 0,
    shootCooldown: 0,
    speed: f.role === 'gk' ? PLAYER.speed * 1.18 : PLAYER.speed,
  };
}

export function createMatch(random) {
  const state = {
    random,
    phase: PHASE_KICKOFF,
    phaseT: 0,
    clock: MATCH_SECONDS,
    score: [0, 0],
    kickoffTeam: 0,
    ball: { x: PITCH.x + PITCH.width / 2, y: pitchCentreY, vx: 0, vy: 0, spin: 0, trail: [] },
    players: [],
    possessor: null,
    controlled: 4, // home forward at kick-off
    passTarget: null,
    shotInFlight: null,
    crowd: 0.3,
    particles: [],
    banner: '',
    bannerT: 0,
    stats: {
      shots: [0, 0],
      onTarget: [0, 0],
      saves: [0, 0],
      possSeconds: [0, 0],
    },
  };
  resetPositions(state);
  return state;
}

export function resetPositions(state) {
  state.players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      state.players.push(makePlayer(team, slot, team === 1));
    }
  }
  const centre = { x: PITCH.x + PITCH.width / 2, y: pitchCentreY };
  state.ball.x = centre.x;
  state.ball.y = centre.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.trail = [];
  state.possessor = state.players[state.kickoffTeam * FORMATION.length + 4];
  state.controlled = state.kickoffTeam * FORMATION.length + 4;
  state.passTarget = null;
  state.shotInFlight = null;
  state.phase = PHASE_KICKOFF;
  state.phaseT = 0;
  state.banner = 'KICK OFF';
  state.bannerT = 1;
}

/** Start a fresh match from scratch (used by "play again"). */
export function resetMatch(state) {
  state.clock = MATCH_SECONDS;
  state.score = [0, 0];
  state.kickoffTeam = 0;
  state.crowd = 0.3;
  state.particles = [];
  state.stats = { shots: [0, 0], onTarget: [0, 0], saves: [0, 0], possSeconds: [0, 0] };
  resetPositions(state);
}

/** The nearest outfield teammate to the ball (for auto-switch). */
export function nearestToBall(state, team) {
  let best = null;
  let bestD = Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.role === 'gk') continue;
    const d = distance(player.x, player.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = player;
    }
  }
  return best;
}

function switchControl(state, player) {
  if (player) state.controlled = state.players.indexOf(player);
}

function doPass(state, passer, aimX, aimY) {
  // Best team-mate: aligned with the aim, at a good distance, in space.
  let best = null;
  let bestScore = -Infinity;
  const aimLen = Math.hypot(aimX - passer.x, aimY - passer.y) || 1;
  const aimDirX = (aimX - passer.x) / aimLen;
  const aimDirY = (aimY - passer.y) / aimLen;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30 || dist > 620) continue;
    const align = (dx * aimDirX + dy * aimDirY) / dist;
    if (align < -0.25 && mate.role !== 'gk') continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(foe.x, foe.y, mate.x, mate.y));
    }
    const forward = (dx * TEAMS[passer.team].attackDir) / dist;
    const score = align * 2 + Math.min(nearestFoe, 220) / 220 + forward * 0.8 - Math.abs(dist - 260) / 700;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  // Lead the receiver: aim where they will be when the ball arrives.
  const dist = distance(passer.x, passer.y, best.x, best.y);
  const flight = dist / BALL.passSpeed;
  const tx = best.x + best.vx * flight;
  const ty = best.y + best.vy * flight;
  kick(state.ball, passer.x, passer.y, tx - passer.x, ty - passer.y, BALL.passSpeed);
  state.passTarget = best;
  state.ball.passTarget = best;
  state.ball.passTimer = 0.35;
  state.possessor = null;
  state.ball.lastTouch = passer.team;
  return true;
}

function doShoot(state, shooter, power, aimY) {
  const dir = TEAMS[shooter.team].attackDir;
  const goalX = dir === 1 ? pitchRight : pitchLeft;
  const targetY = aimY === undefined ? pitchCentreY : aimY;
  const speed = BALL.shotBase + power * BALL.shotCharge;
  const curve = (state.random() - 0.5) * 90;
  kick(state.ball, shooter.x, shooter.y, goalX - shooter.x, targetY - shooter.y, speed, curve);
  shooter.shootCooldown = 1.2;
  state.possessor = null;
  state.passTarget = null;
  state.ball.passTarget = null;
  state.ball.passTimer = 0;
  state.ball.lastTouch = shooter.team;
  state.stats.shots[shooter.team] += 1;
  // On target if the shot's line would cross the goal line inside the mouth.
  const slope = (targetY - shooter.y) / (goalX - shooter.x);
  const crossY = shooter.y + slope * (goalX - shooter.x);
  state.shotInFlight = { team: shooter.team, diveError: (state.random() - 0.5) * 140 };
  if (Math.abs(crossY - pitchCentreY) < GOAL.halfHeight) {
    state.stats.onTarget[shooter.team] += 1;
    state.shotInFlight.onTarget = true;
  }
  state.crowd = Math.min(1, state.crowd + 0.35);
  return true;
}

function doTackle(state, tackler) {
  const carrier = state.possessor;
  if (!carrier || carrier.team === tackler.team) return false;
  if (tackler.tackleCooldown > 0) return false;
  if (distance(tackler.x, tackler.y, carrier.x, carrier.y) > 34) return false;
  tackler.tackleCooldown = 1.4;
  // A tackle is a gamble: a mistimed lunge leaves the tackler on the
  // ground and the carrier keeps the ball.
  if (state.random() >= 0.55) {
    tackler.stun = 0.5;
    return false;
  }
  carrier.stun = PLAYER.stunSeconds;
  // The ball pops loose up-field, never straight at the tackler's own goal.
  const upField = tackler.team === 0 ? 0 : Math.PI;
  const angle = upField + (state.random() - 0.5) * 1.6;
  kick(state.ball, carrier.x, carrier.y, Math.cos(angle), Math.sin(angle), 300);
  state.possessor = null;
  state.passTarget = null;
  state.ball.passTarget = null;
  state.ball.passTimer = 0;
  state.ball.lastTouch = tackler.team;
  return true;
}

function spawnConfetti(state, goalX) {
  const colours = ['#f2c94c', '#ffffff', '#2f7fe0', '#e0483e', '#7ee081', '#ff9f43'];
  for (let i = 0; i < 90; i += 1) {
    state.particles.push({
      x: goalX + (state.random() - 0.5) * 60,
      y: pitchCentreY + (state.random() - 0.5) * 110,
      vx: (state.random() - 0.5) * 320,
      vy: -state.random() * 260 - 40,
      life: 1.6 + state.random(),
      maxLife: 2.6,
      size: 3 + state.random() * 5,
      colour: colours[i % colours.length],
    });
  }
}

function onGoal(state, team) {
  state.score[team] += 1;
  state.phase = PHASE_GOAL;
  state.phaseT = 0;
  state.crowd = 1;
  state.banner = 'GOAL!';
  state.bannerT = CELEBRATION_SECONDS;
  const goalX = team === 0 ? pitchRight : pitchLeft;
  spawnConfetti(state, goalX);
  state.kickoffTeam = 1 - team;
  state.possessor = null;
  state.shotInFlight = null;
  if (state.clock <= 0) state.clock = 0;
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
    p.vx *= 0.99;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateBallTrail(state) {
  const trail = state.ball.trail;
  trail.push({ x: state.ball.x, y: state.ball.y });
  if (trail.length > 12) trail.shift();
}

/**
 * One fixed step. `control` drives the human team's controlled player:
 * { dir, sprint, pass, shootPower (0..1 on release, else null), tackle,
 *   switch, click }. Returns an event bitmask for sounds and announcements.
 */
export function stepMatch(state, control, dt = STEP) {
  let events = EVENT_NONE;
  state.crowd += (0.3 - state.crowd) * dt * 0.25;
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.ball.passTimer > 0) {
    state.ball.passTimer -= dt;
    if (state.ball.passTimer <= 0) state.ball.passTarget = null;
  }
  updateParticles(state, dt);

  if (state.phase === PHASE_OVER) {
    updateBallTrail(state);
    return events;
  }

  if (state.phase === PHASE_GOAL) {
    state.phaseT += dt;
    stepBall(state.ball, dt);
    updateBallTrail(state);
    if (state.phaseT >= CELEBRATION_SECONDS) {
      if (state.clock <= 0) {
        state.phase = PHASE_OVER;
        events |= EVENT_FULLTIME;
      } else {
        resetPositions(state);
        events |= EVENT_WHISTLE;
      }
    }
    return events;
  }

  if (state.phase === PHASE_KICKOFF) {
    state.phaseT += dt;
    if (state.phaseT >= 0.9) {
      state.phase = PHASE_PLAY;
      state.banner = '';
      events |= EVENT_WHISTLE;
    }
    return events;
  }

  // ---- PHASE_PLAY ----
  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = PHASE_OVER;
    state.banner = 'FULL TIME';
    state.bannerT = 99;
    return events | EVENT_FULLTIME;
  }

  const ball = state.ball;
  const controlled = state.players[state.controlled];

  // Possession clock.
  if (state.possessor) state.stats.possSeconds[state.possessor.team] += dt;

  // --- Move every player ---
  for (const player of state.players) {
    if (player.stun > 0) player.stun -= dt;
    if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
    if (player.shootCooldown > 0) player.shootCooldown -= dt;
    if (player.stun > 0) {
      movePlayer(player, 0, 0, dt);
      continue;
    }
    if (player === controlled) {
      const dir = control?.dir ?? { x: 0, y: 0 };
      player.sprinting = !!control?.sprint && player.stamina > 12;
      movePlayer(player, dir.x, dir.y, dt);
    } else {
      const decision = decidePlayer(state, player, dt);
      player.sprinting = decision.sprint && player.stamina > 12;
      movePlayer(player, decision.x, decision.y, dt);
      if (decision.pass) doPass(state, player, decision.passX, decision.passY);
      if (decision.shoot) doShoot(state, player, decision.shootPower, decision.shootY);
      if (decision.tackle) {
        if (doTackle(state, player)) events |= EVENT_TACKLE;
      }
    }
    // Stamina: sprinting drains, everything else restores.
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }

  // --- Human player's actions ---
  if (controlled && state.possessor === controlled) {
    if (control?.pass) {
      const aim = control.click
        ? control.click
        : { x: controlled.x + (control.dir.x || TEAMS[0].attackDir), y: controlled.y + control.dir.y };
      if (doPass(state, controlled, aim.x, aim.y)) events |= EVENT_KICK;
    }
    if (control?.shootPower !== null && control?.shootPower !== undefined && controlled.shootCooldown <= 0) {
      const aimY = pitchCentreY + clamp(control.dir.y, -1, 1) * GOAL.halfHeight * 0.75;
      if (doShoot(state, controlled, control.shootPower, aimY)) events |= EVENT_KICK;
    }
  }
  if (control?.tackle && controlled) {
    if (doTackle(state, controlled)) events |= EVENT_TACKLE;
  }
  if (control?.switch && controlled) {
    const next = nearestToBall(state, 0);
    if (next && next !== controlled) switchControl(state, next);
  }
  // Mouse click without the ball: pass toward the clicked point's team-mate.
  if (control?.click && state.possessor === controlled) {
    if (doPass(state, controlled, control.click.x, control.click.y)) events |= EVENT_KICK;
  }

  // Auto-switch: when the other team wins the ball, control jumps to the
  // home player nearest the ball so the player is never stranded.
  if (state.possessor && state.possessor.team === 1) {
    const near = nearestToBall(state, 0);
    if (near && near !== controlled) switchControl(state, near);
  }

  // --- Ball ---
  if (state.possessor) {
    const p = state.possessor;
    ball.x = p.x + p.fx * (PLAYER.radius + BALL.radius + 1);
    ball.y = p.y + p.fy * (PLAYER.radius + BALL.radius + 1);
    ball.vx = p.vx;
    ball.vy = p.vy;
    ball.spin += Math.hypot(p.vx, p.vy) * dt * 0.01;
  } else {
    const goalTeam = stepBall(ball, dt);
    if (goalTeam) {
      onGoal(state, goalTeam === 'home' ? 0 : 1);
      updateBallTrail(state);
      return events | EVENT_GOAL;
    }
    const trap = tryTrap(ball, state.players, state.random);
    if (trap?.caught) {
      state.possessor = trap.caught;
      state.passTarget = null;
      state.ball.passTarget = null;
      state.ball.passTimer = 0;
      // A keeper smothering a shot counts as a save.
      if (trap.caught.role === 'gk' && state.shotInFlight) {
        state.stats.saves[trap.caught.team] += 1;
      }
      state.shotInFlight = null;
      ball.vx = 0;
      ball.vy = 0;
      if (trap.caught.team === 0) {
        // The human team just won the ball: hand control to the carrier.
        switchControl(state, trap.caught);
      }
    } else if (trap?.parried) {
      state.stats.saves[trap.parried.team] += 1;
      state.shotInFlight = null;
      if (trap.clearedTo) state.passTarget = trap.clearedTo;
      events |= EVENT_SAVE;
    }
  }
  separatePlayers(state.players);
  updateBallTrail(state);
  return events;
}

/** Clock as "MM:SS" for the scoreboard. */
export function clockText(state) {
  const total = Math.max(0, Math.ceil(state.clock));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
