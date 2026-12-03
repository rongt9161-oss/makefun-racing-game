// Turbo Sprout GP — keyboard input. Tracks which key codes are currently held and answers
// "is any of these down?" for the driving code. The game-flow keys (Enter, R) are handled in
// main.js, which listens for the same events; this module owns only the held-key state.

export function createKeyboard() {
  const keys = {};
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  return {
    keys,
    /** The driving input for this frame: {up, down, left, right} from arrows or WASD. */
    driving() {
      return {
        up: !!(keys.ArrowUp || keys.KeyW),
        down: !!(keys.ArrowDown || keys.KeyS),
        left: !!(keys.ArrowLeft || keys.KeyA),
        right: !!(keys.ArrowRight || keys.KeyD),
      };
    },
  };
}
