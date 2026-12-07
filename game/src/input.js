// Keyboard and mouse, gathered into one control snapshot per frame. Movement is
// WASD or arrows, Shift sprints, J passes, Space plays the through ball, hold K
// to charge a shot and release to strike, L tackles (or knocks it past your man
// when you have it), Q switches player, P pauses and M mutes. The mouse aims:
// click passes toward the cursor, holding the right button charges a shot.

import { VIEW, clamp } from './config.js';

const MOVE_KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, seen: false, left: false, right: false };
  let leftClicked = false;
  let rightReleased = false;

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = clamp(((event.clientX - rect.left) / rect.width) * VIEW.width, 0, VIEW.width);
    mouse.y = clamp(((event.clientY - rect.top) / rect.height) * VIEW.height, 0, VIEW.height);
    mouse.seen = true;
  }
  canvas.addEventListener('mousemove', toView);
  canvas.addEventListener('mousedown', (event) => {
    toView(event);
    if (event.button === 0) { mouse.left = true; leftClicked = true; }
    if (event.button === 2) mouse.right = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.left = false;
    if (event.button === 2) { mouse.right = false; rightReleased = true; }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function anyHeld(codes) {
    return codes.some((code) => held.has(code));
  }

  return {
    // One frame of intent for the match. Pressed keys are consumed by reading.
    readControl() {
      const moveX = (anyHeld(MOVE_KEYS.right) ? 1 : 0) - (anyHeld(MOVE_KEYS.left) ? 1 : 0);
      const moveY = (anyHeld(MOVE_KEYS.down) ? 1 : 0) - (anyHeld(MOVE_KEYS.up) ? 1 : 0);
      const length = Math.hypot(moveX, moveY) || 1;
      const control = {
        moveX: moveX / length,
        moveY: moveY / length,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        pass: pressed.has('KeyJ') || pressed.has('KeyZ') || leftClicked,
        through: pressed.has('Space'),
        tackle: pressed.has('KeyL') || pressed.has('KeyC'),
        shootHeld: held.has('KeyK') || held.has('KeyX') || mouse.right,
        shootReleased: pressed.has('__shootReleased') || rightReleased || shootKeyReleased(pressed),
        switchPlayer: pressed.has('KeyQ') || pressed.has('Tab'),
        aimX: mouse.x,
        aimY: mouse.y,
        hasAim: mouse.seen,
      };
      pressed.clear();
      leftClicked = false;
      rightReleased = false;
      return control;
    },
    // Menu keys, read separately so title and pause screens stay simple.
    readMenuKeys() {
      const keys = {
        up: pressed.has('KeyW') || pressed.has('ArrowUp'),
        down: pressed.has('KeyS') || pressed.has('ArrowDown'),
        left: pressed.has('KeyA') || pressed.has('ArrowLeft'),
        right: pressed.has('KeyD') || pressed.has('ArrowRight'),
        confirm: pressed.has('Enter') || pressed.has('Space') || leftClicked,
        pause: pressed.has('KeyP') || pressed.has('Escape'),
        mute: pressed.has('KeyM'),
        shootout: pressed.has('KeyS'),
        any: pressed.size > 0 || leftClicked,
      };
      return keys;
    },
    peekPressed(code) {
      return pressed.has(code);
    },
  };
}

// K and X release as a shot: the keyup is queued as a press of a marker code by
// the listener below, registered once per page.
const releaseQueue = new Set();
window.addEventListener('keyup', (event) => {
  if (event.code === 'KeyK' || event.code === 'KeyX') releaseQueue.add('__shootReleased');
});

function shootKeyReleased(pressed) {
  if (releaseQueue.has('__shootReleased')) {
    releaseQueue.delete('__shootReleased');
    return true;
  }
  return pressed.has('__shootReleased');
}
