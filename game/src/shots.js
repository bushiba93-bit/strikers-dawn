// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays
// the real rules forward from a fresh match, steered by the same AI that
// drives the other team (and the controlled player, in place of the
// keyboard), so every frame is what a short game really looks like — and
// the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_GOAL, PHASE_GOAL, PHASE_OVER, PHASE_PLAY, createMatch, resetMatch, stepMatch } from './match.js';
import { decidePlayer } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { pitchCentreY, pitchRight } from './physics.js';

/** Build the control object the match expects, from the AI's decision. */
function autopilotControl(state) {
  const controlled = state.players[state.controlled];
  const decision = decidePlayer(state, controlled, STEP);
  const control = {
    dir: { x: decision.x, y: decision.y },
    sprint: !!decision.sprint,
    pass: !!decision.pass,
    shootPower: null,
    tackle: !!decision.tackle,
    switch: false,
    click: null,
  };
  if (decision.pass) control.click = { x: decision.passX, y: decision.passY };
  if (decision.shoot) control.shootPower = decision.shootPower;
  return control;
}

/** Step the match forward `seconds` with the autopilot at the wheel. */
function playForward(state, seconds) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= stepMatch(state, autopilotControl(state), STEP);
    if (state.phase === PHASE_OVER) break;
  }
  return events;
}

/** Stage a home attack and let it shoot until Azure scores (or force it). */
function stageGoal(state) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    resetMatch(state);
    state.score = [0, 0];
    state.clock = 100;
    state.phase = PHASE_PLAY;
    // Home forward, ball at his feet, one good look at goal.
    const forward = state.players[4];
    forward.x = pitchRight - 300;
    forward.y = pitchCentreY + 24;
    forward.fx = 1;
    forward.fy = 0;
    state.possessor = forward;
    state.controlled = 4;
    state.ball.x = forward.x + 18;
    state.ball.y = forward.y;
    let scored = false;
    for (let i = 0; i < Math.round(6 / STEP); i += 1) {
      const events = stepMatch(state, autopilotControl(state), STEP);
      if (events & EVENT_GOAL) {
        scored = state.score[0] === 1;
        break;
      }
      if (state.phase === PHASE_OVER) break;
    }
    if (scored) break;
    if (attempt === 5) {
      // The keeper kept everything out: walk the ball over the line by
      // hand so the celebration frame still shows a real goal.
      resetMatch(state);
      state.score = [0, 0];
      state.clock = 100;
      state.phase = PHASE_PLAY;
      state.possessor = null;
      state.ball.x = pitchRight - 10;
      state.ball.y = pitchCentreY;
      state.ball.vx = 320;
      state.ball.vy = 0;
      stepMatch(state, autopilotControl(state), STEP);
    }
  }
  // Let the celebration run so the confetti and GOAL! banner are up.
  if (state.phase === PHASE_GOAL) {
    for (let i = 0; i < Math.round(1.4 / STEP); i += 1) stepMatch(state, autopilotControl(state), STEP);
  }
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * Any other name is the start scene.
 */
export function stageShot(name, state) {
  if (name === 'play') {
    resetMatch(state);
    playForward(state, 20);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    stageGoal(state);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    resetMatch(state);
    state.score = [2, 1];
    // Stats that match a 2-1 match, so the full-time screen reads true.
    state.stats.shots = [6, 4];
    state.stats.onTarget = [4, 2];
    state.stats.saves = [1, 2];
    state.stats.possSeconds = [68, 49];
    state.clock = 2.5;
    state.phase = PHASE_PLAY;
    playForward(state, 30);
    return { screen: SCREEN_OVER };
  }
  // start: just after kick-off, the match already under way.
  resetMatch(state);
  playForward(state, 4.5);
  return { screen: SCREEN_PLAY };
}

export { createMatch };
