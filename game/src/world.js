// AEGIS ORBIT — the rules of the game, with no drawing and no DOM.
// One job: advance the simulation one fixed step and report what happened
// as events. The browser loop and the headless soak tests both drive this.

import { ARENA, CENTER, GATES, RULES, SCORE, ASTEROID_KINDS, waveQuota, spawnInterval, baseSpeed } from './config.js';
import { createRandom } from './random.js';

export const EVENT_DEFLECT = 'deflect';
export const EVENT_COLLECT = 'collect';
export const EVENT_GRAZE = 'graze';
export const EVENT_ESCAPE = 'escape';
export const EVENT_CORE_HIT = 'coreHit';
export const EVENT_PULSE = 'pulse';
export const EVENT_SPLIT = 'split';
export const EVENT_WAVE_CLEAR = 'waveClear';
export const EVENT_GAME_OVER = 'gameOver';

export function createWorld(seed) {
  return {
    random: createRandom(seed),
    time: 0,
    phase: 'title',
    score: 0,
    best: 0,
    lives: RULES.startLives,
    wave: 1,
    combo: 0,
    multiplier: 1,
    pulseCharges: RULES.startPulseCharges,
    shieldAngle: -Math.PI / 2,
    asteroids: [],
    events: [],
    nextAsteroidId: 1,
    spawnTimer: 0.4,
    burstTimer: 12,
    waveResolved: 0,
    invulnerableFor: 0,
    bannerFor: 0,
    stats: { deflected: 0, collected: 0, grazed: 0, pulsed: 0, coreHits: 0, escaped: 0 },
  };
}

export function startGame(world) {
  world.phase = 'playing';
  world.time = 0;
  world.score = 0;
  world.lives = RULES.startLives;
  world.wave = 1;
  world.combo = 0;
  world.multiplier = 1;
  world.pulseCharges = RULES.startPulseCharges;
  world.asteroids = [];
  world.events = [];
  world.spawnTimer = 0.4;
  world.burstTimer = 12;
  world.waveResolved = 0;
  world.invulnerableFor = 0;
  world.bannerFor = 1.6;
  world.stats = { deflected: 0, collected: 0, grazed: 0, pulsed: 0, coreHits: 0, escaped: 0 };
}

export function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function asteroidDistance(asteroid) {
  const dx = asteroid.x - CENTER.x;
  const dy = asteroid.y - CENTER.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function asteroidAngle(asteroid) {
  return Math.atan2(asteroid.y - CENTER.y, asteroid.x - CENTER.x);
}

function bumpCombo(world) {
  world.combo += 1;
  world.multiplier = Math.min(SCORE.maxMultiplier, 1 + Math.floor(world.combo / SCORE.comboPerStep));
}

function resetCombo(world) {
  world.combo = 0;
  world.multiplier = 1;
}

function pickKind(world) {
  const entries = [{ value: 'rock', weight: 46 }, { value: 'comet', weight: 5 }];
  if (world.wave >= 2) entries.push({ value: 'drifter', weight: 20 });
  if (world.wave >= 3) entries.push({ value: 'splitter', weight: 15 });
  if (world.wave >= 4) entries.push({ value: 'speeder', weight: 14 });
  return world.random.pickWeighted(entries);
}

function spawnAsteroid(world, angle, kind) {
  const spec = ASTEROID_KINDS[kind];
  const x = CENTER.x + Math.cos(angle) * ARENA.spawnRadius;
  const y = CENTER.y + Math.sin(angle) * ARENA.spawnRadius;
  const aim = angle + Math.PI + world.random.range(-0.055, 0.055);
  const speed = baseSpeed(world.wave) * spec.speedFactor * world.random.range(0.9, 1.1);
  world.asteroids.push({
    id: world.nextAsteroidId++,
    kind,
    x,
    y,
    vx: Math.cos(aim) * speed,
    vy: Math.sin(aim) * speed,
    radius: spec.radius * world.random.range(0.85, 1.2),
    spin: world.random.range(-1.6, 1.6),
    rotation: world.random.range(0, Math.PI * 2),
    wobblePhase: world.random.range(0, Math.PI * 2),
    state: 'in',
    dangerTime: 0,
    wasExposed: false,
    previousDistance: ARENA.spawnRadius,
    splitDone: false,
    pointsFactor: kind === 'comet' ? SCORE.cometFactor : 1,
  });
}

function spawnBurst(world) {
  const count = 6 + Math.floor(world.wave / 2);
  const start = world.random.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    spawnAsteroid(world, start + i * 0.42, pickKind(world));
  }
}

function deflectAsteroid(world, asteroid) {
  const angle = asteroidAngle(asteroid);
  const offset = angleDifference(angle, world.shieldAngle);
  const outAngle = angle + offset * RULES.aimGain;
  const speedNow = Math.sqrt(asteroid.vx * asteroid.vx + asteroid.vy * asteroid.vy);
  const speed = Math.max(speedNow * RULES.deflectSpeedBoost, RULES.deflectMinSpeed);
  asteroid.vx = Math.cos(outAngle) * speed;
  asteroid.vy = Math.sin(outAngle) * speed;
  asteroid.state = 'out';
  world.stats.deflected += 1;
  world.events.push({ type: EVENT_DEFLECT, x: asteroid.x, y: asteroid.y, points: 0 });
  // A graze pays only for a genuine late save: the asteroid crossed the
  // danger ring while the shield was pointed elsewhere, and the player
  // rotated in to catch it at the last moment.
  if (asteroid.wasExposed && asteroid.dangerTime > RULES.grazeDangerSeconds) {
    const points = SCORE.graze * world.multiplier * asteroid.pointsFactor;
    world.score += points;
    world.stats.grazed += 1;
    bumpCombo(world);
    world.events.push({ type: EVENT_GRAZE, x: asteroid.x, y: asteroid.y, points });
  }
}

function gateAt(angle) {
  for (const gate of GATES) {
    if (Math.abs(angleDifference(angle, gate.angle)) <= gate.halfWidth) return gate;
  }
  return null;
}

function collectCheck(world, asteroid, distance) {
  if (asteroid.state !== 'out') return false;
  if (asteroid.previousDistance < ARENA.rimRadius && distance >= ARENA.rimRadius) {
    const gate = gateAt(asteroidAngle(asteroid));
    if (gate) {
      const points = SCORE.collect * world.multiplier * asteroid.pointsFactor;
      world.score += points;
      world.stats.collected += 1;
      bumpCombo(world);
      world.events.push({ type: EVENT_COLLECT, x: asteroid.x, y: asteroid.y, points });
    } else {
      world.score += SCORE.escape;
      world.stats.escaped += 1;
      world.events.push({ type: EVENT_ESCAPE, x: asteroid.x, y: asteroid.y, points: SCORE.escape });
    }
    world.waveResolved += 1;
    return true;
  }
  return false;
}

function coreHitCheck(world, asteroid, distance) {
  if (asteroid.state !== 'in') return false;
  if (distance > ARENA.coreRadius + asteroid.radius * 0.72) return false;
  world.waveResolved += 1;
  if (world.invulnerableFor > 0) return true;
  world.lives -= 1;
  world.stats.coreHits += 1;
  resetCombo(world);
  world.invulnerableFor = RULES.invulnerableSeconds;
  world.events.push({
    type: EVENT_CORE_HIT,
    x: asteroid.x,
    y: asteroid.y,
    points: 0,
    reason: 'asteroid slipped past the shield ring',
  });
  if (world.lives <= 0) {
    world.phase = 'over';
    world.best = Math.max(world.best, world.score);
    world.events.push({ type: EVENT_GAME_OVER, x: CENTER.x, y: CENTER.y, points: world.score });
  }
  return true;
}

function splitCheck(world, asteroid, distance) {
  if (asteroid.kind !== 'splitter' || asteroid.splitDone || asteroid.state !== 'in') return false;
  if (distance > ARENA.splitRadius) return false;
  asteroid.splitDone = true;
  const angle = asteroidAngle(asteroid);
  for (const lean of [-0.13, 0.13]) {
    const shardAngle = angle + lean;
    const speed = baseSpeed(world.wave) * ASTEROID_KINDS.shard.speedFactor;
    world.asteroids.push({
      id: world.nextAsteroidId++,
      kind: 'shard',
      x: CENTER.x + Math.cos(shardAngle) * distance,
      y: CENTER.y + Math.sin(shardAngle) * distance,
      vx: Math.cos(shardAngle + Math.PI) * speed,
      vy: Math.sin(shardAngle + Math.PI) * speed,
      radius: ASTEROID_KINDS.shard.radius,
      spin: world.random.range(-3, 3),
      rotation: world.random.range(0, Math.PI * 2),
      wobblePhase: 0,
      state: 'in',
      dangerTime: 0,
      previousDistance: distance,
      splitDone: true,
      pointsFactor: 1,
    });
  }
  world.waveResolved += 1;
  world.events.push({ type: EVENT_SPLIT, x: asteroid.x, y: asteroid.y, points: 0 });
  return true;
}

function firePulse(world) {
  if (world.pulseCharges <= 0) return;
  world.pulseCharges -= 1;
  let kills = 0;
  world.asteroids = world.asteroids.filter((asteroid) => {
    if (asteroidDistance(asteroid) <= ARENA.pulseRadius) {
      kills += 1;
      world.waveResolved += 1;
      return false;
    }
    return true;
  });
  world.score += kills * SCORE.pulseKill;
  world.stats.pulsed += kills;
  world.events.push({ type: EVENT_PULSE, x: CENTER.x, y: CENTER.y, points: kills * SCORE.pulseKill, kills });
}

function advanceWaveIfReady(world) {
  if (world.waveResolved < waveQuota(world.wave)) return;
  world.wave += 1;
  world.waveResolved = 0;
  world.pulseCharges = Math.min(RULES.maxPulseCharges, world.pulseCharges + 1);
  if (world.wave % RULES.lifeEveryWaves === 0) {
    world.lives = Math.min(RULES.maxLives, world.lives + 1);
  }
  world.bannerFor = 1.6;
  world.events.push({ type: EVENT_WAVE_CLEAR, x: CENTER.x, y: CENTER.y, points: 0, wave: world.wave });
}

export function stepWorld(world, dt, input) {
  world.events = [];
  if (world.phase !== 'playing') return;
  world.time += dt;
  world.shieldAngle = input.shieldAngle;
  if (world.invulnerableFor > 0) world.invulnerableFor -= dt;
  if (world.bannerFor > 0) world.bannerFor -= dt;
  if (input.pulse) firePulse(world);

  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0) {
    spawnAsteroid(world, world.random.range(0, Math.PI * 2), pickKind(world));
    world.spawnTimer = spawnInterval(world.wave) * world.random.range(0.75, 1.25);
  }
  if (world.wave >= 5) {
    world.burstTimer -= dt;
    if (world.burstTimer <= 0) {
      spawnBurst(world);
      world.burstTimer = world.random.range(13, 17);
    }
  }

  const survivors = [];
  for (const asteroid of world.asteroids) {
    asteroid.previousDistance = asteroidDistance(asteroid);
    if (asteroid.kind === 'drifter' && asteroid.state === 'in') {
      asteroid.wobblePhase += dt * 3.1;
      const angle = asteroidAngle(asteroid);
      const sway = Math.sin(asteroid.wobblePhase) * 30 * dt;
      asteroid.x += -Math.sin(angle) * sway;
      asteroid.y += Math.cos(angle) * sway;
    }
    asteroid.x += asteroid.vx * dt;
    asteroid.y += asteroid.vy * dt;
    asteroid.rotation += asteroid.spin * dt;
    const distance = asteroidDistance(asteroid);
    if (asteroid.state === 'in' && distance < ARENA.dangerRadius) {
      asteroid.dangerTime += dt;
      const offShield = Math.abs(angleDifference(asteroidAngle(asteroid), world.shieldAngle)) > ARENA.shieldArcHalf;
      if (offShield) asteroid.wasExposed = true;
    }

    if (splitCheck(world, asteroid, distance)) continue;
    if (coreHitCheck(world, asteroid, distance)) continue;

    if (asteroid.state === 'in') {
      const radialIn = distance < asteroid.previousDistance;
      const inShieldBand = distance >= ARENA.shieldRadius - 18 && distance <= ARENA.shieldRadius + 20;
      const angularReach = ARENA.shieldArcHalf + Math.atan2(asteroid.radius, Math.max(distance, 1)) * 0.7;
      const onShield = Math.abs(angleDifference(asteroidAngle(asteroid), world.shieldAngle)) <= angularReach;
      if (radialIn && inShieldBand && onShield) deflectAsteroid(world, asteroid);
    }

    if (collectCheck(world, asteroid, distance)) continue;
    if (distance > ARENA.removeRadius) {
      world.waveResolved += 1;
      continue;
    }
    survivors.push(asteroid);
  }
  world.asteroids = survivors;
  advanceWaveIfReady(world);
}

export function visibleThreats(world) {
  return world.asteroids.filter((asteroid) => asteroidDistance(asteroid) < 445).length;
}

export function crowdedNearCore(world) {
  return world.asteroids.filter((asteroid) => asteroidDistance(asteroid) < ARENA.pulseRadius).length;
}
