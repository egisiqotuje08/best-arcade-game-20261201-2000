// NOVA DRIFT
// One job: bullets, collisions, graze/dash scoring, deaths, and wave clear.

import { VIEW, ARENA, PLAYER, SCORE, COMBO, EVENTS, ENEMY_KINDS, MINE, GEM } from './config.js';
import { createEnemy, damageEnemy } from './enemies.js';
import { derivePlayerStats, rollUpgradeDraft } from './world.js';

const distance = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

function outsideArena(x, y) {
  const left = ARENA.left ?? ARENA.x ?? ARENA.minX ?? 0;
  const top = ARENA.top ?? ARENA.y ?? ARENA.minY ?? 0;
  const right = ARENA.right ?? ARENA.maxX ?? left + (ARENA.width ?? ARENA.w ?? VIEW.width ?? VIEW.w ?? 0);
  const bottom = ARENA.bottom ?? ARENA.maxY ?? top + (ARENA.height ?? ARENA.h ?? VIEW.height ?? VIEW.h ?? 0);
  return x < left - 60 || x > right + 60 || y < top - 60 || y > bottom + 60;
}

const CONTACT_REASONS = {
  stinger: 'rammed head-on', weaver: 'clipped by a weaver',
  burster: 'caught in the burst', shard: 'shard impact',
  lancer: 'hull collision', rammer: 'charger lunge',
  orbiter: 'orbital collision', bastion: 'crushed by the bastion',
  hive: 'hive collision', sower: 'hull collision',
};

export function gainCombo(world, n) {
  world.combo += n;
  world.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(world.combo / COMBO.perMultiplier));
  world.comboTimer = derivePlayerStats(world).comboDecay;
}

export function killEnemy(world, enemy) {
  enemy.dead = true;
  const spec = ENEMY_KINDS[enemy.kind];
  const player = world.player;
  const pointBlank = distance(player.x, player.y, enemy.x, enemy.y) < PLAYER.pointBlankRadius;
  const points = spec.score * world.multiplier * (pointBlank ? SCORE.pointBlankFactor : 1);
  world.score += points;
  world.stats.kills++;
  world.waveKills++;
  if (pointBlank) world.stats.pointBlanks++;
  gainCombo(world, COMBO.killGain);
  world.events.push({
    type: EVENTS.enemyDeath, x: enemy.x, y: enemy.y, kind: enemy.kind,
    points, pointBlank, color: spec.color,
  });

  if (enemy.kind === 'burster') {
    const count = spec.shardCount || 0;
    const away = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    const spread = count > 1 ? Math.PI * 0.75 : 0;
    for (let i = 0; i < count; i++) {
      const offset = count > 1 ? (i / (count - 1) - 0.5) * spread : 0;
      const angle = away + offset;
      const shard = createEnemy('shard', enemy.x + Math.cos(angle) * 10, enemy.y + Math.sin(angle) * 10, world);
      shard.vx = Math.cos(angle) * spec.speed * 1.6;
      shard.vy = Math.sin(angle) * spec.speed * 1.6;
      world.enemies.push(shard);
    }
  }

  if (world.rng.chance(0.55)) {
    world.gems.push({
      id: world.nextId++, x: enemy.x, y: enemy.y,
      vx: world.rng.range(-50, 50), vy: world.rng.range(-50, 50),
      radius: GEM.radius, life: GEM.lifeSeconds, dead: false,
    });
  }
}

export function bossDeath(world) {
  const boss = world.boss;
  if (!boss) return;
  boss.dead = true;
  const points = (SCORE.bossKill + SCORE.bossTierBonus * boss.tier) * world.multiplier;
  world.score += points;
  world.stats.bossesKilled++;
  world.bombs = Math.min(PLAYER.maxBombs, world.bombs + 1);
  world.events.push({ type: EVENTS.bossDeath, x: boss.x, y: boss.y, name: boss.name, points });

  const ringRadius = boss.radius + GEM.radius + 12;
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    world.gems.push({
      id: world.nextId++, x: boss.x + Math.cos(angle) * ringRadius,
      y: boss.y + Math.sin(angle) * ringRadius,
      vx: Math.cos(angle) * 32, vy: Math.sin(angle) * 32,
      radius: GEM.radius, life: GEM.lifeSeconds, dead: false,
    });
  }

  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    enemy.dead = true;
    const spec = ENEMY_KINDS[enemy.kind];
    world.events.push({
      type: EVENTS.enemyDeath, x: enemy.x, y: enemy.y,
      kind: enemy.kind, points: 0, color: spec.color,
    });
  }
  world.enemyBullets = [];
  world.spawnBudget = 0;
  world.boss = null;
  checkWaveClear(world);
}

export function hitPlayer(world, by, reason) {
  const player = world.player;
  if (player.invulnFor > 0 || world.phase !== 'playing') return;
  world.lives--;
  world.stats.damageTaken++;
  world.waveTookDamage = true;
  world.combo = 0;
  world.multiplier = 1;
  world.comboTimer = 0;
  player.invulnFor = PLAYER.invulnTime;
  world.events.push({
    type: EVENTS.playerHit, x: player.x, y: player.y, by, reason, lives: world.lives,
  });
  if (world.lives <= 0) {
    world.phase = 'over';
    world.best = Math.max(world.best, world.score);
    world.deathReason = { by, reason };
    world.events.push({ type: EVENTS.gameOver, score: world.score, wave: world.wave, by, reason });
  }
}

export function checkWaveClear(world) {
  if (world.phase !== 'playing') return;
  if (world.spawnBudget > 0 || world.telegraphs.length > 0 ||
      world.enemies.some(enemy => !enemy.dead) || world.boss) return;
  let bonus = SCORE.waveClear * world.multiplier;
  if (!world.waveTookDamage) bonus += SCORE.noHitWave * world.multiplier;
  world.score += bonus;
  world.stats.wavesCleared++;
  world.events.push({ type: EVENTS.waveClear, wave: world.wave, points: bonus });
  rollUpgradeDraft(world);
  world.phase = 'upgrade';
  world.banner = null;
}

function dashThroughReward(world, x, y) {
  const points = SCORE.dashThrough * world.multiplier;
  world.score += points;
  world.stats.dashThroughs++;
  gainCombo(world, COMBO.dashThroughGain);
  world.events.push({ type: EVENTS.dashThrough, x, y, points });
}

export function stepCombat(world, dt, input = {}) {
  if (world.phase !== 'playing') return;
  const player = world.player;

  if (input.bomb && world.bombs > 0) {
    world.bombs--;
    world.events.push({ type: EVENTS.bomb, x: player.x, y: player.y, radius: PLAYER.bombRadius });
    for (const enemy of world.enemies.slice()) {
      if (!enemy.dead && distance(player.x, player.y, enemy.x, enemy.y) < PLAYER.bombRadius) {
        killEnemy(world, enemy);
      }
    }
    for (const bullet of world.enemyBullets) {
      if (distance(player.x, player.y, bullet.x, bullet.y) < PLAYER.bombRadius) bullet.dead = true;
    }
    for (const mine of world.mines) {
      if (mine.dead || distance(player.x, player.y, mine.x, mine.y) >= PLAYER.bombRadius) continue;
      mine.dead = true;
      world.events.push({ type: EVENTS.mineExplode, x: mine.x, y: mine.y, harmless: true });
    }
    const boss = world.boss;
    if (boss && distance(player.x, player.y, boss.x, boss.y) < PLAYER.bombRadius + boss.radius) {
      if (damageEnemy(world, boss, PLAYER.bombBossDamage, player.x, player.y) === 'dead') bossDeath(world);
    }
  }

  for (const bullet of world.bullets) {
    if (bullet.dead) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (bullet.life <= 0 || outsideArena(bullet.x, bullet.y)) {
      bullet.dead = true;
      continue;
    }

    const targets = world.enemies.filter(enemy => !enemy.dead);
    if (world.boss && !world.boss.dead) targets.push(world.boss);
    for (const target of targets) {
      if (bullet.dead) break;
      if (bullet.hitIds.includes(target.id) ||
          distance(bullet.x, bullet.y, target.x, target.y) >= bullet.radius + target.radius) continue;
      const result = damageEnemy(
        world, target, bullet.damage, bullet.x - bullet.vx * 0.02, bullet.y - bullet.vy * 0.02,
      );
      if (result === 'blocked') continue;
      world.stats.shotsHit++;
      bullet.hitIds.push(target.id);
      if (bullet.pierce > 0) bullet.pierce--;
      else bullet.dead = true;
      if (result === 'dead') {
        if (target.kind === 'boss') bossDeath(world);
        else killEnemy(world, target);
      }
    }

    if (!bullet.dead) {
      for (const mine of world.mines) {
        if (mine.dead || distance(bullet.x, bullet.y, mine.x, mine.y) >= bullet.radius + mine.radius) continue;
        mine.dead = true;
        if (bullet.pierce > 0) bullet.pierce--;
        else bullet.dead = true;
        const points = MINE.score * world.multiplier;
        world.score += points;
        world.events.push({
          type: EVENTS.mineExplode, x: mine.x, y: mine.y, harmless: true, points,
        });
        if (bullet.dead) break;
      }
    }
  }

  for (const bullet of world.enemyBullets) {
    if (bullet.dead) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    if (outsideArena(bullet.x, bullet.y)) {
      bullet.dead = true;
      continue;
    }
    const d = distance(player.x, player.y, bullet.x, bullet.y);
    if (d <= player.radius + bullet.radius) {
      bullet.dead = true;
      if (player.dashTimer > 0) dashThroughReward(world, bullet.x, bullet.y);
      else hitPlayer(world, bullet.fromBoss ? (world.boss ? world.boss.name : 'BOSS') : 'LANCER',
        bullet.fromBoss ? 'bullet burst' : 'aimed shot');
    } else if (!bullet.grazed && d < PLAYER.grazeRadius + bullet.radius) {
      bullet.grazed = true;
      world.stats.grazes++;
      const points = SCORE.graze * world.multiplier;
      world.score += points;
      gainCombo(world, COMBO.grazeGain);
      world.events.push({ type: EVENTS.graze, x: player.x, y: player.y, points });
    }
  }

  for (const enemy of world.enemies) {
    if (enemy.dead || distance(player.x, player.y, enemy.x, enemy.y) >= enemy.radius + player.radius) continue;
    if (player.dashTimer > 0) {
      if (enemy.lastDashId !== player.dashId) {
        enemy.lastDashId = player.dashId;
        const result = damageEnemy(world, enemy, 2, player.x, player.y);
        dashThroughReward(world, enemy.x, enemy.y);
        if (result === 'dead') killEnemy(world, enemy);
      }
    } else {
      hitPlayer(world, ENEMY_KINDS[enemy.kind].name,
        CONTACT_REASONS[enemy.kind] || 'hull collision');
    }
  }

  const boss = world.boss;
  if (boss && distance(player.x, player.y, boss.x, boss.y) < boss.radius + player.radius) {
    if (player.dashTimer > 0) {
      if (boss.lastDashId !== player.dashId) {
        boss.lastDashId = player.dashId;
        if (damageEnemy(world, boss, 2, player.x, player.y) === 'dead') bossDeath(world);
        dashThroughReward(world, boss.x, boss.y);
      }
    } else {
      hitPlayer(world, boss.name, 'boss hull impact');
    }
  }

  for (const mine of world.mines) {
    if (mine.dead) continue;
    mine.armTimer -= dt;
    mine.life -= dt;
    if (mine.life <= 0) {
      mine.dead = true;
      continue;
    }
    if (mine.armTimer <= 0 && distance(player.x, player.y, mine.x, mine.y) < MINE.blastRadius) {
      mine.dead = true;
      world.events.push({ type: EVENTS.mineExplode, x: mine.x, y: mine.y, harmless: false });
      hitPlayer(world, 'SOWER mine', 'mine blast');
    }
  }

  const stats = derivePlayerStats(world);
  for (const gem of world.gems) {
    if (gem.dead) continue;
    gem.life -= dt;
    if (gem.life <= 0) {
      gem.dead = true;
      continue;
    }
    const dx = player.x - gem.x;
    const dy = player.y - gem.y;
    const d = Math.hypot(dx, dy);
    if (d < stats.magnetRadius) {
      if (d > 0.01) {
        gem.vx = dx / d * GEM.driftSpeed;
        gem.vy = dy / d * GEM.driftSpeed;
      }
    } else {
      gem.vx *= 0.9;
      gem.vy *= 0.9;
    }
    gem.x += gem.vx * dt;
    gem.y += gem.vy * dt;
    if (distance(player.x, player.y, gem.x, gem.y) < player.radius + gem.radius + 4) {
      gem.dead = true;
      const points = SCORE.gem * world.multiplier;
      world.score += points;
      world.events.push({ type: EVENTS.gemPickup, x: gem.x, y: gem.y, points });
    }
  }

  world.enemies = world.enemies.filter(enemy => !enemy.dead);
  world.bullets = world.bullets.filter(bullet => !bullet.dead);
  world.enemyBullets = world.enemyBullets.filter(bullet => !bullet.dead);
  world.gems = world.gems.filter(gem => !gem.dead);
  world.mines = world.mines.filter(mine => !mine.dead);
  checkWaveClear(world);
}
