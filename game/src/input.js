// Keyboard + mouse input. Keys are read as a held set every frame; the
// one-shot actions (pass, tackle, switch, confirm, pause, restart, mute)
// are edges: takeActions() returns what was pressed since the last call
// and clears it, so a held key fires once.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
};

// Edge actions the game loop reads directly (not in the bitmask).
export const EDGE_PASS = 'pass';
export const EDGE_TACKLE = 'tackle';
export const EDGE_SWITCH = 'switch';

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  const edges = new Set();
  let shootHeld = false;
  let shootReleased = false;
  let click = null;

  function keyDown(event) {
    if (event.repeat) {
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      return;
    }
    held.add(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    const action = KEY_ACTIONS[event.code];
    if (action !== undefined) queued |= action;
    if (event.code === 'Space' || event.code === 'KeyJ') edges.add(EDGE_PASS);
    if (event.code === 'KeyS') edges.add(EDGE_TACKLE);
    if (event.code === 'Tab' || event.code === 'KeyC' || event.code === 'KeyQ') {
      edges.add(EDGE_SWITCH);
      event.preventDefault();
    }
    if (event.code === 'KeyK' || event.code === 'KeyL') shootHeld = true;
  }

  function keyUp(event) {
    held.delete(event.code);
    if ((event.code === 'KeyK' || event.code === 'KeyL') && shootHeld) {
      shootHeld = false;
      shootReleased = true;
    }
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onBlur() {
    held.clear();
    shootHeld = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onClick);

  const AXES = [
    ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'],
    ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'],
  ];

  return {
    /** Movement direction, normalised, from WASD or the arrow keys. */
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) x -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) x += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) y -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    /** True while a shoot key is held down. */
    shootHeld() {
      return shootHeld;
    },
    /** True once when a shoot key is released; clears on read. */
    takeShootRelease() {
      const value = shootReleased;
      shootReleased = false;
      return value;
    },
    /** One-shot actions pressed since the last call (bitmask). */
    takeActions() {
      const value = queued;
      queued = 0;
      return value;
    },
    /** One-shot gameplay edges pressed since the last call. */
    takeEdges() {
      const value = new Set(edges);
      edges.clear();
      return value;
    },
    /** Mouse click position in logical pitch coordinates, once per click. */
    takeClick() {
      const value = click;
      click = null;
      return value;
    },
    /** The canvas gets focus so keys work without clicking first. */
    focus() {
      canvas.focus?.();
    },
  };
}
