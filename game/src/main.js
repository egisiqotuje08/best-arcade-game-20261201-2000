// AEGIS ORBIT — browser entry point.
// One job: wire input, the fixed-step world, effects, audio and the
// renderer into one loop, and stage screenshot scenes on request.

import { VIEW } from './config.js';
import { createWorld, startGame, stepWorld } from './world.js';
import { createInput, pollInput } from './input.js';
import { createFx, reactToEvents, stepFx } from './fx.js';
import { createAudio } from './audio.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1);
const shotScene = params.get('shot');

const world = createWorld(seed);
const fx = createFx();
const audio = createAudio();
window.__world = world;

if (shotScene) {
  const report = stageShot(world, fx, shotScene);
  drawWorld(ctx, world, fx, false);
  window.__shotReport = report;
  requestAnimationFrame(() => {
    drawWorld(ctx, world, fx, false);
    requestAnimationFrame(() => {
      window.__shotReady = true;
    });
  });
} else {
  const input = createInput(canvas);
  let paused = false;
  let accumulator = 0;
  let lastTime = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min(0.12, (now - lastTime) / 1000);
    lastTime = now;
    const controls = pollInput(input, STEP);
    if (controls.pause && world.phase === 'playing') paused = !paused;
    if (controls.start) audio.unlock();
    if (world.phase === 'title' && controls.start) startGame(world);
    if (world.phase === 'over' && (controls.restart || controls.start)) startGame(world);
    if (world.phase === 'playing' && controls.restart) startGame(world);

    if (!paused) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        stepWorld(world, STEP, { shieldAngle: controls.shieldAngle, pulse: controls.pulse });
        controls.pulse = false;
        reactToEvents(fx, world.events);
        audio.playEvents(world.events);
        stepFx(fx, STEP);
      }
    }
    drawWorld(ctx, world, fx, paused);
  }
  drawWorld(ctx, world, fx, false);
  requestAnimationFrame(frame);
}
