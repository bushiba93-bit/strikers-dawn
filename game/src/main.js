// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and full time.
//
// ?seed=N fixes the match's random draws. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, SHOOT, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE, createMatch, resetMatch, stepMatch } from './match.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, EDGE_PASS, EDGE_SWITCH, EDGE_TACKLE, createInput } from './input.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { decidePlayer } from './ai.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts
    // this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    // A fixed clock for the crowd, so the frame is the same every run.
    renderer.draw(state, scene.screen, 0, { charge: null, muted: true }, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let charge = 0;
  let charging = false;
  let shootPower = null;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    resetMatch(state);
    accumulator = 0;
    charge = 0;
    charging = false;
    screen = SCREEN_PLAY;
    announce('Kick off! Azure versus Crimson, two minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const diff = state.score[0] - state.score[1];
    if (diff > 0 && diff > best) {
      best = diff;
      saveBest(best);
    }
    announce(
      state.score[0] === state.score[1]
        ? `Full time, ${state.score[0]} all.`
        : `Full time, Azure ${state.score[0]}, Crimson ${state.score[1]}.`,
    );
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick(0.5);
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_WHISTLE) audio.whistle(1);
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(1);
      announce(`Goal! Azure ${state.score[0]}, Crimson ${state.score[1]}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMuted();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // A demo match plays behind the title, driven by the AI.
      const controlled = state.players[state.controlled];
      const decision = decidePlayer(state, controlled, STEP);
      const demoControl = {
        dir: { x: decision.x, y: decision.y },
        sprint: !!decision.sprint,
        pass: !!decision.pass,
        shootPower: decision.shoot ? decision.shootPower : null,
        tackle: !!decision.tackle,
        switch: false,
        click: decision.pass ? { x: decision.passX, y: decision.passY } : null,
      };
      const events = stepMatch(state, demoControl, STEP);
      if (events & EVENT_FULLTIME) resetMatch(state);
      return;
    }
    const edges = input.takeEdges();
    const click = input.takeClick();
    const dir = input.direction();

    // Shot charging: hold K/L while carrying the ball, release to shoot.
    const carrier = state.possessor === state.players[state.controlled];
    if (input.shootHeld() && carrier) {
      charging = true;
      charge = Math.min(1, charge + STEP / SHOOT.chargeSeconds);
    }
    if (input.takeShootRelease() && charging) {
      shootPower = Math.max(SHOOT.minPower, charge);
      charging = false;
      charge = 0;
    } else if (!input.shootHeld()) {
      charging = false;
      charge = 0;
    }

    const control = {
      dir,
      sprint: input.sprint(),
      pass: edges.has(EDGE_PASS),
      shootPower,
      tackle: edges.has(EDGE_TACKLE),
      switch: edges.has(EDGE_SWITCH),
      click,
    };
    shootPower = null;
    const events = stepMatch(state, control, STEP);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const time = now / 1000;
    renderer.draw(state, screen, best, { charge: charging ? charge : null, muted: audio.isMuted() }, time);
  }

  // Clicking the canvas kicks off from the title / full-time screens.
  canvas.addEventListener('mousedown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  announce("Striker's Dawn. Press Enter to kick off.");
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
