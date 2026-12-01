// Screenshot scenes: an autopilot plays the real rules at a fixed seed
// until the frame shows the game at its best, then stops the clock.
// ?shot=cover|play|pulse|over&seed=1 — used to take the entry's screenshots.

import { FIELD, WAVES } from './config.js';
import { angleDiff, nearestGateAngle } from './world.js';

const STEP = 1 / 60;

// Where the shield should sit to meet this rock and send it to a gate:
// outgoing angle = rock angle + offset x aimFactor, offset = rock - shield.
function aimAngleFor(rock) {
  const rockAngle = Math.atan2(rock.y - FIELD.coreY, rock.x - FIELD.coreX);
  const gate = nearestGateAngle(rockAngle);
  let offset = angleDiff(gate, rockAngle) / WAVES.aimFactor;
  offset = Math.max(-0.4, Math.min(0.4, offset));
  return rockAngle - offset;
}

function pickTarget(world) {
  let best = null;
  let bestTime = Infinity;
  for (const rock of world.asteroids) {
    if (rock.deflected) continue;
    const dist = Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY);
    const speed = Math.max(Math.hypot(rock.vx, rock.vy), 1);
    const timeToShield = (dist - FIELD.shieldRadius) / speed;
    if (timeToShield < bestTime) { bestTime = timeToShield; best = rock; }
  }
  return best;
}

// skill 1 = sharp pilot, 0.6 = the sluggish pilot the game-over scene uses.
export function createPilot(skill) {
  const turnRate = skill >= 1 ? 17 : 2.3;
  const reactionSteps = skill >= 1 ? 1 : 16;
  let desired = -Math.PI / 2;
  let sinceThink = 99;
  return {
    steer(world, fx, pulseMode) {
      sinceThink += 1;
      if (sinceThink >= reactionSteps) {
        sinceThink = 0;
        const target = pickTarget(world);
        if (target) desired = aimAngleFor(target);
      }
      const diff = angleDiff(desired, world.shieldTargetAngle);
      const maxTurn = turnRate * STEP;
      world.shieldTargetAngle += Math.max(-maxTurn, Math.min(maxTurn, diff));
      if (pulseMode === 'eager') {
        // Keep at least two charges in reserve so the HUD still shows credits.
        if (world.wave >= 4 && world.crowdedCount() >= 3 && world.pulseCharges >= 3) world.firePulse();
      } else if (pulseMode === 'sparing') {
        if (world.crowdedCount() >= 4 && world.pulseCharges >= 3) world.firePulse();
      }
      world.step(STEP);
      fx.step(STEP);
      for (const event of world.events) fx.onEvent(event);
      world.clearEvents();
    },
  };
}

function threatInsideDangerRing(world) {
  for (const rock of world.asteroids) {
    if (!rock.deflected && Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY) < FIELD.dangerRadius) return true;
  }
  return false;
}

function freshEventInFrame(world) {
  const age = world.stepCount - world.lastScoreStep;
  return age >= 6 && age <= 24 && world.lastEventY > 110;
}

function quadrantSpread(world) {
  const quadrants = new Set();
  for (const rock of world.asteroids) {
    const dist = Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY);
    if (dist < 430) quadrants.add((rock.x >= FIELD.coreX ? 1 : 0) + (rock.y >= FIELD.coreY ? 2 : 0));
  }
  return quadrants.size;
}

function coverReady(world) {
  return world.wave >= 6 && world.visibleThreats() >= 7 && world.deflectsTotal >= 2 &&
    world.multiplier >= 3 && threatInsideDangerRing(world) && world.pulseCharges >= 2 &&
    quadrantSpread(world) >= 3 && freshEventInFrame(world);
}

function coverFallback(world) {
  return world.wave >= 7 && world.visibleThreats() >= 5 && world.multiplier >= 2 && world.pulseCharges >= 1;
}

function playReady(world) {
  return world.wave >= 3 && world.visibleThreats() >= 5 && world.deflectsTotal >= 1 &&
    world.multiplier >= 2 && freshEventInFrame(world);
}

function playFallback(world) {
  return world.wave >= 5 && world.visibleThreats() >= 4;
}

// Runs one scene to its stop frame. Returns the number of steps taken.
export function runShotScene(world, fx, scene) {
  const maxSteps = 26000;
  if (scene === 'over') {
    const pilot = createPilot(0.6);
    let steps = 0;
    while (world.state !== 'over' && steps < maxSteps) {
      pilot.steer(world, fx, 'never');
      steps += 1;
    }
    for (let i = 0; i < 75; i++) { world.step(STEP); fx.step(STEP); }
    return steps;
  }

  const pilot = createPilot(1);
  let steps = 0;
  let pulseFired = false;
  while (steps < maxSteps && world.state === 'playing') {
    if (scene === 'pulse') {
      const before = world.pulseCharges;
      pilot.steer(world, fx, 'eager');
      if (world.pulseCharges < before) pulseFired = true;
      if (pulseFired && fx.pulseWave >= 0.45 && fx.pulseWave <= 0.68 && world.incomingCount() >= 4 && world.visibleThreats() >= 6) break;
      if (pulseFired && fx.pulseWave > 0.68) pulseFired = false; // ring passed too sparse: wait for the next blast
      if (world.wave >= 8 && !pulseFired && world.crowdedCount() >= 2) world.firePulse();
    } else if (scene === 'play') {
      pilot.steer(world, fx, 'sparing');
      if (playReady(world) || playFallback(world)) break;
    } else { // cover
      pilot.steer(world, fx, 'sparing');
      if (coverReady(world) || coverFallback(world)) break;
    }
    steps += 1;
  }
  return steps;
}
