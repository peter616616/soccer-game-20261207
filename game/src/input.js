// Keyboard and mouse input. The game reads one plain control object
// per frame: move direction, kick (with charge power), pass, sprint,
// and a mouse move target. Nothing here knows about the world.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    // Mouse: a click sets a run-to point; a click while close to the
    // ball shoots toward it. Cleared once the player arrives.
    mouseTarget: null,
    mouseShoot: null,
    // Edge-triggered actions, consumed by the main loop each frame.
    kickPressed: false,
    passPressed: false,
    pausePressed: false,
    mutePressed: false,
    startPressed: false,
    restartPressed: false,
    kickHeldSeconds: 0,
    kickHeld: false,
  };

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(codeOf(event));
    if (event.code === 'Space') {
      // Charge while held; the shot goes on release, so a tap is a
      // soft shot and a full hold is a driven one.
      input.kickHeld = true;
      input.kickHeldSeconds = 0;
    }
    if (event.code === 'KeyX' || event.code === 'KeyK') input.passPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (event.code === 'KeyM') input.mutePressed = true;
    if (event.code === 'Enter') input.startPressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(codeOf(event));
    if (event.code === 'Space' && input.kickHeld) {
      input.kickPressed = true;
      input.kickHeld = false;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.kickHeld = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.mouseTarget = { x, y };
    input.mouseShoot = { x, y };
  });

  return input;
}

// Build the per-frame control object from keys and mouse state.
export function readControls(input, dt, controlled, ball) {
  let mx = 0;
  let my = 0;
  if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) mx -= 1;
  if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) mx += 1;
  if (input.keys.has('ArrowUp') || input.keys.has('KeyW')) my -= 1;
  if (input.keys.has('ArrowDown') || input.keys.has('KeyS')) my += 1;

  if (mx === 0 && my === 0 && input.mouseTarget && controlled) {
    const dx = input.mouseTarget.x - controlled.x;
    const dy = input.mouseTarget.y - controlled.y;
    if (Math.hypot(dx, dy) < 12) {
      input.mouseTarget = null;
    } else {
      mx = dx;
      my = dy;
    }
  } else if (mx !== 0 || my !== 0) {
    input.mouseTarget = null;
  }

  if (input.kickHeld) input.kickHeldSeconds += dt;
  const kick = input.kickPressed;
  input.kickPressed = false;
  const pass = input.passPressed;
  input.passPressed = false;

  // A mouse click near the ball shoots toward the click point.
  let aimY = 0;
  let shoot = kick;
  let power = Math.min(1, 0.35 + input.kickHeldSeconds * 0.9);
  if (input.mouseShoot && controlled && ball) {
    const dist = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
    if (dist < 60) {
      shoot = true;
      power = 0.8;
      aimY = (input.mouseShoot.y - 433) / 200;
    }
    input.mouseShoot = null;
  }
  if (kick) input.kickHeldSeconds = 0;

  return {
    mx,
    my,
    kick: shoot,
    pass,
    sprint: input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'),
    power,
    aimY,
  };
}

export function consumeFlag(input, name) {
  const value = input[name];
  input[name] = false;
  return value;
}
