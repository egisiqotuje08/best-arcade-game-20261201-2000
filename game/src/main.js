// AEGIS ORBIT entry point: wires input, world, fx, audio and render
// into a fixed-step loop, and runs the ?shot= screenshot scenes.

import { FIELD } from './config.js';
import { createWorld, EVENT } from './world.js';
import { createInput } from './input.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { runShotScene } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = Math.floor(FIELD.width * scale) + 'px';
  canvas.style.height = Math.floor(FIELD.height * scale) + 'px';
  canvas.style.left = Math.floor((window.innerWidth - FIELD.width * scale) / 2) + 'px';
  canvas.style.top = Math.floor((window.innerHeight - FIELD.height * scale) / 2) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function toField(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * FIELD.width,
    y: ((clientY - rect.top) / rect.height) * FIELD.height,
  };
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1);
const world = createWorld(seed);
const fx = createFx();
const audio = createAudio();
const renderer = createRenderer(canvas);
const input = createInput(canvas, toField);

try {
  world.best = Number(window.localStorage.getItem('aegis-orbit-best') || 0) || 0;
} catch (err) {
  world.best = 0;
}

function saveBest() {
  try { window.localStorage.setItem('aegis-orbit-best', String(world.best)); } catch (err) { /* private mode */ }
}

function announce() {
  if (world.state === 'playing') status.textContent = 'Playing. Wave ' + world.wave + '. ' + world.lives + ' core lives.';
  if (world.state === 'over') status.textContent = 'Game over. Final score ' + world.score + '. Wave reached ' + world.wave + '.';
  if (world.state === 'paused') status.textContent = 'Paused.';
  if (world.state === 'title') status.textContent = 'AEGIS ORBIT. Click or press Space to start.';
}

function reactToEvents() {
  for (const event of world.events) {
    fx.onEvent(event);
    if (event.type === EVENT.DEFLECT) audio.deflect();
    if (event.type === EVENT.COLLECT) audio.collect();
    if (event.type === EVENT.GRAZE) audio.graze();
    if (event.type === EVENT.CORE_HIT) audio.coreHit();
    if (event.type === EVENT.PULSE) audio.pulse();
    if (event.type === EVENT.SPLIT) audio.split();
    if (event.type === EVENT.WAVE_CLEAR) audio.waveClear();
    if (event.type === EVENT.GAME_OVER) { audio.gameOver(); saveBest(); announce(); }
    if (event.type === EVENT.WAVE_START) announce();
  }
  world.clearEvents();
}

const STEP = 1 / 60;
let accumulator = 0;
let lastStamp = performance.now();
let lastState = world.state;

function frame(stamp) {
  requestAnimationFrame(frame);
  let elapsed = (stamp - lastStamp) / 1000;
  lastStamp = stamp;
  if (elapsed > 0.25) elapsed = 0.25;

  const pressed = input.consume();
  if (pressed.start || pressed.pulse) audio.unlock();
  if (world.state === 'title' && pressed.start) { world.startGame(); audio.start(); announce(); }
  else if (world.state === 'over' && (pressed.restart || pressed.start)) { world.startGame(); audio.start(); announce(); }
  else if (world.state === 'playing' && pressed.restart) { world.startGame(); audio.start(); announce(); }
  else if (world.state === 'playing' && pressed.pause) { world.state = 'paused'; announce(); }
  else if (world.state === 'paused' && pressed.pause) { world.state = 'playing'; announce(); }

  if (world.state === 'playing') {
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= STEP && steps < 6) {
      world.shieldTargetAngle = input.shieldAngleForFrame(world.shieldAngle, STEP);
      if (pressed.pulse && steps === 0) world.firePulse();
      world.step(STEP);
      reactToEvents();
      fx.step(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 6) accumulator = 0;
  } else if (world.state === 'title' || world.state === 'over') {
    world.time += elapsed;
    fx.step(elapsed);
  }

  if (world.state !== lastState) { lastState = world.state; announce(); }
  renderer.draw(world, fx);
}

const shot = params.get('shot');
if (shot) {
  world.startGame();
  const steps = runShotScene(world, fx, shot);
  window.__shotSteps = steps;
  window.__world = world;
  renderer.draw(world, fx);
  requestAnimationFrame(() => {
    renderer.draw(world, fx);
    requestAnimationFrame(() => { window.__shotReady = true; });
  });
} else {
  window.__world = world;
  announce();
  requestAnimationFrame(frame);
}
