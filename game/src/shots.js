// AEGIS ORBIT — autopilot and screenshot staging.
// One job: play the real rules with a scripted pilot so the screenshots
// are genuine frames of the game, staged at dense, readable moments.

import { ARENA, GATES, RULES } from './config.js';
import { angleDifference, asteroidAngle, asteroidDistance, crowdedNearCore, startGame, stepWorld, visibleThreats } from './world.js';
import { reactToEvents, stepFx } from './fx.js';

const STEP = 1 / 60;

function nearestGateAngle(angle) {
  let best = GATES[0].angle;
  let bestDiff = Infinity;
  for (const gate of GATES) {
    const diff = Math.abs(angleDifference(gate.angle, angle));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = gate.angle;
    }
  }
  return best;
}

export function autopilotInput(world, pilot) {
  let target = null;
  let bestTime = Infinity;
  for (const asteroid of world.asteroids) {
    if (asteroid.state !== 'in') continue;
    const distance = asteroidDistance(asteroid);
    const speed = Math.sqrt(asteroid.vx * asteroid.vx + asteroid.vy * asteroid.vy);
    const timeToCore = (distance - ARENA.shieldRadius) / Math.max(speed, 1);
    if (timeToCore < bestTime) {
      bestTime = timeToCore;
      target = asteroid;
    }
  }
  let desired = pilot.shieldAngle;
  if (target) {
    const angle = asteroidAngle(target);
    const gate = nearestGateAngle(angle);
    const wantedOffset = Math.max(
      -ARENA.shieldArcHalf * 0.9,
      Math.min(ARENA.shieldArcHalf * 0.9, angleDifference(gate, angle) / RULES.aimGain),
    );
    desired = angle - wantedOffset;
  }
  const turn = angleDifference(desired, pilot.shieldAngle);
  const maxTurn = pilot.turnRate * STEP;
  pilot.shieldAngle += Math.max(-maxTurn, Math.min(maxTurn, turn));
  const crowded = crowdedNearCore(world);
  const pulse = pilot.usePulse && crowded >= 4 && (world.pulseCharges > 1 || crowded >= 6);
  return { shieldAngle: pilot.shieldAngle, pulse };
}

function anyInDangerRing(world) {
  return world.asteroids.some((asteroid) => asteroid.state === 'in' && asteroidDistance(asteroid) < ARENA.dangerRadius);
}

function recentScoringEvent(fx) {
  const age = fx.stepCount - fx.lastEventAtStep;
  return age >= 5 && age <= 30 && fx.lastEventY > 120;
}

function stageCondition(scene, world, fx, pulseFiredAt) {
  if (scene === 'cover') {
    const main =
      world.wave >= 5 &&
      visibleThreats(world) >= 8 &&
      world.stats.deflected >= 2 &&
      world.multiplier >= 3 &&
      anyInDangerRing(world) &&
      world.pulseCharges >= 2 &&
      recentScoringEvent(fx);
    const fallback = world.wave >= 7 && visibleThreats(world) >= 6 && world.multiplier >= 2 && world.pulseCharges >= 1;
    return main || fallback;
  }
  if (scene === 'play') {
    return (
      world.wave >= 3 &&
      visibleThreats(world) >= 5 &&
      world.stats.deflected >= 1 &&
      world.multiplier >= 2 &&
      recentScoringEvent(fx)
    );
  }
  if (scene === 'pulse') {
    if (!fx.pulseRing) return false;
    const ringAge = fx.pulseRing.age;
    const incoming = world.asteroids.filter((asteroid) => asteroid.state === 'in').length;
    return ringAge >= 0.24 && ringAge <= 0.6 && incoming >= 2 && pulseFiredAt > 0;
  }
  return false;
}

export function stageShot(world, fx, scene) {
  startGame(world);
  const pilot = {
    shieldAngle: -Math.PI / 2,
    turnRate: scene === 'over' ? 2.3 : 7.5,
    usePulse: scene !== 'over',
  };
  let pulseFiredAt = -1;
  let overSteps = 0;
  const maxSteps = 60 * 300;
  for (let step = 0; step < maxSteps; step++) {
    const input = autopilotInput(world, pilot);
    if (scene === 'pulse' && pulseFiredAt < 0) {
      input.pulse = world.wave >= 3 && crowdedNearCore(world) >= 3 && world.pulseCharges > 0;
      if (input.pulse) pulseFiredAt = step;
    }
    stepWorld(world, STEP, input);
    reactToEvents(fx, world.events);
    stepFx(fx, STEP);
    if (scene === 'over') {
      if (world.phase === 'over') {
        overSteps += 1;
        if (overSteps >= 24) break;
      }
      continue;
    }
    if (world.phase === 'over') {
      startGame(world);
      pilot.shieldAngle = -Math.PI / 2;
      continue;
    }
    if (stageCondition(scene, world, fx, pulseFiredAt)) break;
  }
  return {
    wave: world.wave,
    score: world.score,
    multiplier: world.multiplier,
    visible: visibleThreats(world),
    phase: world.phase,
  };
}

export function soakAutopilot(world, seconds, turnRate) {
  startGame(world);
  const pilot = { shieldAngle: -Math.PI / 2, turnRate, usePulse: true };
  const steps = Math.floor(seconds / STEP);
  let maxWave = 1;
  for (let step = 0; step < steps; step++) {
    stepWorld(world, STEP, autopilotInput(world, pilot));
    maxWave = Math.max(maxWave, world.wave);
    if (world.phase === 'over') break;
  }
  return {
    phase: world.phase,
    wave: world.wave,
    maxWave,
    score: world.score,
    lives: world.lives,
    stats: world.stats,
    asteroidsLeft: world.asteroids.length,
    waveResolved: world.waveResolved,
  };
}
