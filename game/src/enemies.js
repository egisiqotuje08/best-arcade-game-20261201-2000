// NOVA DRIFT
// Enemy and boss behavior.
// Submit ke-3 authorship repair: file composed in-session (content unchanged).
import {
  ARENA, VIEW, ENEMY_KINDS, MINE, EVENTS, bossForWave, maxAlive,
} from './config.js';

const TAU = Math.PI * 2;

export function angleDifference(a, b) {
  return ((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

export function distanceToPlayer(world, enemy) {
  return Math.hypot(enemy.x - world.player.x, enemy.y - world.player.y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function direction(x, y, targetX, targetY) {
  const dx = targetX - x;
  const dy = targetY - y;
  const distance = Math.hypot(dx, dy);
  const length = distance || 1;
  return { x: dx / length, y: dy / length, distance };
}

function steer(entity, vx, vy, dt, rate = 4) {
  const amount = 1 - Math.exp(-rate * dt);
  entity.vx += (vx - entity.vx) * amount;
  entity.vy += (vy - entity.vy) * amount;
}

function clampToArena(entity) {
  entity.x = clamp(entity.x, ARENA.left + entity.radius, ARENA.right - entity.radius);
  entity.y = clamp(entity.y, ARENA.top + entity.radius, ARENA.bottom - entity.radius);
}

function fireBullet(world, x, y, angle, speed, fromBoss = false) {
  world.enemyBullets.push({
    id: world.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    radius: 5, grazed: false, fromBoss,
  });
}

function fireFan(world, source, targetX, targetY, count, speed, spacing, fromBoss) {
  const base = Math.atan2(targetY - source.y, targetX - source.x);
  for (let i = 0; i < count; i++) {
    fireBullet(world, source.x, source.y, base + (i - (count - 1) / 2) * spacing, speed, fromBoss);
  }
}

function fireRing(world, source, count, speed, offset) {
  for (let i = 0; i < count; i++) {
    fireBullet(world, source.x, source.y, offset + i * TAU / count, speed, true);
  }
}

function keepRange(entity, player, spec, dt) {
  const d = direction(entity.x, entity.y, player.x, player.y);
  let vx;
  let vy;
  if (d.distance > spec.keepRange) {
    vx = d.x * spec.speed;
    vy = d.y * spec.speed;
  } else if (d.distance < spec.keepRange - 60) {
    vx = -d.x * spec.speed;
    vy = -d.y * spec.speed;
  } else {
    const sign = entity.orbitDir || 1;
    vx = -d.y * sign * spec.speed * 0.4;
    vy = d.x * sign * spec.speed * 0.4;
  }
  steer(entity, vx, vy, dt);
}

function summonPair(world, boss, kind) {
  const spec = ENEMY_KINDS[kind];
  for (const side of [-1, 1]) {
    const x = clamp(
      boss.x + side * (boss.radius + spec.radius + 4),
      ARENA.left + spec.radius,
      ARENA.right - spec.radius,
    );
    const y = clamp(boss.y, ARENA.top + spec.radius, ARENA.bottom - spec.radius);
    world.enemies.push(createEnemy(kind, x, y, world));
  }
}

export function createEnemy(kind, x, y, world) {
  const spec = ENEMY_KINDS[kind];
  const player = world.player;
  return {
    id: world.nextId++,
    kind, x, y, vx: 0, vy: 0,
    radius: spec.radius, hp: spec.hp, maxHp: spec.hp, speed: spec.speed, score: spec.score,
    rotation: world.rng.range(0, TAU), spin: world.rng.range(-1.4, 1.4),
    age: 0, state: 'chase', stateTimer: 0,
    fireTimer: spec.fireEvery ? world.rng.range(0.6, 1) * spec.fireEvery : 0,
    spawnTimer: spec.spawnEvery ? world.rng.range(0.6, 1) * spec.spawnEvery : 0,
    mineTimer: spec.mineEvery ? world.rng.range(0.6, 1) * spec.mineEvery : 0,
    swayPhase: world.rng.range(0, TAU), orbitDir: world.rng.sign(),
    shieldAngle: Math.atan2(player.y - y, player.x - x),
    flash: 0, grazed: false, seedPhase: world.rng.range(0, TAU),
    fromHive: false, wanderX: NaN, wanderY: NaN, wanderTimer: 0,
  };
}

export function stepEnemy(world, enemy, dt) {
  const spec = ENEMY_KINDS[enemy.kind];
  if (!spec) return;

  const player = world.player;
  enemy.age += dt;
  enemy.flash = Math.max(0, enemy.flash - dt);
  enemy.rotation += enemy.spin * dt;

  switch (enemy.kind) {
    case 'stinger':
    case 'shard':
    case 'burster':
    case 'weaver': {
      const d = direction(enemy.x, enemy.y, player.x, player.y);
      const sway = enemy.kind === 'weaver'
        ? Math.sin(enemy.age * spec.swayRate + enemy.swayPhase) * spec.swayAmp
        : 0;
      steer(enemy, d.x * spec.speed - d.y * sway, d.y * spec.speed + d.x * sway, dt);
      break;
    }

    case 'lancer':
      keepRange(enemy, player, spec, dt);
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        fireBullet(world, enemy.x, enemy.y, angle, spec.bulletSpeed);
        enemy.fireTimer = spec.fireEvery * world.rng.range(0.85, 1.15);
      }
      break;

    case 'rammer':
      if (enemy.state === 'chase') {
        const d = direction(enemy.x, enemy.y, player.x, player.y);
        steer(enemy, d.x * spec.speed, d.y * spec.speed, dt);
        if (d.distance < spec.lungeRange) {
          enemy.state = 'telegraph';
          enemy.stateTimer = spec.telegraphTime;
          enemy.aimDx = d.x;
          enemy.aimDy = d.y;
          enemy.vx *= 0.2;
          enemy.vy *= 0.2;
        }
      } else if (enemy.state === 'telegraph') {
        enemy.stateTimer -= dt;
        const decay = Math.exp(-8 * dt);
        enemy.vx *= decay;
        enemy.vy *= decay;
        if (enemy.stateTimer <= 0) {
          enemy.state = 'lunge';
          enemy.stateTimer = spec.lungeTime;
          enemy.vx = enemy.aimDx * spec.lungeSpeed;
          enemy.vy = enemy.aimDy * spec.lungeSpeed;
        }
      } else if (enemy.state === 'lunge') {
        enemy.vx = enemy.aimDx * spec.lungeSpeed;
        enemy.vy = enemy.aimDy * spec.lungeSpeed;
        enemy.stateTimer -= dt;
        if (enemy.stateTimer <= 0) {
          enemy.state = 'recover';
          enemy.stateTimer = spec.recoverTime;
        }
      } else {
        const decay = Math.exp(-3 * dt);
        enemy.vx *= decay;
        enemy.vy *= decay;
        enemy.stateTimer -= dt;
        if (enemy.stateTimer <= 0) enemy.state = 'chase';
      }
      break;

    case 'orbiter': {
      const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x)
        + enemy.orbitDir * (spec.speed / spec.orbitRadius) * dt;
      const tx = player.x + Math.cos(angle) * spec.orbitRadius;
      const ty = player.y + Math.sin(angle) * spec.orbitRadius;
      const d = direction(enemy.x, enemy.y, tx, ty);
      const pace = Math.min(spec.speed * 1.4, d.distance * 4);
      steer(enemy, d.x * pace, d.y * pace, dt);
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0) {
        const base = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        for (let i = -1; i <= 1; i++) {
          fireBullet(world, enemy.x, enemy.y, base + i * spec.spread, spec.bulletSpeed);
        }
        enemy.fireTimer = spec.fireEvery * world.rng.range(0.85, 1.15);
      }
      break;
    }

    case 'bastion': {
      const d = direction(enemy.x, enemy.y, player.x, player.y);
      enemy.shieldAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      steer(enemy, d.x * spec.speed, d.y * spec.speed, dt);
      break;
    }

    case 'hive':
      keepRange(enemy, player, spec, dt);
      enemy.spawnTimer -= dt;
      if (enemy.spawnTimer <= 0) {
        const minions = world.enemies.filter((other) => other.fromHive).length;
        if (minions < spec.maxMinions && world.enemies.length < maxAlive(world.wave)) {
          const minion = createEnemy('stinger', enemy.x, enemy.y, world);
          minion.fromHive = true;
          world.enemies.push(minion);
        }
        enemy.spawnTimer = spec.spawnEvery;
      }
      break;

    case 'sower':
      enemy.wanderTimer -= dt;
      if (!Number.isFinite(enemy.wanderX) || enemy.wanderTimer <= 0
        || Math.hypot(enemy.wanderX - enemy.x, enemy.wanderY - enemy.y) < 20) {
        enemy.wanderX = world.rng.range(ARENA.left + enemy.radius, ARENA.right - enemy.radius);
        enemy.wanderY = world.rng.range(ARENA.top + enemy.radius, ARENA.bottom - enemy.radius);
        enemy.wanderTimer = 3;
      }
      {
        const d = direction(enemy.x, enemy.y, enemy.wanderX, enemy.wanderY);
        steer(enemy, d.x * spec.speed, d.y * spec.speed, dt);
      }
      enemy.mineTimer -= dt;
      if (enemy.mineTimer <= 0) {
        world.mines.push({
          id: world.nextId++, x: enemy.x, y: enemy.y, radius: MINE.radius,
          hp: MINE.hp, armTimer: MINE.armTime, life: MINE.lifeSeconds,
        });
        enemy.mineTimer = spec.mineEvery;
      }
      break;
  }

  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  clampToArena(enemy);
}

export function spawnBoss(world) {
  const { spec, tier, hp } = bossForWave(world.wave);
  const boss = {
    id: world.nextId++, kind: 'boss', bossId: spec.id, name: spec.name, tier,
    x: VIEW.width / 2, y: ARENA.top + 90, vx: 0, vy: 0,
    radius: spec.radius, hp, maxHp: hp, age: 0, phase: 1,
    ringTimer: 2, spreadTimer: 1.4, spiralTimer: 0, spiralAngle: 0,
    chargeTimer: 4, summonTimer: 5, burstTimer: 1.8, shieldTimer: 0,
    shieldUp: false, state: 'enter', stateTimer: 0, telegraph: 0,
    chargeDx: 0, chargeDy: 0, rotation: 0, flash: 0, spec,
  };
  world.boss = boss;
  world.events.push({ type: EVENTS.bossStart, name: boss.name, tier: boss.tier });
  return boss;
}

export function stepBoss(world, dt) {
  const boss = world.boss;
  if (!boss) return;

  boss.age += dt;
  boss.flash = Math.max(0, boss.flash - dt);
  const threshold = boss.bossId === 'voidbloom' ? 0.4 : 0.5;
  const phase = boss.hp <= boss.maxHp * threshold ? 2 : 1;
  if (phase !== boss.phase) {
    boss.phase = phase;
    world.events.push({ type: EVENTS.bossPhase, name: boss.name, phase });
  }

  const spec = boss.spec;
  const player = world.player;

  if (boss.bossId === 'warden') {
    boss.x = VIEW.width / 2 + Math.sin(boss.age * 0.35) * 260;
    boss.y = ARENA.top + 110 + Math.sin(boss.age * 0.8) * 24;
    boss.vx = Math.cos(boss.age * 0.35) * 91;
    boss.vy = Math.cos(boss.age * 0.8) * 19.2;

    boss.ringTimer -= dt;
    if (boss.ringTimer <= 0) {
      const count = boss.phase === 2 ? spec.ringCountPhase2 : spec.ringCount;
      fireRing(world, boss, count, spec.bulletSpeed, boss.age * 0.08);
      boss.ringTimer = spec.ringEvery;
    }
    boss.spreadTimer -= dt;
    if (boss.spreadTimer <= 0) {
      fireFan(world, boss, player.x, player.y, spec.spreadCount, spec.bulletSpeed, 0.09, true);
      boss.spreadTimer = spec.spreadEvery;
    }
    if (boss.phase === 2) {
      boss.summonTimer -= dt;
      if (boss.summonTimer <= 0) {
        summonPair(world, boss, 'stinger');
        boss.summonTimer = spec.summonEvery;
      }
    }
  } else if (boss.bossId === 'maelstrom') {
    boss.spiralTimer -= dt;
    if (boss.spiralTimer <= 0) {
      fireBullet(world, boss.x, boss.y, boss.spiralAngle, spec.spiralSpeed, true);
      fireBullet(world, boss.x, boss.y, boss.spiralAngle + Math.PI, spec.spiralSpeed, true);
      boss.spiralAngle += 0.42;
      boss.spiralTimer = spec.spiralEvery * (boss.phase === 2 ? 0.7 : 1);
    }
    if (boss.phase === 2) {
      boss.ringTimer -= dt;
      if (boss.ringTimer <= 0) {
        fireRing(world, boss, 16, spec.spiralSpeed, boss.age * 0.12);
        boss.ringTimer = 4;
      }
    }

    if (boss.state === 'telegraph') {
      boss.vx = 0;
      boss.vy = 0;
      boss.stateTimer -= dt;
      boss.telegraph = Math.max(0, boss.stateTimer);
      if (boss.stateTimer <= 0) {
        boss.state = 'charge';
        boss.stateTimer = 0.7;
        boss.telegraph = 0;
        boss.vx = boss.chargeDx * spec.chargeSpeed;
        boss.vy = boss.chargeDy * spec.chargeSpeed;
      }
    } else if (boss.state === 'charge') {
      boss.vx = boss.chargeDx * spec.chargeSpeed;
      boss.vy = boss.chargeDy * spec.chargeSpeed;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        boss.state = 'move';
        boss.vx *= 0.15;
        boss.vy *= 0.15;
      }
    } else {
      boss.state = 'move';
      const angle = boss.age * 0.25;
      const tx = (ARENA.left + ARENA.right) / 2 + Math.cos(angle) * 180;
      const ty = (ARENA.top + ARENA.bottom) / 2 + Math.sin(angle) * 180;
      const d = direction(boss.x, boss.y, tx, ty);
      boss.vx = d.x * spec.moveSpeed;
      boss.vy = d.y * spec.moveSpeed;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      boss.chargeTimer -= dt;
      if (boss.chargeTimer <= 0) {
        const aim = direction(boss.x, boss.y, player.x, player.y);
        boss.chargeDx = aim.x;
        boss.chargeDy = aim.y;
        boss.state = 'telegraph';
        boss.stateTimer = spec.telegraphTime;
        boss.telegraph = spec.telegraphTime;
        boss.chargeTimer = spec.chargeEvery;
      }
    }
  } else if (boss.bossId === 'voidbloom') {
    boss.x = VIEW.width / 2 + Math.sin(boss.age * 0.22) * 300;
    boss.y = ARENA.top + 170 + Math.sin(boss.age * 0.55) * 40;
    boss.vx = Math.cos(boss.age * 0.22) * 66;
    boss.vy = Math.cos(boss.age * 0.55) * 22;

    boss.shieldTimer = boss.age % spec.shieldCycle;
    boss.shieldUp = boss.shieldTimer < spec.shieldUpTime;
    boss.burstTimer -= dt;
    if (boss.burstTimer <= 0) {
      const base = Math.atan2(player.y - boss.y, player.x - boss.x);
      for (let i = 0; i < spec.burstCount; i++) {
        fireBullet(world, boss.x, boss.y, base + world.rng.range(-0.12, 0.12), spec.bulletSpeed, true);
      }
      boss.burstTimer = spec.burstEvery * (boss.phase === 2 ? 0.75 : 1);
    }
    boss.ringTimer -= dt;
    if (boss.ringTimer <= 0) {
      fireRing(world, boss, spec.ringCount, spec.bulletSpeed, boss.age * 0.07);
      boss.ringTimer = spec.ringEvery;
    }
    boss.summonTimer -= dt;
    if (boss.summonTimer <= 0) {
      summonPair(world, boss, 'weaver');
      boss.summonTimer = spec.summonEvery;
    }
  }

  clampToArena(boss);
}

export function damageEnemy(world, enemy, dmg, fromX, fromY) {
  if (enemy.kind === 'bastion') {
    const spec = ENEMY_KINDS.bastion;
    const hitAngle = Math.atan2(fromY - enemy.y, fromX - enemy.x);
    if (Math.abs(angleDifference(hitAngle, enemy.shieldAngle)) <= spec.shieldHalfArc) {
      world.events.push({ type: EVENTS.shieldBlock, x: enemy.x, y: enemy.y });
      return 'blocked';
    }
  }

  if (enemy.kind === 'boss' && enemy.bossId === 'voidbloom' && enemy.shieldUp) {
    world.events.push({ type: EVENTS.shieldBlock, x: enemy.x, y: enemy.y });
    return 'blocked';
  }

  enemy.hp -= dmg;
  enemy.flash = 0.08;
  world.events.push({ type: EVENTS.enemyHit, x: enemy.x, y: enemy.y, kind: enemy.kind });
  return enemy.hp <= 0 ? 'dead' : 'hit';
}
