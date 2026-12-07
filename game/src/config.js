// Striker's Dawn — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** The pitch rectangle, inside the stands. */
export const PITCH = { x: 96, y: 92, width: 1088, height: 536 };
/** Goal mouth: height of the opening, and how deep the net sticks out. */
export const GOAL = { halfHeight: 56, depth: 26 };

export const BALL = {
  radius: 8,
  /** Free ball drag, per second. */
  drag: 1.1,
  /** Wall bounce restitution. */
  bounce: 0.55,
  /** How fast a ball must be moving to be "loose" and hard to trap. */
  trapSpeed: 560,
  /** Pass speed and shot speed (shot adds charge on top). */
  passSpeed: 520,
  shotBase: 560,
  shotCharge: 520,
};

export const PLAYER = {
  radius: 14,
  /** Outfield walk/run speed; sprint multiplies it. */
  speed: 215,
  sprintMultiplier: 1.42,
  /** Acceleration toward the wanted velocity, per second. */
  accel: 14,
  /** Stamina: 100 at kick-off, sprint drains, rest restores. */
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 13,
  /** Seconds a tackled player is staggered. */
  stunSeconds: 0.35,
  /** How close the ball must be to be trapped. */
  trapRadius: 24,
  /** Keeper's reach when diving for a shot. */
  keeperReach: 48,
};

/** Shot charge: hold K/L to fill the power bar, release to shoot. */
export const SHOOT = { chargeSeconds: 0.8, minPower: 0.25 };

/** Seconds the GOAL! banner and confetti stay up before the restart. */
export const CELEBRATION_SECONDS = 3.2;

export const TEAMS = [
  {
    name: 'Azure FC',
    short: 'AZU',
    jersey: '#2f7fe0',
    jerseyDark: '#1d5cb0',
    shorts: '#ffffff',
    keeper: '#f2c94c',
    attackDir: 1, // attacks the right-hand goal
  },
  {
    name: 'Crimson FC',
    short: 'CRI',
    jersey: '#e0483e',
    jerseyDark: '#a92e28',
    shorts: '#ffffff',
    keeper: '#ff8c42',
    attackDir: -1, // attacks the left-hand goal
  },
];

/** 5-a-side formation: one keeper, two defenders, one midfielder, one forward. */
export const FORMATION = [
  { role: 'gk', fx: 0.05, fy: 0.5, num: 1 },
  { role: 'df', fx: 0.28, fy: 0.26, num: 2 },
  { role: 'df', fx: 0.28, fy: 0.74, num: 3 },
  { role: 'mf', fx: 0.48, fy: 0.5, num: 8 },
  { role: 'fw', fx: 0.62, fy: 0.5, num: 9 },
];

export const PALETTE = {
  grassA: '#37a24e',
  grassB: '#2f9448',
  line: 'rgba(255,255,255,0.92)',
  stand: '#202b38',
  standEdge: '#2c3a4a',
  net: 'rgba(255,255,255,0.85)',
  text: '#f4f7fa',
  muted: '#aeb9c6',
  panel: 'rgba(12, 20, 30, 0.88)',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best (biggest winning margin) result is kept between visits. */
export const BEST_KEY = 'strikers-dawn.best';
