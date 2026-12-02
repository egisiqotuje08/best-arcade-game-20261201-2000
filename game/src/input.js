// NOVA DRIFT
// Keyboard and mouse state become the frame the world consumes; aim answers the same frame.

export function createInput(canvas) {
  const input = {
    keysDown: new Set(),
    aimX: 640,
    aimY: 300,
    firing: false,
    dashQueued: false,
    bombQueued: false,
    startQueued: false,
    restartQueued: false,
    pauseQueued: false,
    chooseQueued: -1,
    clicked: false,
    clickX: 0,
    clickY: 0,
  };

  const canvasPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    input.aimX = point.x;
    input.aimY = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      const point = canvasPoint(event);
      input.firing = true;
      input.startQueued = true;
      input.clicked = true;
      input.clickX = point.x;
      input.clickY = point.y;
    } else if (event.button === 2) {
      input.bombQueued = true;
    }
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.firing = false;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  window.addEventListener('keydown', (event) => {
    const { code } = event;
    input.keysDown.add(code);

    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      input.dashQueued = true;
      if (code === 'Space') {
        input.startQueued = true;
        event.preventDefault();
      }
    }

    if (code === 'KeyX') input.bombQueued = true;
    if (code === 'Enter') input.startQueued = true;
    if (code === 'KeyR') input.restartQueued = true;
    if (code === 'KeyP') input.pauseQueued = true;
    if (code === 'Digit1') input.chooseQueued = 0;
    if (code === 'Digit2') input.chooseQueued = 1;
    if (code === 'Digit3') input.chooseQueued = 2;
  });

  window.addEventListener('keyup', (event) => {
    input.keysDown.delete(event.code);
  });

  window.addEventListener('blur', () => {
    input.keysDown.clear();
    input.firing = false;
  });

  return input;
}

export function pollInput(input, dt) {
  void dt;

  const keys = input.keysDown;
  const moveX =
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
    (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const moveY =
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
    (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

  const frame = {
    moveX,
    moveY,
    aimX: input.aimX,
    aimY: input.aimY,
    firing: input.firing,
    dash: input.dashQueued,
    bomb: input.bombQueued,
    start: input.startQueued,
    restart: input.restartQueued,
    pause: input.pauseQueued,
    choose: input.chooseQueued,
    clicked: input.clicked,
    clickX: input.clickX,
    clickY: input.clickY,
  };

  input.dashQueued = false;
  input.bombQueued = false;
  input.startQueued = false;
  input.restartQueued = false;
  input.pauseQueued = false;
  input.chooseQueued = -1;
  input.clicked = false;

  return frame;
}
