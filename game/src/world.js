// AEGIS ORBIT rules: the shield orbit, deflect aim, collector gates,
// graze bonus, combo multiplier, pulse blast, waves and core lives.
// world.step() advances one fixed slice and reports events for fx/audio.

import { FIELD, SCORING, WAVES, LIVES, KINDS, spawnIntervalForWave, quotaForWave, speedForWave, multiplierForCombo } from './config.js';
import { makeRandom } from './random.js';

export const EVENT = {
  DEFLECT: 'deflect',
  COLLECT: 'collect',
  RIM_MISS: 'rim-miss',
  GRAZE: 'graze',
  PULSE: 'pulse',
  CORE_HIT: 'core-hit',
  WAVE_CLEAR: 'wave-clear',
  WAVE_START: 'wave-start',
  GAME_OVER: 'game-over',
  SPLIT: 'split',
};

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function nearestGateAngle(angle) {
  let best = FIELD.gateAngles[0];
  let bestDist = Infinity;
  for (const gate of FIELD.gateAngles) {
    const d = Math.abs(angleDiff(angle, gate));
    if (d < bestDist) { bestDist = d; best = gate; }
  }
  return best;
}

export function isInsideGate(angle) {
  return FIELD.gateAngles.some((gate) => Math.abs(angleDiff(angle, gate)) <= FIELD.gateHalfArc);
}

export function createWorld(seed) {
  const rng = makeRandom(seed);
  const world = {
    rng,
    state: 'title', // title | playing | paused | over
    time: 0,
    stepCount: 0,
    score: 0,
    best: 0,
    combo: 0,
    multiplier: 1,
    lives: LIVES.startLives,
    pulseCharges: LIVES.startPulseCharges,
    wave: 1,
    shieldAngle: -Math.PI / 2,
    shieldTargetAngle: -Math.PI / 2,
    asteroids: [],
    spawnedThisWave: 0,
    resolvedThisWave: 0, // waveKills: every asteroid that left play this wave
    spawnTimer: 0,
    burstQueue: 0,
    burstTimer: 0,
    burstSpiral: 0,
    invulnerableFor: 0,
    bannerFor: 0,
    bannerText: '',
    deflectsTotal: 0,
    collectsTotal: 0,
    grazesTotal: 0,
    lastScoreStep: -999,
    lastEventX: 0,
    lastEventY: 0,
    lastHitKind: 'rock',
    deathReason: '',
    pulseAge: 99, // seconds since the last pulse fired
    events: [],
  };

  function emit(type, x, y, amount, kind) {
    world.events.push({ type, x, y, amount: amount || 0, kind: kind || '' });
    if (type === EVENT.COLLECT || type === EVENT.GRAZE || type === EVENT.DEFLECT || type === EVENT.PULSE) {
      world.lastScoreStep = world.stepCount;
      world.lastEventX = x;
      world.lastEventY = y;
    }
  }

  function bumpCombo() {
    world.combo += 1;
    world.multiplier = multiplierForCombo(world.combo);
  }

  function award(points, x, y) {
    world.score += points;
    if (world.score > world.best) world.best = world.score;
    return points;
  }

  function pickKind() {
    if (rng.chance(0.07)) return 'comet';
    const roll = rng.next();
    if (world.wave >= 4 && roll < 0.2) return 'speeder';
    if (world.wave >= 3 && roll < 0.34) return 'splitter';
    if (world.wave >= 2 && roll < 0.52) return 'drifter';
    return 'rock';
  }

  function spawnAsteroid(angle, kind) {
    const spec = KINDS[kind];
    const speed = speedForWave(world.wave) * spec.speedFactor * rng.range(0.88, 1.12);
    const x = FIELD.coreX + Math.cos(angle) * FIELD.spawnRadius;
    const y = FIELD.coreY + Math.sin(angle) * FIELD.spawnRadius;
    // Aim at the core with a hair of offset so paths feel hand-thrown.
    const aimAngle = Math.atan2(FIELD.coreY - y, FIELD.coreX - x) + rng.range(-0.02, 0.02);
    world.asteroids.push({
      kind,
      x, y,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      radius: spec.radius * rng.range(0.85, 1.15),
      spin: rng.range(-1.6, 1.6),
      rotation: rng.angle(),
      wobblePhase: rng.angle(),
      deflected: false,
      dangerDwell: 0,
      splitDone: false,
      trail: [],
    });
    world.spawnedThisWave += 1;
  }

  function spawnBurst() {
    // A spiral burst: rocks arrive in a rotating ring all at once.
    const count = WAVES.burstBase + world.wave;
    world.burstQueue = count;
    world.burstTimer = 0;
    world.burstSpiral = rng.angle();
  }

  function startWave(wave) {
    world.wave = wave;
    world.spawnedThisWave = 0;
    world.resolvedThisWave = 0;
    world.spawnTimer = 0.55;
    world.bannerText = 'WAVE ' + wave;
    world.bannerFor = 1.6;
    if (wave >= WAVES.burstFromWave) spawnBurst();
    emit(EVENT.WAVE_START, FIELD.coreX, FIELD.coreY - 120, wave);
  }

  function deflectAsteroid(rock, rockAngle) {
    const offset = angleDiff(rockAngle, world.shieldAngle);
    const outAngle = rockAngle + offset * WAVES.aimFactor;
    const inSpeed = Math.hypot(rock.vx, rock.vy);
    const outSpeed = Math.max(WAVES.deflectSpeedFloor, inSpeed * WAVES.deflectSpeedFactor);
    rock.vx = Math.cos(outAngle) * outSpeed;
    rock.vy = Math.sin(outAngle) * outSpeed;
    rock.deflected = true;
    world.deflectsTotal += 1;
    emit(EVENT.DEFLECT, rock.x, rock.y, 0, rock.kind);
    if (rock.dangerDwell > SCORING.grazeDwellSeconds) {
      const points = award(SCORING.grazePoints * world.multiplier * KINDS[rock.kind].points, rock.x, rock.y);
      bumpCombo();
      world.grazesTotal += 1;
      emit(EVENT.GRAZE, rock.x, rock.y, points, rock.kind);
    }
  }

  function collectCheck(rock, rockAngle) {
    const factor = KINDS[rock.kind].points;
    if (isInsideGate(rockAngle)) {
      const points = award(SCORING.collectPoints * world.multiplier * factor, rock.x, rock.y);
      bumpCombo();
      world.collectsTotal += 1;
      emit(EVENT.COLLECT, rock.x, rock.y, points, rock.kind);
    } else {
      const points = award(SCORING.rimMissPoints * factor, rock.x, rock.y);
      emit(EVENT.RIM_MISS, rock.x, rock.y, points, rock.kind);
    }
  }

  function coreHit(rock) {
    world.lives -= 1;
    world.combo = 0;
    world.multiplier = 1;
    world.invulnerableFor = LIVES.invulnerableSeconds;
    world.lastHitKind = rock.kind;
    emit(EVENT.CORE_HIT, rock.x, rock.y, 0, rock.kind);
    if (world.lives <= 0) {
      world.state = 'over';
      world.deathReason = 'a ' + rock.kind + ' slipped past the shield';
      emit(EVENT.GAME_OVER, FIELD.coreX, FIELD.coreY, world.score, rock.kind);
    }
  }

  function resolveRock(rock) {
    world.resolvedThisWave += 1;
    rock.dead = true;
  }

  function splitSplitter(rock) {
    rock.splitDone = true;
    const baseAngle = Math.atan2(rock.vy, rock.vx);
    const speed = Math.hypot(rock.vx, rock.vy) * 1.15;
    for (const side of [-0.32, 0.32]) {
      const a = baseAngle + side;
      world.asteroids.push({
        kind: 'shard',
        x: rock.x, y: rock.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: KINDS.shard.radius,
        spin: rng.range(-3, 3),
        rotation: rng.angle(),
        wobblePhase: 0,
        deflected: false,
        dangerDwell: 0,
        splitDone: true,
        trail: [],
      });
    }
    emit(EVENT.SPLIT, rock.x, rock.y, 0, rock.kind);
  }

  world.startGame = function startGame() {
    world.state = 'playing';
    world.time = 0;
    world.stepCount = 0;
    world.score = 0;
    world.combo = 0;
    world.multiplier = 1;
    world.lives = LIVES.startLives;
    world.pulseCharges = LIVES.startPulseCharges;
    world.asteroids = [];
    world.invulnerableFor = 0;
    world.deflectsTotal = 0;
    world.collectsTotal = 0;
    world.grazesTotal = 0;
    world.lastScoreStep = -999;
    world.pulseAge = 99;
    world.deathReason = '';
    startWave(1);
  };

  world.firePulse = function firePulse() {
    if (world.state !== 'playing' || world.pulseCharges <= 0) return false;
    world.pulseCharges -= 1;
    world.pulseAge = 0;
    let destroyed = 0;
    for (const rock of world.asteroids) {
      const dist = Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY);
      if (!rock.dead && dist <= FIELD.pulseRadius) {
        award(SCORING.pulsePoints * KINDS[rock.kind].points, rock.x, rock.y);
        resolveRock(rock);
        destroyed += 1;
      }
    }
    emit(EVENT.PULSE, FIELD.coreX, FIELD.coreY, destroyed);
    return true;
  };

  world.visibleThreats = function visibleThreats() {
    let count = 0;
    for (const rock of world.asteroids) {
      if (!rock.dead && Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY) < 430) count += 1;
    }
    return count;
  };

  world.incomingCount = function incomingCount() {
    let count = 0;
    for (const rock of world.asteroids) if (!rock.dead && !rock.deflected) count += 1;
    return count;
  };

  world.crowdedCount = function crowdedCount() {
    let count = 0;
    for (const rock of world.asteroids) {
      if (!rock.dead && Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY) <= FIELD.pulseRadius) count += 1;
    }
    return count;
  };

  // Events accumulate across a step (a pulse fired just before the step
  // must still reach fx/audio); callers clear them after reacting.
  world.clearEvents = function clearEvents() {
    world.events = [];
  };

  world.step = function step(dt) {
    if (world.state !== 'playing') return;
    world.time += dt;
    world.stepCount += 1;
    world.pulseAge += dt;
    if (world.invulnerableFor > 0) world.invulnerableFor -= dt;
    if (world.bannerFor > 0) world.bannerFor -= dt;

    // The shield answers in the same frame: it takes the target angle now.
    world.shieldAngle = world.shieldTargetAngle;

    // Spawning: burst queue first, then the steady interval.
    const quota = quotaForWave(world.wave);
    if (world.burstQueue > 0 && world.spawnedThisWave < quota) {
      world.burstTimer -= dt;
      if (world.burstTimer <= 0) {
        world.burstTimer = WAVES.burstInterval;
        world.burstSpiral += 0.61;
        spawnAsteroid(world.burstSpiral, pickKind());
        world.burstQueue -= 1;
      }
    } else if (world.spawnedThisWave < quota) {
      world.spawnTimer -= dt;
      if (world.spawnTimer <= 0) {
        world.spawnTimer = spawnIntervalForWave(world.wave);
        spawnAsteroid(rng.angle(), pickKind());
      }
    }

    for (const rock of world.asteroids) {
      if (rock.dead) continue;
      const dx = rock.x - FIELD.coreX;
      const dy = rock.y - FIELD.coreY;
      const dist = Math.hypot(dx, dy);
      const rockAngle = Math.atan2(dy, dx);

      if (rock.kind === 'drifter' && !rock.deflected) {
        const wobble = Math.sin(world.time * 3.1 + rock.wobblePhase) * 34;
        rock.vx += -Math.sin(rockAngle) * wobble * dt * 2.2;
        rock.vy += Math.cos(rockAngle) * wobble * dt * 2.2;
      }

      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += rock.spin * dt;
      rock.trail.push(rock.x, rock.y);
      if (rock.trail.length > 14) rock.trail.splice(0, 2);

      const ndx = rock.x - FIELD.coreX;
      const ndy = rock.y - FIELD.coreY;
      const ndist = Math.hypot(ndx, ndy);
      const nAngle = Math.atan2(ndy, ndx);
      const radialSpeed = (rock.vx * ndx + rock.vy * ndy) / Math.max(ndist, 1);

      if (!rock.deflected) {
        if (ndist < FIELD.dangerRadius) rock.dangerDwell += dt;

        if (rock.kind === 'splitter' && !rock.splitDone && ndist < 265) {
          splitSplitter(rock);
          resolveRock(rock);
          continue;
        }

        // Shield contact: crossing the orbit inward inside the arc.
        const arcReach = FIELD.shieldHalfArc + rock.radius / FIELD.shieldRadius;
        if (radialSpeed < 0 && Math.abs(ndist - FIELD.shieldRadius) < rock.radius + 7 &&
            Math.abs(angleDiff(nAngle, world.shieldAngle)) <= arcReach) {
          deflectAsteroid(rock, nAngle);
          continue;
        }

        if (ndist < FIELD.coreRadius + rock.radius * 0.72) {
          if (world.invulnerableFor <= 0) coreHit(rock);
          resolveRock(rock);
          continue;
        }
      } else if (dist < FIELD.rimRadius && ndist >= FIELD.rimRadius) {
        collectCheck(rock, nAngle);
        resolveRock(rock);
        continue;
      }

      if (ndist > FIELD.flyByRadius) {
        // Flew by the core and out of the arena: still counts toward the wave.
        resolveRock(rock);
      }
    }
    world.asteroids = world.asteroids.filter((rock) => !rock.dead);

    // Wave clear: quota spawned and everything resolved.
    if (world.state === 'playing' && world.spawnedThisWave >= quota && world.asteroids.length === 0) {
      world.pulseCharges = Math.min(LIVES.maxPulseCharges, world.pulseCharges + 1);
      if (world.wave % LIVES.lifeEveryWaves === 0) {
        world.lives = Math.min(LIVES.maxLives, world.lives + 1);
      }
      emit(EVENT.WAVE_CLEAR, FIELD.coreX, FIELD.coreY - 160, world.wave);
      startWave(world.wave + 1);
    }
  };

  return world;
}
