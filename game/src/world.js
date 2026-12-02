// NOVA DRIFT world state and deterministic simulation.
// Owns player movement, wave pacing, and upgrade flow.

import {
  VIEW, ARENA, PLAYER, SCORE, COMBO, EVENTS, ENEMY_KINDS,
  UPGRADES, UPGRADE_CARDS, waveBudget, spawnInterval, maxAlive,
  isBossWave, enemyWeights, formationChance, upgradeById,
} from './config.js';
import { createRandom } from './random.js';
import { createEnemy, spawnBoss, stepEnemy, stepBoss } from './enemies.js';
import { stepCombat, checkWaveClear } from './combat.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function freshPlayer() {
  return {
    x: 640, y: 470, vx: 0, vy: 0, angle: -Math.PI / 2,
    radius: PLAYER.radius, fireTimer: 0, dashTimer: 0,
    dashCooldown: 0, dashDx: 0, dashDy: -1, invulnFor: 0, dashId: 0,
  };
}

function freshStats() {
  return {
    kills: 0, grazes: 0, dashThroughs: 0, shotsFired: 0,
    shotsHit: 0, bossesKilled: 0, wavesCleared: 0,
    damageTaken: 0, pointBlanks: 0,
  };
}

export function createWorld(seed) {
  return {
    seed, rng: createRandom(seed), time: 0, phase: 'title',
    score: 0, best: 0, lives: PLAYER.startLives,
    maxLives: PLAYER.maxLives, bombs: PLAYER.startBombs,
    wave: 1, combo: 0, multiplier: 1, comboTimer: 0,
    player: freshPlayer(),
    enemies: [], bullets: [], enemyBullets: [], gems: [],
    mines: [], telegraphs: [], boss: null,
    spawnBudget: 0, spawnTimer: 0.5, upgrades: {},
    draft: null, draftHover: 0, banner: null, deathReason: null,
    events: [], nextId: 1, waveKills: 0, waveTookDamage: false,
    stats: freshStats(),
  };
}

export function derivePlayerStats(world) {
  const u = world.upgrades;
  return {
    speed: PLAYER.speed * Math.pow(1.10, u.thrusters || 0),
    fireRate: PLAYER.fireRate * Math.pow(1.18, u.rapid || 0),
    bulletCount: 1 + (u.multishot || 0),
    pierce: u.pierce || 0,
    damage: PLAYER.bulletDamage + (u.damage || 0),
    dashCooldown: PLAYER.dashCooldown * Math.pow(0.82, u.dashdrive || 0),
    magnetRadius: PLAYER.magnetRadius + 45 * (u.magnet || 0),
    comboDecay: COMBO.decaySeconds * Math.pow(1.25, u.comboengine || 0),
  };
}

export function startGame(world) {
  world.rng = createRandom(world.seed);
  world.score = 0;
  world.lives = PLAYER.startLives;
  world.maxLives = PLAYER.maxLives;
  world.bombs = PLAYER.startBombs;
  world.combo = 0;
  world.multiplier = 1;
  world.comboTimer = 0;
  world.time = 0;
  world.enemies = [];
  world.bullets = [];
  world.enemyBullets = [];
  world.gems = [];
  world.mines = [];
  world.telegraphs = [];
  world.boss = null;
  world.spawnBudget = 0;
  world.spawnTimer = 0.5;
  world.upgrades = {};
  world.draft = null;
  world.draftHover = 0;
  world.banner = null;
  world.deathReason = null;
  world.events = [];
  world.nextId = 1;
  world.waveKills = 0;
  world.waveTookDamage = false;
  world.stats = freshStats();
  world.player = freshPlayer();
  world.phase = 'playing';
  startWave(world, 1);
}

export function startWave(world, wave) {
  world.wave = wave;
  world.spawnBudget = waveBudget(wave);
  world.spawnTimer = 0.7;
  world.waveKills = 0;
  world.waveTookDamage = false;
  world.boss = null;
  if (isBossWave(wave)) {
    spawnBoss(world);
    world.banner = { text: 'WAVE ' + wave, sub: 'BOSS: ' + world.boss.name, t: 2.4 };
  } else {
    world.banner = { text: 'WAVE ' + wave, sub: unlockText(wave), t: 1.8 };
  }
  world.events.push({ type: EVENTS.waveStart, wave });
}

function unlockText(wave) {
  const names = Object.values(ENEMY_KINDS)
    .filter(kind => kind.unlock === wave)
    .map(kind => kind.name);
  if (names.length) return 'NEW THREAT: ' + names.join(' + ');
  return wave === 1 ? 'MOVE · AIM · DASH THROUGH DANGER' : 'SURVIVE THE DRIFT';
}

export function rollUpgradeDraft(world) {
  let pool = UPGRADES.filter(upgrade =>
    (world.upgrades[upgrade.id] || 0) < upgrade.maxStacks &&
    !(upgrade.id === 'plating' && world.maxLives >= PLAYER.maxLives)
  );
  const ids = [];
  while (ids.length < 3 && pool.length) {
    const entries = pool.map(upgrade => ({ value: upgrade.id, weight: upgrade.weight }));
    const id = world.rng.pickWeighted(entries);
    ids.push(id);
    pool = pool.filter(upgrade => upgrade.id !== id);
  }
  world.draft = ids;
  world.draftHover = 0;
}

export function applyUpgradeChoice(world, index) {
  if (!world.draft || index < 0 || index >= world.draft.length) return;
  const id = world.draft[index];
  world.upgrades[id] = (world.upgrades[id] || 0) + 1;
  if (id === 'plating') {
    world.maxLives = Math.min(PLAYER.maxLives, world.maxLives + 1);
    world.lives = Math.min(world.maxLives, world.lives + 1);
  }
  if (id === 'bombbay') {
    world.bombs = Math.min(PLAYER.maxBombs, world.bombs + 1);
  }
  world.events.push({
    type: EVENTS.upgradeChosen, id, name: upgradeById(id).name,
  });
  world.draft = null;
  startWave(world, world.wave + 1);
  world.phase = 'playing';
}

export function upgradeCardAt(world, x, y) {
  const totalW = 3 * UPGRADE_CARDS.w + 2 * UPGRADE_CARDS.gap;
  const x0 = (VIEW.width - totalW) / 2;
  for (let i = 0; i < 3; i++) {
    const rx = x0 + i * (UPGRADE_CARDS.w + UPGRADE_CARDS.gap);
    if (x >= rx && x <= rx + UPGRADE_CARDS.w &&
        y >= UPGRADE_CARDS.y && y <= UPGRADE_CARDS.y + UPGRADE_CARDS.h) return i;
  }
  return -1;
}

export function visibleThreats(world) {
  return world.enemies.filter(enemy => !enemy.dead).length +
    (world.boss ? 1 : 0) + world.telegraphs.length;
}

export function stepWorld(world, dt, input) {
  world.events = [];
  if (world.phase === 'title' || world.phase === 'over') return;

  if (world.phase === 'upgrade') {
    const hover = upgradeCardAt(world, input.aimX, input.aimY);
    if (hover >= 0) world.draftHover = hover;
    if (input.choose >= 0) applyUpgradeChoice(world, input.choose);
    else if (input.clicked) {
      const index = upgradeCardAt(world, input.clickX, input.clickY);
      if (index >= 0) applyUpgradeChoice(world, index);
    }
    return;
  }

  world.time += dt;
  if (world.banner) {
    world.banner.t -= dt;
    if (world.banner.t <= 0) world.banner = null;
  }
  world.comboTimer -= dt;
  if (world.comboTimer <= 0) {
    world.combo = 0;
    world.multiplier = 1;
  }

  const stats = derivePlayerStats(world);
  const p = world.player;
  p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  const moveLen = Math.hypot(input.moveX, input.moveY);
  const scale = moveLen > 1 ? 1 / moveLen : 1;
  const mx = moveLen > 0 ? input.moveX * scale : 0;
  const my = moveLen > 0 ? input.moveY * scale : 0;

  p.dashCooldown -= dt;
  p.invulnFor -= dt;
  if (input.dash && p.dashCooldown <= 0 && p.dashTimer <= 0) {
    let dx, dy;
    if (moveLen > 0.1) {
      const len = Math.hypot(mx, my);
      dx = mx / len;
      dy = my / len;
    } else {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }
    p.dashDx = dx;
    p.dashDy = dy;
    p.dashTimer = PLAYER.dashTime;
    p.dashCooldown = stats.dashCooldown;
    p.invulnFor = Math.max(p.invulnFor, PLAYER.dashInvuln);
    p.dashId++;
    world.events.push({ type: EVENTS.dash, x: p.x, y: p.y, dx, dy });
  }

  if (p.dashTimer > 0) {
    p.vx = p.dashDx * PLAYER.dashSpeed;
    p.vy = p.dashDy * PLAYER.dashSpeed;
    p.dashTimer -= dt;
  } else {
    p.vx = mx * stats.speed;
    p.vy = my * stats.speed;
  }
  p.x = clamp(p.x + p.vx * dt, ARENA.left + p.radius, ARENA.right - p.radius);
  p.y = clamp(p.y + p.vy * dt, ARENA.top + p.radius, ARENA.bottom - p.radius);

  p.fireTimer -= dt;
  if (input.firing && p.fireTimer <= 0) {
    p.fireTimer = 1 / stats.fireRate;
    for (let i = 0; i < stats.bulletCount; i++) {
      const angle = p.angle + (i - (stats.bulletCount - 1) / 2) * 0.07;
      const vx = Math.cos(angle), vy = Math.sin(angle);
      world.bullets.push({
        id: world.nextId++, x: p.x + vx * 18, y: p.y + vy * 18,
        vx: vx * PLAYER.bulletSpeed, vy: vy * PLAYER.bulletSpeed,
        radius: PLAYER.bulletRadius, pierce: stats.pierce,
        hitIds: [], damage: stats.damage, life: 1.5, dead: false,
      });
    }
    world.stats.shotsFired += stats.bulletCount;
    world.events.push({ type: EVENTS.shoot, x: p.x, y: p.y, angle: p.angle });
  }

  if (world.spawnBudget > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0 && visibleThreats(world) < maxAlive(world.wave)) {
      spawnEvent(world);
      world.spawnTimer = spawnInterval(world.wave) * world.rng.range(0.7, 1.3);
    }
  }

  for (const telegraph of world.telegraphs) {
    telegraph.t -= dt;
    if (telegraph.t <= 0) {
      world.enemies.push(createEnemy(telegraph.kind, telegraph.x, telegraph.y, world));
      telegraph.done = true;
    }
  }
  world.telegraphs = world.telegraphs.filter(telegraph => !telegraph.done);

  stepBoss(world, dt);
  for (const enemy of world.enemies) {
    if (!enemy.dead) stepEnemy(world, enemy, dt);
  }
  stepCombat(world, dt, input);
  checkWaveClear(world);
}

function spawnEvent(world) {
  const { rng, wave } = world;
  if (rng.chance(formationChance(wave)) && world.spawnBudget >= 5) {
    const pattern = rng.int(0, 2);
    const p = world.player;
    if (pattern === 0) {
      for (let k = 0; k < 6; k++) {
        if (world.spawnBudget < ENEMY_KINDS.stinger.cost) break;
        const angle = k * Math.PI / 3 + rng.range(0, 1);
        const x = clamp(p.x + Math.cos(angle) * 330, ARENA.left + 30, ARENA.right - 30);
        const y = clamp(p.y + Math.sin(angle) * 330, ARENA.top + 30, ARENA.bottom - 30);
        if (!addTelegraph(world, 'stinger', x, y)) break;
      }
    } else if (pattern === 1) {
      for (let k = 0; k < 5; k++) {
        if (world.spawnBudget < ENEMY_KINDS.weaver.cost) break;
        const x = clamp(
          (ARENA.left + ARENA.right) / 2 + (k - 2) * 110 + rng.range(-20, 20),
          ARENA.left + 30, ARENA.right - 30,
        );
        if (!addTelegraph(world, 'weaver', x, ARENA.top + 46)) break;
      }
    } else if (addTelegraph(world, 'rammer', ARENA.left + 40, p.y)) {
      addTelegraph(world, 'rammer', ARENA.right - 40, p.y);
    }
    return;
  }

  let kind = rng.pickWeighted(enemyWeights(wave));
  if (ENEMY_KINDS[kind].cost > world.spawnBudget) kind = 'stinger';
  const point = edgePoint(world);
  addTelegraph(world, kind, point.x, point.y);
}

function addTelegraph(world, kind, x, y) {
  const cost = ENEMY_KINDS[kind].cost;
  if (world.spawnBudget < cost) return false;
  world.telegraphs.push({ kind, x, y, t: 0.55, done: false });
  world.spawnBudget -= cost;
  world.events.push({ type: EVENTS.spawnTelegraph, x, y, kind });
  return true;
}

function edgePoint(world) {
  const { rng } = world;
  const p = world.player;
  const left = ARENA.left + 26, right = ARENA.right - 26;
  const top = ARENA.top + 26, bottom = ARENA.bottom - 26;
  for (let i = 0; i < 8; i++) {
    let x, y;
    switch (rng.int(0, 3)) {
      case 0: x = rng.range(left, right); y = top; break;
      case 1: x = right; y = rng.range(top, bottom); break;
      case 2: x = rng.range(left, right); y = bottom; break;
      default: x = left; y = rng.range(top, bottom); break;
    }
    if (Math.hypot(x - p.x, y - p.y) >= 240) return { x, y };
  }
  const midX = (ARENA.left + ARENA.right) / 2;
  const midY = (ARENA.top + ARENA.bottom) / 2;
  return {
    x: p.x < midX ? right : left,
    y: p.y < midY ? bottom : top,
  };
}
