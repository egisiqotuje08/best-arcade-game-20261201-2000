// NOVA DRIFT
// Browser entry: wires input, fixed-step world, fx, audio, renderer; stages screenshot scenes.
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
const seedValue = Number(params.get('seed'));
const seed = params.has('seed') && Number.isFinite(seedValue) ? seedValue : 7;
const shotScene = params.get('shot') || '';

const world = createWorld(seed);
const fx = createFx();
const audio = createAudio();
window.__world = world;

try {
  const storedBest = Number(window.localStorage.getItem('nova-drift-best'));
  if (Number.isFinite(storedBest)) {
    world.best = Math.max(Number(world.best) || 0, storedBest);
  }
} catch {
  // Storage may be disabled by the browser.
}

function isGameOverEvent(event) {
  const type = typeof event === 'string'
    ? event
    : event?.type ?? event?.name ?? event?.kind ?? event?.event;
  return String(type ?? '').toLowerCase().replace(/[-_\s]/g, '') === 'gameover';
}

if (shotScene) {
  const report = stageShot(world, fx, shotScene);
  drawWorld(ctx, world, fx, false);
  window.__shotReport = report;
  window.__shotReady = false;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      drawWorld(ctx, world, fx, false);
      window.__shotReady = true;
    });
  });
} else {
  const input = createInput(canvas);
  let paused = false;
  let accumulator = 0;
  let lastTime = performance.now();

  function frame(now) {
    const frameDt = Math.min(0.12, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    let controls = pollInput(input, STEP) || {};

    if (
      controls.pause &&
      (world.phase === 'playing' || world.phase === 'upgrade')
    ) {
      paused = !paused;
    }

    if (controls.start) audio.unlock();

    if (world.phase === 'title' && controls.start) {
      startGame(world);
      paused = false;
      accumulator = 0;
    } else if (
      world.phase === 'over' &&
      (controls.restart || controls.start)
    ) {
      startGame(world);
      paused = false;
      accumulator = 0;
    } else if (
      (world.phase === 'playing' || world.phase === 'upgrade') &&
      controls.restart
    ) {
      startGame(world);
      paused = false;
      accumulator = 0;
    }

    if (fx.hitstop > 0) {
      fx.hitstop = Math.max(0, fx.hitstop - frameDt);
      accumulator = 0;
      stepFx(fx, frameDt * 0.2);
    } else if (paused) {
      accumulator = 0;
    } else {
      accumulator += frameDt;
      let firstSubstep = true;

      while (accumulator >= STEP) {
        const stepInput = { ...controls };
        if (!firstSubstep) {
          stepInput.dash = false;
          stepInput.bomb = false;
          stepInput.choose = -1;
          stepInput.clicked = false;
        }

        stepWorld(world, STEP, stepInput);
        const events = world.events;
        const eventList = Array.isArray(events) ? events : events ? [events] : [];
        const gameOver = eventList.some(isGameOverEvent);

        reactToEvents(fx, events);
        audio.playEvents(events);
        stepFx(fx, STEP);

        if (gameOver) {
          world.best = Math.max(Number(world.best) || 0, Number(world.score) || 0);
          try {
            window.localStorage.setItem('nova-drift-best', String(world.best));
          } catch {
            // Keep the session best even if storage is unavailable.
          }
        }

        firstSubstep = false;
        accumulator -= STEP;
        if (fx.hitstop > 0) {
          accumulator = 0;
          break;
        }
      }
    }

    drawWorld(ctx, world, fx, paused);
    requestAnimationFrame(frame);
  }

  drawWorld(ctx, world, fx, paused);
  requestAnimationFrame(frame);
}
