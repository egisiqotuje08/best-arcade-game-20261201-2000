// AEGIS ORBIT — mouse and keyboard state.
// One job: turn raw browser input into the shield angle and button
// presses the world consumes. The shield follows the mouse in the same
// frame; A/D and the arrow keys rotate it instead when the mouse rests.

import { CENTER } from './config.js';

export function createInput(canvas) {
  const input = {
    shieldAngle: -Math.PI / 2,
    mouseSeen: false,
    pulseQueued: false,
    startQueued: false,
    restartQueued: false,
    pauseQueued: false,
    keysDown: new Set(),
  };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    input.shieldAngle = Math.atan2(point.y - CENTER.y, point.x - CENTER.x);
    input.mouseSeen = true;
  });
  canvas.addEventListener('mousedown', () => {
    input.pulseQueued = true;
    input.startQueued = true;
  });
  window.addEventListener('keydown', (event) => {
    input.keysDown.add(event.code);
    if (event.code === 'Space') {
      input.pulseQueued = true;
      input.startQueued = true;
      event.preventDefault();
    }
    if (event.code === 'Enter') input.startQueued = true;
    if (event.code === 'KeyR') input.restartQueued = true;
    if (event.code === 'KeyP') input.pauseQueued = true;
  });
  window.addEventListener('keyup', (event) => input.keysDown.delete(event.code));
  return input;
}

export function pollInput(input, dt) {
  const turnRate = 3.4;
  if (input.keysDown.has('KeyA') || input.keysDown.has('ArrowLeft')) input.shieldAngle -= turnRate * dt;
  if (input.keysDown.has('KeyD') || input.keysDown.has('ArrowRight')) input.shieldAngle += turnRate * dt;
  const frame = {
    shieldAngle: input.shieldAngle,
    pulse: input.pulseQueued,
    start: input.startQueued,
    restart: input.restartQueued,
    pause: input.pauseQueued,
  };
  input.pulseQueued = false;
  input.startQueued = false;
  input.restartQueued = false;
  input.pauseQueued = false;
  return frame;
}
