// NOVA DRIFT
// Combat rules: firing, combo economy, dashes, bombs, and every collision
// that can hurt or reward the player. The world drives; this module judges.

import {
  ARENA, COMBO, EVENTS, GEM, MINE, PLAYER, SCORE,
} from './config.js';
import { damageBoss, damageEnemy } from './enemies.js';

const TAU = Math.PI * 2;

// Fold the upgrade stack into the numbers combat actually uses.
export function computeStats(world) {
  const owned = world.upgrades || {};
  const stacks = (id) => Math.max(0, Math.floor(Number(owned[id]) || 0));
  const fireRate = PLAYER.fireRate * Math.pow(1.18, stacks('rapid'));
  const bulletDamage = PLAYER.bulletDamage + stacks('damage');
  const bulletCount = 1 + stacks('multishot');
  const pierce = stacks('pierce');
  const moveSpeed = PLAYER.speed * Math.pow(1.10, stacks('thrusters'));
  const dashCooldown = PLAYER.dashCooldown * Math.pow(0.82, stacks('dashdrive'));
  const magnetRadius = PLAYER.magnetRadius + stacks('magnet') * 45;
  const comboDecay = COMBO.decaySeconds * Math.pow(1.25, stacks('comboengine'));
  return {
    fireRate,
    bulletDamage,
    damage: bulletDamage,
    bulletCount,
    shots: bulletCount,
    pierce,
    moveSpeed,
    speed: moveSpeed,
    dashCooldown,
    magnetRadius,
    comboDecay,
    bulletSpeed: PLAYER.bulletSpeed,
    maxLives: world.maxLives,
    maxBombs: PLAYER.maxBombs,
    upgrades: { ...owned },
  };
}

export function multiplierFor(combo) {
  const tier = Math.floor(Math.max(0, combo) / COMBO.perMultiplier);
  return Math.min(COMBO.maxMultiplier, 1 + tier);
}

function refreshMultiplier(world) {
  world.multiplier = multiplierFor(world.combo);
}

function emit(world, event) {
  world.events.push(event);
}

// Combo climbs by whole points; the multiplier follows the tier ladder.
export function gainCombo(world, amount, stats) {
  if (amount <= 0) return;
  world.combo += amount;
  world.comboTimer = stats ? stats.comboDecay : COMBO.decaySeconds;
  refreshMultiplier(world);
}

// When the timer runs dry the combo sheds one tier instead of vanishing.
export function decayCombo(world, dt, stats) {
  if (world.combo <= 0) {
    world.comboTimer = 0;
    refreshMultiplier(world);
    return;
  }
  world.comboTimer -= dt;
  if (world.comboTimer <= 0) {
    world.combo = Math.max(0, world.combo - COMBO.perMultiplier);
    world.comboTimer = world.combo > 0
      ? (stats ? stats.comboDecay : COMBO.decaySeconds)
      : 0;
    refreshMultiplier(world);
  }
}

export function resetCombo(world) {
  world.combo = 0;
  world.comboTimer = 0;
  world.multiplier = 1;
}

// Score always lands multiplied; callers pass the un-multiplied base value.
export function addScore(world, base) {
  const points = Math.round(base * world.multiplier);
  world.score += points;
  if (world.score > world.best) world.best = world.score;
  return points;
}

function clampPlayerToArena(player) {
  player.x = Math.max(ARENA.left + player.radius, Math.min(ARENA.right - player.radius, player.x));
  player.y = Math.max(ARENA.top + player.radius, Math.min(ARENA.bottom - player.radius, player.y));
}

function aimAngle(world, input) {
  const player = world.player;
  const dx = (input.aimX ?? player.x + 1) - player.x;
  const dy = (input.aimY ?? player.y) - player.y;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return player.angle;
  return Math.atan2(dy, dx);
}

// Dash toward the held move direction, or the aim when standing still.
export function tryDash(world, input, stats) {
  const player = world.player;
  if (player.dashCooldown > 0 || player.dashTimer > 0) return false;

  let dirX = input.moveX || 0;
  let dirY = input.moveY || 0;
  const moveLength = Math.hypot(dirX, dirY);
  if (moveLength < 0.05) {
    const angle = aimAngle(world, input);
    dirX = Math.cos(angle);
    dirY = Math.sin(angle);
  } else {
    dirX /= moveLength;
    dirY /= moveLength;
  }

  player.dashDirX = dirX;
  player.dashDirY = dirY;
  player.dashTimer = PLAYER.dashTime;
  player.dashCooldown = stats.dashCooldown;
  player.invulnFor = Math.max(player.invulnFor, PLAYER.dashInvuln);
  player.dashId += 1;
  emit(world, {
    type: EVENTS.dash, x: player.x, y: player.y, dx: dirX, dy: dirY,
  });
  return true;
}

// Player steering: velocity chases the stick, dash overrides everything.
export function stepPlayer(world, dt, input, stats) {
  const player = world.player;
  player.angle = aimAngle(world, input);

  if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (player.invulnFor > 0) player.invulnFor = Math.max(0, player.invulnFor - dt);
  if (player.fireT > 0) player.fireT = Math.max(0, player.fireT - dt);

  if (input.dash) tryDash(world, input, stats);

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * PLAYER.dashSpeed;
    player.vy = player.dashDirY * PLAYER.dashSpeed;
    player.thrust = 1;
  } else {
    let moveX = input.moveX || 0;
    let moveY = input.moveY || 0;
    const length = Math.hypot(moveX, moveY);
    if (length > 1) {
      moveX /= length;
      moveY /= length;
    }
    const targetVx = moveX * stats.moveSpeed;
    const targetVy = moveY * stats.moveSpeed;
    const blend = Math.min(1, dt * 14);
    player.vx += (targetVx - player.vx) * blend;
    player.vy += (targetVy - player.vy) * blend;
    player.thrust = Math.min(1, Math.hypot(player.vx, player.vy) / stats.moveSpeed);
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampPlayerToArena(player);
}

function spawnBullet(world, angle, stats) {
  const player = world.player;
  const muzzle = player.radius + 6;
  world.bullets.push({
    id: world.nextId++,
    x: player.x + Math.cos(angle) * muzzle,
    y: player.y + Math.sin(angle) * muzzle,
    vx: Math.cos(angle) * stats.bulletSpeed,
    vy: Math.sin(angle) * stats.bulletSpeed,
    radius: PLAYER.bulletRadius,
    dmg: stats.bulletDamage,
    pierce: stats.pierce,
    life: 1.6,
    hitIds: [],
    countedHit: false,
    dead: false,
  });
  world.stats.shotsFired += 1;
}

// Held fire sprays a fan whose width grows with the split-lance stack.
export function tryFire(world, input, stats) {
  const player = world.player;
  if (!input.firing || player.fireT > 0) return false;
  player.fireT = 1 / stats.fireRate;
  const count = stats.bulletCount;
  const spreadStep = count > 1 ? 0.085 : 0;
  const middle = (count - 1) / 2;
  for (let i = 0; i < count; i += 1) {
    spawnBullet(world, player.angle + (i - middle) * spreadStep, stats);
  }
  emit(world, {
    type: EVENTS.shoot, x: player.x, y: player.y, angle: player.angle,
  });
  return true;
}

export function dropGem(world, x, y) {
  const angle = world.rng.range(0, TAU);
  const speed = world.rng.range(30, 90);
  world.gems.push({
    id: world.nextId++,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: GEM.radius,
    life: GEM.lifeSeconds,
    t: 0,
    dead: false,
  });
}

// A kill pays score, feeds the combo, and usually leaves a gem behind.
export function rewardKill(world, enemy, stats) {
  if (enemy.rewarded) return;
  enemy.rewarded = true;
  const player = world.player;
  const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  const pointBlank = dist <= PLAYER.pointBlankRadius;
  const base = enemy.score * (pointBlank ? SCORE.pointBlankFactor : 1);
  const points = addScore(world, base);
  gainCombo(world, COMBO.killGain, stats);
  world.stats.kills += 1;
  emit(world, {
    type: EVENTS.enemyDeath,
    x: enemy.x,
    y: enemy.y,
    color: enemy.color,
    points,
    pointBlank,
  });
  if (enemy.kind !== 'shard' || world.rng.chance(0.35)) {
    dropGem(world, enemy.x, enemy.y);
  }
}

export function rewardBossKill(world, stats) {
  const boss = world.boss;
  if (!boss || boss.rewarded) return;
  boss.rewarded = true;
  const base = SCORE.bossKill + SCORE.bossTierBonus * (boss.tier - 1);
  const points = addScore(world, base);
  gainCombo(world, COMBO.killGain * 2, stats);
  world.stats.bossesKilled += 1;
  world.bombs = Math.min(PLAYER.maxBombs, world.bombs + 1);
  emit(world, {
    type: EVENTS.bossDeath, x: boss.x, y: boss.y, points, name: boss.name,
  });
  for (let i = 0; i < 5; i += 1) dropGem(world, boss.x, boss.y);
}

function bulletTouches(bullet, body) {
  const dx = body.x - bullet.x;
  const dy = body.y - bullet.y;
  const reach = bullet.radius + body.radius;
  return dx * dx + dy * dy <= reach * reach;
}

function noteBulletHit(world, bullet) {
  if (!bullet.countedHit) {
    bullet.countedHit = true;
    world.stats.shotsHit += 1;
  }
}

// Player rounds: pierce lets one round keep travelling through extra hulls.
export function stepBullets(world, dt, stats) {
  for (const bullet of world.bullets) {
    if (bullet.dead) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (
      bullet.life <= 0
      || bullet.x < ARENA.left - 30 || bullet.x > ARENA.right + 30
      || bullet.y < ARENA.top - 30 || bullet.y > ARENA.bottom + 30
    ) {
      bullet.dead = true;
      continue;
    }

    let spent = false;
    for (const enemy of world.enemies) {
      if (enemy.dead || enemy.graceFor > 0) continue;
      if (bullet.hitIds.includes(enemy.id)) continue;
      if (!bulletTouches(bullet, enemy)) continue;
      bullet.hitIds.push(enemy.id);
      const result = damageEnemy(world, enemy, bullet.dmg, bullet.x - bullet.vx * dt, bullet.y - bullet.vy * dt);
      if (result === 'blocked') {
        spent = true;
        break;
      }
      noteBulletHit(world, bullet);
      if (result === 'dead') rewardKill(world, enemy, stats);
      if (bullet.hitIds.length > bullet.pierce) {
        spent = true;
        break;
      }
    }
    if (spent) {
      bullet.dead = true;
      continue;
    }

    const boss = world.boss;
    if (boss && !boss.dead && !bullet.hitIds.includes(boss.id) && bulletTouches(bullet, boss)) {
      bullet.hitIds.push(boss.id);
      const result = damageBoss(world, bullet.dmg, bullet.x, bullet.y);
      if (result === 'blocked') {
        bullet.dead = true;
        continue;
      }
      noteBulletHit(world, bullet);
      if (result === 'dead') rewardBossKill(world, stats);
      if (bullet.hitIds.length > bullet.pierce) bullet.dead = true;
      continue;
    }

    for (const mine of world.mines) {
      if (mine.dead) continue;
      if (!bulletTouches(bullet, mine)) continue;
      mine.hp -= bullet.dmg;
      noteBulletHit(world, bullet);
      if (mine.hp <= 0) {
        mine.dead = true;
        const points = addScore(world, MINE.score);
        emit(world, { type: EVENTS.mineExplode, x: mine.x, y: mine.y, points });
      }
      bullet.dead = true;
      break;
    }
  }
}

// One hit costs a hull, wipes the combo, and buys a breath of invulnerability.
export function hurtPlayer(world, by, reason) {
  const player = world.player;
  if (player.invulnFor > 0 || player.dashTimer > 0) return false;
  if (world.phase !== 'playing') return false;

  world.lives -= 1;
  world.waveHitTaken = true;
  resetCombo(world);
  player.invulnFor = PLAYER.invulnTime;
  world.killer = by;
  emit(world, { type: EVENTS.playerHit, x: player.x, y: player.y, by });

  if (world.lives <= 0) {
    world.lives = 0;
    world.phase = 'over';
    world.deathReason = { by, reason };
    if (world.score > world.best) world.best = world.score;
    emit(world, { type: EVENTS.gameOver, x: player.x, y: player.y, by });
  }
  return true;
}

function awardGraze(world, bullet, stats) {
  bullet.grazed = true;
  world.stats.grazes += 1;
  gainCombo(world, COMBO.grazeGain, stats);
  const points = addScore(world, SCORE.graze);
  emit(world, {
    type: EVENTS.graze, x: bullet.x, y: bullet.y, points,
  });
}

function awardDashThrough(world, x, y, stats) {
  world.stats.dashThroughs += 1;
  gainCombo(world, COMBO.dashThroughGain, stats);
  const points = addScore(world, SCORE.dashThrough);
  emit(world, { type: EVENTS.dashThrough, x, y, points });
}

// Enemy rounds: near misses feed the combo, clean hits break it.
export function stepEnemyBullets(world, dt, stats) {
  const player = world.player;
  for (const bullet of world.enemyBullets) {
    if (bullet.dead) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (
      bullet.life <= 0
      || bullet.x < ARENA.left - 40 || bullet.x > ARENA.right + 40
      || bullet.y < ARENA.top - 40 || bullet.y > ARENA.bottom + 40
    ) {
      bullet.dead = true;
      continue;
    }

    const dx = bullet.x - player.x;
    const dy = bullet.y - player.y;
    const dist = Math.hypot(dx, dy);
    const hitReach = bullet.radius + player.radius;

    if (player.dashTimer > 0 && dist <= PLAYER.dashThroughRadius && bullet.dashMark !== player.dashId) {
      bullet.dashMark = player.dashId;
      awardDashThrough(world, bullet.x, bullet.y, stats);
    }

    if (dist <= hitReach) {
      if (player.dashTimer > 0) {
        // The dash slips the round; it keeps flying past.
        if (!bullet.grazed) awardGraze(world, bullet, stats);
        continue;
      }
      bullet.dead = true;
      hurtPlayer(world, bullet.source || 'ENEMY FIRE', 'Caught by enemy fire');
      continue;
    }

    if (!bullet.grazed && dist <= PLAYER.grazeRadius) {
      awardGraze(world, bullet, stats);
    }
  }
}

// Dashing through a hull or a mine pays the same daring bonus as a bullet.
export function stepDashThrough(world, stats) {
  const player = world.player;
  if (player.dashTimer <= 0) return;
  for (const enemy of world.enemies) {
    if (enemy.dead || enemy.dashMark === player.dashId) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist <= PLAYER.dashThroughRadius + enemy.radius * 0.4) {
      enemy.dashMark = player.dashId;
      awardDashThrough(world, enemy.x, enemy.y, stats);
    }
  }
  const boss = world.boss;
  if (boss && !boss.dead && boss.dashMark !== player.dashId) {
    const dist = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (dist <= PLAYER.dashThroughRadius + boss.radius * 0.4) {
      boss.dashMark = player.dashId;
      awardDashThrough(world, boss.x, boss.y, stats);
    }
  }
  for (const mine of world.mines) {
    if (mine.dead || mine.dashMark === player.dashId) continue;
    const dist = Math.hypot(mine.x - player.x, mine.y - player.y);
    if (dist <= PLAYER.dashThroughRadius) {
      mine.dashMark = player.dashId;
      awardDashThrough(world, mine.x, mine.y, stats);
    }
  }
}

// Hull contact destroys the attacker and costs the player unless invulnerable.
export function stepContact(world) {
  const player = world.player;
  for (const enemy of world.enemies) {
    if (enemy.dead || enemy.graceFor > 0) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist <= enemy.radius + player.radius) {
      if (player.dashTimer > 0) continue;
      const hurt = hurtPlayer(world, enemy.name, 'Hull breached on contact');
      if (hurt) {
        enemy.dead = true;
        enemy.rewarded = true;
        emit(world, {
          type: EVENTS.enemyDeath,
          x: enemy.x,
          y: enemy.y,
          color: enemy.color,
          points: 0,
          pointBlank: false,
        });
      }
    }
  }

  const boss = world.boss;
  if (boss && !boss.dead) {
    const dist = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (dist <= boss.radius + player.radius && player.dashTimer <= 0) {
      hurtPlayer(world, boss.name, 'Rammed by the boss');
    }
  }
}

// A bomb clears the neighbourhood: rounds vanish, hulls inside the ring die,
// and a boss inside it takes a fixed heavy bite.
export function tryBomb(world, stats) {
  const player = world.player;
  if (world.bombs <= 0 || world.phase !== 'playing') return false;
  world.bombs -= 1;
  world.stats.bombsUsed += 1;
  emit(world, {
    type: EVENTS.bomb, x: player.x, y: player.y, radius: PLAYER.bombRadius,
  });

  for (const bullet of world.enemyBullets) {
    const dist = Math.hypot(bullet.x - player.x, bullet.y - player.y);
    if (dist <= PLAYER.bombRadius) bullet.dead = true;
  }
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist > PLAYER.bombRadius + enemy.radius) continue;
    const result = damageEnemy(
      world, enemy, 999, player.x, player.y, { bypassShield: true, bypassGrace: true },
    );
    if (result === 'dead') rewardKill(world, enemy, stats);
  }
  for (const mine of world.mines) {
    if (mine.dead) continue;
    const dist = Math.hypot(mine.x - player.x, mine.y - player.y);
    if (dist <= PLAYER.bombRadius) {
      mine.dead = true;
      emit(world, { type: EVENTS.mineExplode, x: mine.x, y: mine.y });
    }
  }
  const boss = world.boss;
  if (boss && !boss.dead) {
    const dist = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (dist <= PLAYER.bombRadius + boss.radius) {
      const result = damageBoss(
        world, PLAYER.bombBossDamage, player.x, player.y, { bypassShield: true },
      );
      if (result === 'dead') rewardBossKill(world, stats);
    }
  }
  return true;
}

export function explodeMine(world, mine) {
  if (mine.dead) return;
  mine.dead = true;
  emit(world, { type: EVENTS.mineExplode, x: mine.x, y: mine.y });
  const player = world.player;
  const dist = Math.hypot(player.x - mine.x, player.y - mine.y);
  if (dist <= MINE.blastRadius && player.dashTimer <= 0) {
    hurtPlayer(world, 'MINE', 'Caught in a mine blast');
  }
}

// Mines arm, wait, and go off when the player crowds them.
export function stepMines(world, dt) {
  const player = world.player;
  for (const mine of world.mines) {
    if (mine.dead) continue;
    mine.t += dt;
    mine.life -= dt;
    if (mine.armT > 0) mine.armT = Math.max(0, mine.armT - dt);
    if (mine.life <= 0) {
      mine.dead = true;
      continue;
    }
    if (mine.armT <= 0) {
      const dist = Math.hypot(player.x - mine.x, player.y - mine.y);
      if (dist <= 42 && player.dashTimer <= 0) explodeMine(world, mine);
    }
  }
}

// Gems drift, then stream toward the player inside the tractor radius.
export function stepGems(world, dt, stats) {
  const player = world.player;
  for (const gem of world.gems) {
    if (gem.dead) continue;
    gem.t += dt;
    gem.life -= dt;
    if (gem.life <= 0) {
      gem.dead = true;
      continue;
    }
    const dx = player.x - gem.x;
    const dy = player.y - gem.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= stats.magnetRadius && dist > 0.01) {
      const pull = GEM.driftSpeed;
      gem.vx = (dx / dist) * pull;
      gem.vy = (dy / dist) * pull;
    } else {
      gem.vx *= Math.max(0, 1 - dt * 2.4);
      gem.vy *= Math.max(0, 1 - dt * 2.4);
    }
    gem.x += gem.vx * dt;
    gem.y += gem.vy * dt;
    if (dist <= player.radius + gem.radius + 5) {
      gem.dead = true;
      const points = addScore(world, SCORE.gem);
      emit(world, {
        type: EVENTS.gemPickup, x: gem.x, y: gem.y, points,
      });
    }
  }
}
