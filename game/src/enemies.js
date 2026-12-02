// NOVA DRIFT
// Enemy roster behavior and the three boss machines.
// Every hostile steers itself here; the world only asks each one to take a step.

import {
  ARENA, ENEMY_KINDS, EVENTS, MINE, bossForWave,
} from './config.js';

const TAU = Math.PI * 2;
const ENEMY_BULLET_RADIUS = 5;

// Smallest signed turn from angle b to angle a, wrapped into [-PI, PI].
export function angleDifference(a, b) {
  let diff = (a - b) % TAU;
  if (diff > Math.PI) diff -= TAU;
  if (diff < -Math.PI) diff += TAU;
  return diff;
}

export function distanceToPlayer(world, enemy) {
  const dx = world.player.x - enemy.x;
  const dy = world.player.y - enemy.y;
  return Math.hypot(dx, dy);
}

function angleToPlayer(world, enemy) {
  return Math.atan2(world.player.y - enemy.y, world.player.x - enemy.x);
}

function clampToArena(body, margin) {
  body.x = Math.max(ARENA.left + margin, Math.min(ARENA.right - margin, body.x));
  body.y = Math.max(ARENA.top + margin, Math.min(ARENA.bottom - margin, body.y));
}

function turnToward(current, target, maxTurn) {
  const diff = angleDifference(target, current);
  const step = Math.max(-maxTurn, Math.min(maxTurn, diff));
  return current + step;
}

function emit(world, event) {
  world.events.push(event);
}

// Build one hostile of the requested kind at a position. The world supplies
// identity and randomness so a run stays reproducible from its seed.
export function createEnemy(kind, x, y, world) {
  const spec = ENEMY_KINDS[kind] || ENEMY_KINDS.stinger;
  const wave = Math.max(1, world.wave || 1);
  const speedScale = Math.min(1.22, 1 + (wave - 1) * 0.012);
  const tankBonus = (kind === 'bastion' || kind === 'hive')
    ? Math.floor((wave - 1) / 5)
    : 0;
  const enemy = {
    id: world.nextId++,
    kind,
    name: spec.name,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: spec.radius,
    hp: spec.hp + tankBonus,
    maxHp: spec.hp + tankBonus,
    speed: spec.speed * speedScale,
    score: spec.score,
    color: spec.color,
    edge: spec.edge,
    sides: spec.sides,
    angle: 0,
    t: 0,
    phase: world.rng.range(0, TAU),
    fireT: world.rng.range(0.7, 1.6),
    chargeT: 0,
    state: 'chase',
    stateT: 0,
    lungeAngle: 0,
    lungeCooldown: world.rng.range(0.4, 1.1),
    shieldAngle: 0,
    orbitDir: world.rng.sign(),
    spawnT: world.rng.range(1.2, 2.4),
    mineT: world.rng.range(0.8, 1.8),
    parentId: 0,
    graceFor: 0,
    dashMark: -1,
    dead: false,
    rewarded: false,
  };
  enemy.angle = angleToPlayer(world, enemy);
  enemy.shieldAngle = enemy.angle;
  return enemy;
}

function fireEnemyBullet(world, x, y, angle, speed, sourceName, sourceKind) {
  world.enemyBullets.push({
    id: world.nextId++,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: ENEMY_BULLET_RADIUS,
    life: 6,
    grazed: false,
    dashMark: -1,
    source: sourceName,
    sourceKind,
    dead: false,
  });
}

function chaseVelocity(world, enemy, speedScale = 1) {
  const angle = angleToPlayer(world, enemy);
  return {
    vx: Math.cos(angle) * enemy.speed * speedScale,
    vy: Math.sin(angle) * enemy.speed * speedScale,
    angle,
  };
}

function separateFromNeighbours(world, enemy, dt) {
  let pushX = 0;
  let pushY = 0;
  for (const other of world.enemies) {
    if (other === enemy || other.dead) continue;
    const dx = enemy.x - other.x;
    const dy = enemy.y - other.y;
    const dist = Math.hypot(dx, dy);
    const wanted = enemy.radius + other.radius + 6;
    if (dist > 0.01 && dist < wanted) {
      const force = (wanted - dist) / wanted;
      pushX += (dx / dist) * force * 90;
      pushY += (dy / dist) * force * 90;
    }
  }
  enemy.x += pushX * dt;
  enemy.y += pushY * dt;
}

function integrate(enemy, dt) {
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  clampToArena(enemy, enemy.radius * 0.4);
}

// Plain pursuit with a small personal wobble so packs do not move as one blob.
function stepChaser(world, enemy, dt, wobble) {
  const seek = chaseVelocity(world, enemy);
  const sway = Math.sin(enemy.t * 2.1 + enemy.phase) * wobble;
  const perpX = -Math.sin(seek.angle);
  const perpY = Math.cos(seek.angle);
  enemy.vx = seek.vx + perpX * sway;
  enemy.vy = seek.vy + perpY * sway;
  enemy.angle = seek.angle;
  integrate(enemy, dt);
}

// Shards curve harder as they age, which makes a fresh split feel alive.
function stepShard(world, enemy, dt) {
  const seek = chaseVelocity(world, enemy);
  const bend = Math.min(1, enemy.t * 2.4);
  enemy.vx += (seek.vx - enemy.vx) * Math.min(1, dt * (2 + bend * 5));
  enemy.vy += (seek.vy - enemy.vy) * Math.min(1, dt * (2 + bend * 5));
  enemy.angle = Math.atan2(enemy.vy, enemy.vx);
  integrate(enemy, dt);
}

// Weaver rides a sine lane across its pursuit line.
function stepWeaver(world, enemy, dt) {
  const spec = ENEMY_KINDS.weaver;
  const seek = chaseVelocity(world, enemy);
  const lane = Math.cos(enemy.t * spec.swayRate + enemy.phase) * spec.swayAmp;
  enemy.vx = seek.vx - Math.sin(seek.angle) * lane * 2.2;
  enemy.vy = seek.vy + Math.cos(seek.angle) * lane * 2.2;
  enemy.angle = seek.angle + Math.sin(enemy.t * spec.swayRate + enemy.phase) * 0.4;
  integrate(enemy, dt);
}

// Lancer holds its firing shelf, strafes slowly, and flashes before a shot.
function stepLancer(world, enemy, dt) {
  const spec = ENEMY_KINDS.lancer;
  const dist = distanceToPlayer(world, enemy);
  const seek = chaseVelocity(world, enemy);
  let radial = 0;
  if (dist > spec.keepRange + 24) radial = 1;
  else if (dist < spec.keepRange - 44) radial = -0.85;
  const strafe = enemy.orbitDir * enemy.speed * 0.45;
  enemy.vx = seek.vx * radial - Math.sin(seek.angle) * strafe;
  enemy.vy = seek.vy * radial + Math.cos(seek.angle) * strafe;
  enemy.angle = seek.angle;
  integrate(enemy, dt);

  enemy.fireT -= dt;
  enemy.chargeT = enemy.fireT < 0.35 ? 0.35 - Math.max(0, enemy.fireT) : 0;
  if (enemy.fireT <= 0) {
    enemy.fireT = spec.fireEvery * world.rng.range(0.88, 1.12);
    enemy.chargeT = 0;
    fireEnemyBullet(
      world, enemy.x, enemy.y, seek.angle, spec.bulletSpeed, enemy.name, enemy.kind,
    );
  }
}

// Rammer: stalk, paint a warning line, then commit to one straight lunge.
function stepRammer(world, enemy, dt) {
  const spec = ENEMY_KINDS.rammer;
  enemy.stateT -= dt;
  enemy.lungeCooldown -= dt;

  if (enemy.state === 'chase') {
    const seek = chaseVelocity(world, enemy);
    enemy.vx = seek.vx;
    enemy.vy = seek.vy;
    enemy.angle = seek.angle;
    integrate(enemy, dt);
    if (distanceToPlayer(world, enemy) <= spec.lungeRange && enemy.lungeCooldown <= 0) {
      enemy.state = 'telegraph';
      enemy.stateT = spec.telegraphTime;
      enemy.lungeAngle = seek.angle;
    }
    return;
  }

  if (enemy.state === 'telegraph') {
    const target = angleToPlayer(world, enemy);
    enemy.lungeAngle = turnToward(enemy.lungeAngle, target, dt * 2.4);
    enemy.angle = enemy.lungeAngle;
    enemy.vx *= Math.max(0, 1 - dt * 6);
    enemy.vy *= Math.max(0, 1 - dt * 6);
    integrate(enemy, dt);
    if (enemy.stateT <= 0) {
      enemy.state = 'lunge';
      enemy.stateT = spec.lungeTime;
      enemy.vx = Math.cos(enemy.lungeAngle) * spec.lungeSpeed;
      enemy.vy = Math.sin(enemy.lungeAngle) * spec.lungeSpeed;
    }
    return;
  }

  if (enemy.state === 'lunge') {
    enemy.angle = enemy.lungeAngle;
    integrate(enemy, dt);
    if (enemy.stateT <= 0) {
      enemy.state = 'recover';
      enemy.stateT = spec.recoverTime;
    }
    return;
  }

  // Recovering: drift slowly while the drive cools down.
  const seek = chaseVelocity(world, enemy, 0.35);
  enemy.vx = seek.vx;
  enemy.vy = seek.vy;
  enemy.angle = seek.angle;
  integrate(enemy, dt);
  if (enemy.stateT <= 0) {
    enemy.state = 'chase';
    enemy.lungeCooldown = world.rng.range(0.5, 1.0);
  }
}

// Orbiter circles the player at a fixed shelf and answers with a triple fan.
function stepOrbiter(world, enemy, dt) {
  const spec = ENEMY_KINDS.orbiter;
  const dist = distanceToPlayer(world, enemy);
  const seek = chaseVelocity(world, enemy);
  const radialError = (dist - spec.orbitRadius) / spec.orbitRadius;
  const radial = Math.max(-1, Math.min(1, radialError * 2.4));
  const tangent = enemy.orbitDir * enemy.speed;
  enemy.vx = seek.vx * radial - Math.sin(seek.angle) * tangent;
  enemy.vy = seek.vy * radial + Math.cos(seek.angle) * tangent;
  enemy.angle = seek.angle;
  integrate(enemy, dt);

  enemy.fireT -= dt;
  enemy.chargeT = enemy.fireT < 0.3 ? 0.3 - Math.max(0, enemy.fireT) : 0;
  if (enemy.fireT <= 0) {
    enemy.fireT = spec.fireEvery * world.rng.range(0.9, 1.1);
    enemy.chargeT = 0;
    for (const offset of [-spec.spread, 0, spec.spread]) {
      fireEnemyBullet(
        world, enemy.x, enemy.y, seek.angle + offset, spec.bulletSpeed,
        enemy.name, enemy.kind,
      );
    }
  }
}

// Bastion crawls forward behind a shield that turns at a beatable rate.
function stepBastion(world, enemy, dt) {
  const seek = chaseVelocity(world, enemy);
  enemy.vx = seek.vx;
  enemy.vy = seek.vy;
  enemy.angle = seek.angle;
  enemy.shieldAngle = turnToward(enemy.shieldAngle, seek.angle, dt * 1.55);
  integrate(enemy, dt);
}

function countMinions(world, hive) {
  let count = 0;
  for (const other of world.enemies) {
    if (!other.dead && other.parentId === hive.id) count += 1;
  }
  return count;
}

// Hive keeps its distance and buds fresh hunters while it survives.
function stepHive(world, enemy, dt) {
  const spec = ENEMY_KINDS.hive;
  const dist = distanceToPlayer(world, enemy);
  const seek = chaseVelocity(world, enemy);
  let radial = 0;
  if (dist > spec.keepRange + 30) radial = 1;
  else if (dist < spec.keepRange - 50) radial = -0.8;
  enemy.vx = seek.vx * radial;
  enemy.vy = seek.vy * radial;
  enemy.angle += dt * 0.7;
  integrate(enemy, dt);

  enemy.spawnT -= dt;
  if (enemy.spawnT <= 0) {
    enemy.spawnT = spec.spawnEvery;
    if (countMinions(world, enemy) < spec.maxMinions && world.enemies.length < 40) {
      const kind = world.rng.chance(0.65) ? 'stinger' : 'shard';
      const minion = createEnemy(kind, enemy.x, enemy.y, world);
      minion.parentId = enemy.id;
      minion.graceFor = 0.25;
      const burstAngle = world.rng.range(0, TAU);
      minion.vx = Math.cos(burstAngle) * 130;
      minion.vy = Math.sin(burstAngle) * 130;
      world.enemies.push(minion);
      emit(world, { type: EVENTS.spawnTelegraph, x: enemy.x, y: enemy.y, kind });
    }
  }
}

// Sower wanders the midfield and seeds mines behind it.
function stepSower(world, enemy, dt) {
  const spec = ENEMY_KINDS.sower;
  const dist = distanceToPlayer(world, enemy);
  const seek = chaseVelocity(world, enemy);
  const wander = Math.sin(enemy.t * 0.9 + enemy.phase) * 0.55;
  const radial = dist > 210 ? 1 : dist < 150 ? -0.7 : 0.15;
  enemy.vx = seek.vx * radial - Math.sin(seek.angle) * enemy.speed * wander;
  enemy.vy = seek.vy * radial + Math.cos(seek.angle) * enemy.speed * wander;
  enemy.angle = seek.angle;
  integrate(enemy, dt);

  enemy.mineT -= dt;
  if (enemy.mineT <= 0) {
    enemy.mineT = spec.mineEvery * world.rng.range(0.85, 1.15);
    if (world.mines.length < 26) {
      world.mines.push({
        id: world.nextId++,
        x: enemy.x,
        y: enemy.y,
        radius: MINE.radius,
        hp: MINE.hp,
        armT: MINE.armTime,
        life: MINE.lifeSeconds,
        t: 0,
        source: enemy.name,
        dead: false,
      });
    }
  }
}

export function stepEnemy(world, enemy, dt) {
  if (enemy.dead) return;
  enemy.t += dt;
  if (enemy.graceFor > 0) enemy.graceFor = Math.max(0, enemy.graceFor - dt);

  switch (enemy.kind) {
    case 'weaver':
      stepWeaver(world, enemy, dt);
      break;
    case 'shard':
      stepShard(world, enemy, dt);
      break;
    case 'lancer':
      stepLancer(world, enemy, dt);
      break;
    case 'rammer':
      stepRammer(world, enemy, dt);
      break;
    case 'orbiter':
      stepOrbiter(world, enemy, dt);
      break;
    case 'bastion':
      stepBastion(world, enemy, dt);
      break;
    case 'hive':
      stepHive(world, enemy, dt);
      break;
    case 'sower':
      stepSower(world, enemy, dt);
      break;
    case 'burster':
      stepChaser(world, enemy, dt, 8);
      break;
    default:
      stepChaser(world, enemy, dt, 14);
      break;
  }

  separateFromNeighbours(world, enemy, dt);
  clampToArena(enemy, enemy.radius * 0.4);
}

function spawnShards(world, burster) {
  const spec = ENEMY_KINDS.burster;
  for (let i = 0; i < spec.shardCount; i += 1) {
    const angle = (i / spec.shardCount) * TAU + world.rng.range(-0.3, 0.3);
    const shard = createEnemy('shard', burster.x, burster.y, world);
    shard.vx = Math.cos(angle) * 190;
    shard.vy = Math.sin(angle) * 190;
    shard.graceFor = 0.18;
    world.enemies.push(shard);
  }
}

// Apply damage from a source point. Returns 'blocked' when a shield eats the
// shot, 'hit' when the hull takes it, and 'dead' on the killing blow.
export function damageEnemy(world, enemy, dmg, fromX, fromY, opts = {}) {
  if (enemy.dead) return 'dead';
  if (enemy.graceFor > 0 && !opts.bypassGrace) return 'blocked';

  if (enemy.kind === 'bastion' && !opts.bypassShield) {
    const incoming = Math.atan2(fromY - enemy.y, fromX - enemy.x);
    const offset = Math.abs(angleDifference(incoming, enemy.shieldAngle));
    if (offset <= ENEMY_KINDS.bastion.shieldHalfArc) {
      emit(world, { type: EVENTS.shieldBlock, x: enemy.x, y: enemy.y });
      return 'blocked';
    }
  }

  enemy.hp -= dmg;
  emit(world, { type: EVENTS.enemyHit, x: enemy.x, y: enemy.y });
  if (enemy.hp <= 0) {
    enemy.dead = true;
    if (enemy.kind === 'burster') spawnShards(world, enemy);
    return 'dead';
  }
  return 'hit';
}

// ---------------------------------------------------------------------------
// Bosses
// ---------------------------------------------------------------------------

export function spawnBoss(world) {
  const { spec, tier, hp } = bossForWave(world.wave);
  const boss = {
    id: world.nextId++,
    kind: 'boss',
    specId: spec.id,
    name: spec.name,
    spec,
    tier,
    x: (ARENA.left + ARENA.right) / 2,
    y: ARENA.top + 150,
    vx: 0,
    vy: 0,
    radius: spec.radius,
    hp,
    maxHp: hp,
    color: spec.color,
    edge: spec.edge,
    sides: spec.sides,
    angle: 0,
    t: 0,
    phase: 1,
    ringT: 1.6,
    spreadT: 1.1,
    summonT: 3.2,
    spiralT: 0.2,
    spiralAngle: 0,
    burstT: 1.4,
    chargeT: 3.4,
    chargeState: 'idle',
    chargeAngle: 0,
    chargeLeft: 0,
    shieldT: 0,
    shieldUp: false,
    orbitDir: world.rng.sign(),
    dashMark: -1,
    dead: false,
    rewarded: false,
  };
  world.boss = boss;
  emit(world, { type: EVENTS.bossStart, x: boss.x, y: boss.y, name: boss.name });
  return boss;
}

function bossAngleToPlayer(world, boss) {
  return Math.atan2(world.player.y - boss.y, world.player.x - boss.x);
}

function bossDistance(world, boss) {
  return Math.hypot(world.player.x - boss.x, world.player.y - boss.y);
}

// Bosses hover on a shelf around the player instead of sitting still.
function moveBossOnShelf(world, boss, dt, shelf, speedScale = 1) {
  const dist = bossDistance(world, boss);
  const angle = bossAngleToPlayer(world, boss);
  const speed = boss.spec.moveSpeed * speedScale * (boss.phase === 2 ? 1.3 : 1);
  const radial = Math.max(-1, Math.min(1, ((dist - shelf) / shelf) * 2.2));
  boss.vx = Math.cos(angle) * speed * radial - Math.sin(angle) * speed * boss.orbitDir * 0.55;
  boss.vy = Math.sin(angle) * speed * radial + Math.cos(angle) * speed * boss.orbitDir * 0.55;
  boss.x += boss.vx * dt;
  boss.y += boss.vy * dt;
  clampToArena(boss, boss.radius * 0.6);
  boss.angle += dt * (boss.phase === 2 ? 0.9 : 0.55);
}

function bossRing(world, boss, count, speed, phaseOffset = 0) {
  for (let i = 0; i < count; i += 1) {
    const angle = phaseOffset + (i / count) * TAU;
    fireEnemyBullet(
      world,
      boss.x + Math.cos(angle) * boss.radius * 0.7,
      boss.y + Math.sin(angle) * boss.radius * 0.7,
      angle,
      speed,
      boss.name,
      'boss',
    );
  }
}

function bossFan(world, boss, count, spreadStep, speed) {
  const base = bossAngleToPlayer(world, boss);
  const middle = (count - 1) / 2;
  for (let i = 0; i < count; i += 1) {
    fireEnemyBullet(
      world, boss.x, boss.y, base + (i - middle) * spreadStep, speed, boss.name, 'boss',
    );
  }
}

function bossSummon(world, boss, kinds) {
  for (const kind of kinds) {
    const angle = world.rng.range(0, TAU);
    const x = boss.x + Math.cos(angle) * (boss.radius + 34);
    const y = boss.y + Math.sin(angle) * (boss.radius + 34);
    const minion = createEnemy(kind, x, y, world);
    minion.graceFor = 0.3;
    world.enemies.push(minion);
    emit(world, { type: EVENTS.spawnTelegraph, x, y, kind });
  }
}

function stepWarden(world, boss, dt) {
  const spec = boss.spec;
  moveBossOnShelf(world, boss, dt, 340);

  boss.ringT -= dt;
  if (boss.ringT <= 0) {
    boss.ringT = spec.ringEvery * (boss.phase === 2 ? 0.8 : 1);
    const count = boss.phase === 2 ? spec.ringCountPhase2 : spec.ringCount;
    bossRing(world, boss, count, spec.bulletSpeed, world.rng.range(0, TAU));
  }

  boss.spreadT -= dt;
  if (boss.spreadT <= 0) {
    boss.spreadT = spec.spreadEvery;
    bossFan(world, boss, spec.spreadCount, 0.14, spec.bulletSpeed + 25);
  }

  boss.summonT -= dt;
  if (boss.summonT <= 0) {
    boss.summonT = spec.summonEvery;
    bossSummon(world, boss, boss.phase === 2 ? ['stinger', 'weaver'] : ['stinger', 'stinger']);
  }
}

function stepMaelstrom(world, boss, dt) {
  const spec = boss.spec;

  if (boss.chargeState === 'telegraph') {
    boss.chargeAngle = turnToward(
      boss.chargeAngle, bossAngleToPlayer(world, boss), dt * 1.8,
    );
    boss.vx *= Math.max(0, 1 - dt * 5);
    boss.vy *= Math.max(0, 1 - dt * 5);
    boss.x += boss.vx * dt;
    boss.y += boss.vy * dt;
    boss.chargeLeft -= dt;
    if (boss.chargeLeft <= 0) {
      boss.chargeState = 'charging';
      boss.chargeLeft = 0.72;
      boss.vx = Math.cos(boss.chargeAngle) * spec.chargeSpeed;
      boss.vy = Math.sin(boss.chargeAngle) * spec.chargeSpeed;
    }
  } else if (boss.chargeState === 'charging') {
    boss.x += boss.vx * dt;
    boss.y += boss.vy * dt;
    clampToArena(boss, boss.radius * 0.6);
    boss.chargeLeft -= dt;
    if (boss.chargeLeft <= 0) {
      boss.chargeState = 'idle';
      boss.chargeT = spec.chargeEvery * (boss.phase === 2 ? 0.78 : 1);
    }
  } else {
    moveBossOnShelf(world, boss, dt, 300, 1.05);
    boss.chargeT -= dt;
    if (boss.chargeT <= 0) {
      boss.chargeState = 'telegraph';
      boss.chargeLeft = spec.telegraphTime;
      boss.chargeAngle = bossAngleToPlayer(world, boss);
    }
  }

  boss.angle += dt * 1.7;
  if (boss.chargeState !== 'charging') {
    boss.spiralT -= dt;
    if (boss.spiralT <= 0) {
      boss.spiralT = spec.spiralEvery;
      boss.spiralAngle += 0.42;
      const arms = boss.phase === 2 ? 3 : 2;
      for (let arm = 0; arm < arms; arm += 1) {
        const angle = boss.spiralAngle + (arm / arms) * TAU;
        fireEnemyBullet(
          world, boss.x, boss.y, angle, spec.spiralSpeed, boss.name, 'boss',
        );
      }
    }
  }
}

function stepVoidbloom(world, boss, dt) {
  const spec = boss.spec;
  moveBossOnShelf(world, boss, dt, 360, 0.9);

  boss.shieldT += dt;
  const cycle = boss.shieldT % spec.shieldCycle;
  boss.shieldUp = cycle < spec.shieldUpTime;

  boss.burstT -= dt;
  if (boss.burstT <= 0) {
    boss.burstT = spec.burstEvery;
    bossFan(world, boss, boss.phase === 2 ? spec.burstCount + 2 : spec.burstCount, 0.11, spec.bulletSpeed);
  }

  boss.ringT -= dt;
  if (boss.ringT <= 0) {
    boss.ringT = spec.ringEvery;
    bossRing(world, boss, boss.phase === 2 ? spec.ringCount + 4 : spec.ringCount, spec.bulletSpeed - 12, boss.t);
  }

  boss.summonT -= dt;
  if (boss.summonT <= 0) {
    boss.summonT = spec.summonEvery;
    bossSummon(world, boss, ['weaver', 'weaver']);
  }
}

export function stepBoss(world, dt) {
  const boss = world.boss;
  if (!boss || boss.dead) return;
  boss.t += dt;

  if (boss.specId === 'maelstrom') stepMaelstrom(world, boss, dt);
  else if (boss.specId === 'voidbloom') stepVoidbloom(world, boss, dt);
  else stepWarden(world, boss, dt);
}

// Boss damage honours the voidbloom shield window and flips to phase two at
// half hull, announcing the change exactly once.
export function damageBoss(world, dmg, fromX, fromY, opts = {}) {
  const boss = world.boss;
  if (!boss || boss.dead) return 'dead';
  void fromX;
  void fromY;

  if (boss.shieldUp && !opts.bypassShield) {
    emit(world, { type: EVENTS.shieldBlock, x: boss.x, y: boss.y });
    return 'blocked';
  }

  boss.hp -= dmg;
  emit(world, { type: EVENTS.enemyHit, x: boss.x, y: boss.y });

  if (boss.hp <= 0) {
    boss.dead = true;
    return 'dead';
  }

  if (boss.phase === 1 && boss.hp <= boss.maxHp / 2) {
    boss.phase = 2;
    emit(world, {
      type: EVENTS.bossPhase, x: boss.x, y: boss.y, name: boss.name,
    });
    bossRing(world, boss, 14, 150, boss.t * 0.7);
  }
  return 'hit';
}
