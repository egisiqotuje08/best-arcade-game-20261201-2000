// Input: mouse aims the shield arc, A/D or arrow keys rotate it instead,
// Space or click fires a pulse, P pauses, R restarts instantly.

import { FIELD } from './config.js';

export function createInput(canvas, toField) {
  const input = {
    mouseAngle: -Math.PI / 2,
    mouseSeen: false,
    rotate: 0, // -1 left, +1 right while a rotate key is held
    pulsePressed: false,
    startPressed: false,
    pausePressed: false,
    restartPressed: false,
  };

  function aimFromEvent(event) {
    const point = toField(event.clientX, event.clientY);
    input.mouseAngle = Math.atan2(point.y - FIELD.coreY, point.x - FIELD.coreX);
    input.mouseSeen = true;
  }

  canvas.addEventListener('pointermove', aimFromEvent);
  canvas.addEventListener('pointerdown', (event) => {
    aimFromEvent(event);
    input.pulsePressed = true;
    input.startPressed = true;
  });

  const keysDown = new Set();
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keysDown.add(event.code);
    if (event.code === 'Space') { input.pulsePressed = true; input.startPressed = true; event.preventDefault(); }
    if (event.code.startsWith('Arrow')) event.preventDefault();
    if (event.code === 'Enter') input.startPressed = true;
    if (event.code === 'KeyP') input.pausePressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    refreshRotate();
  });
  window.addEventListener('keyup', (event) => {
    keysDown.delete(event.code);
    refreshRotate();
  });

  function refreshRotate() {
    const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
    const right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
    input.rotate = (right ? 1 : 0) - (left ? 1 : 0);
  }

  // Called once per frame: returns the shield target angle for this frame.
  input.shieldAngleForFrame = function shieldAngleForFrame(currentAngle, dt) {
    if (input.rotate !== 0) return currentAngle + input.rotate * 3.4 * dt;
    if (input.mouseSeen) return input.mouseAngle;
    return currentAngle;
  };

  input.consume = function consume() {
    const pressed = {
      pulse: input.pulsePressed,
      start: input.startPressed,
      pause: input.pausePressed,
      restart: input.restartPressed,
    };
    input.pulsePressed = false;
    input.startPressed = false;
    input.pausePressed = false;
    input.restartPressed = false;
    return pressed;
  };

  return input;
}
