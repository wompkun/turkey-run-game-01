// Keyboard + mouse input. One job: turn DOM events into a plain input
// snapshot the world step consumes. No game logic lives here.

export function createInput() {
  return {
    keys: new Set(),
    /** Click point in logical field coordinates, or null. Consumed once. */
    click: null,
    /** Canvas bounding rect, set by main.js so clicks map to field coords. */
    rect: null,
    scale: 1,
  };
}

/** Normalised movement vector from the held keys: -1..1 on each axis. */
export function moveVector(input) {
  const k = input.keys;
  let x = 0;
  let y = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) x -= 1;
  if (k.has('ArrowRight') || k.has('KeyD')) x += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) y -= 1;
  if (k.has('ArrowDown') || k.has('KeyS')) y += 1;
  if (x !== 0 && y !== 0) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  return { x, y };
}

export function isSprinting(input) {
  return input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
}

export function attachInput(input, canvas) {
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    input.keys.add(e.code);
  };
  const up = (e) => input.keys.delete(e.code);
  const blur = () => input.keys.clear();
  const click = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.click = {
      x: (e.clientX - rect.left) * (1280 / rect.width),
      y: (e.clientY - rect.top) * (720 / rect.height),
    };
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  canvas.addEventListener('pointerdown', click);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    canvas.removeEventListener('pointerdown', click);
  };
}
