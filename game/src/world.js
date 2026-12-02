// NOVA DRIFT
// The arena itself: run state, wave direction, spawn telegraphs, and the
// between-wave upgrade draft. Combat judges collisions; this module directs.

import {
  ARENA, ENEMY_KINDS, EVENTS, PLAYER, SCORE, UPGRADES, UPGRADE_CARDS, VIEW,
  enemyWeights, formationChance, isBossWave, maxAlive, spawnInterval,
  upgradeById, waveBudget,
} from './config.js';
import { createRandom } from './random.js';
import {
  computeStats, decayCombo, addScore, stepBullets, stepContact,
  stepDashThrough, stepEnemyBullets, stepGems, stepMines, stepPlayer,
  tryBomb, tryFire,
} from './combat.js';
import { createEnemy, spawnBoss, stepBoss, stepEnemy } from './enemies.js';

const TAU = Math.PI * 2;
const SPAWN_TELEGRAPH_SECONDS = 0.7;
const BANNER_SECONDS = 2.2;

function makePlayer() {
  return {
    x: VIEW.width / 2,
    y: (ARENA.top + ARENA.bottom) / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirY: -1,
    dashId: 0,
    invulnFor: 0,
    fireT: 0,
    thrust: 0,
  };
}

function makeStats() {
  return {
    kills: 0,
    bossesKilled: 0,
    shotsFired: 0,
    shotsHit: 0,
    grazes: 0,
    dashThroughs: 0,
    bombsUsed: 0,
    wavesCleared: 0,
  };
}

export function createWorld(seed = 7) {
  const world = {
    seed,
    rng: createRandom(seed),
    phase: 'title',
    time: 0,
    nextId: 1,
    player: makePlayer(),
    enemies: [],
    boss: null,
    bullets: [],
    enemyBullets: [],
    gems: [],
    mines: [],
    telegraphs: [],
    score: 0,
    best: 0,
    lives: PLAYER.startLives,
    maxLives: PLAYER.startLives,
    bombs: PLAYER.startBombs,
    wave: 1,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    upgrades: {},
    draft: [],
    draftHover: 0,
    banner: null,
    events: [],
    stats: makeStats(),
    deathReason: null,
    killer: '',
    waveHitTaken: false,
    budgetLeft: 0,
    spawnT: 0,
    waveActive: false,
  };
  return world;
}

function emit(world, event) {
  world.events.push(event);
}

function setBanner(world, text, sub = '') {
  world.banner = { text, sub, t: BANNER_SECONDS };
}

function stepBanner(world, dt) {
  if (!world.banner) return;
  world.banner.t -= dt;
  if (world.banner.t <= 0) world.banner = null;
}

// Derived numbers the screens and renderer read alongside the raw stack.
export function derivePlayerStats(world) {
  const stats = computeStats(world);
  return {
    ...stats,
    lives: world.lives,
    bombs: world.bombs,
    comboDecaySeconds: stats.comboDecay,
    multiplier: world.multiplier,
    combo: world.combo,
  };
}

// Everything currently able to hurt the player, in one flat list. The
// autopilot steers by it and the staging code counts it.
export function visibleThreats(world) {
  const threats = [];
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    threats.push({
      id: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y,
      vx: enemy.vx, vy: enemy.vy, radius: enemy.radius, hp: enemy.hp,
    });
  }
  if (world.boss && !world.boss.dead) {
    threats.push({
      id: world.boss.id, kind: 'boss', x: world.boss.x, y: world.boss.y,
      vx: world.boss.vx, vy: world.boss.vy, radius: world.boss.radius,
      hp: world.boss.hp,
    });
  }
  for (const bullet of world.enemyBullets) {
    if (bullet.dead) continue;
    threats.push({
      id: bullet.id, kind: 'bullet', x: bullet.x, y: bullet.y,
      vx: bullet.vx, vy: bullet.vy, radius: bullet.radius, hp: 1,
    });
  }
  for (const mine of world.mines) {
    if (mine.dead) continue;
    threats.push({
      id: mine.id, kind: 'mine', x: mine.x, y: mine.y,
      vx: 0, vy: 0, radius: mine.radius, hp: mine.hp,
    });
  }
  return threats;
}

// Card geometry has two callers: the draft screen asks for a card rectangle
// by index, while the world asks which card a point lands on. Support both.
function cardRect(index) {
  const totalW = 3 * UPGRADE_CARDS.w + 2 * UPGRADE_CARDS.gap;
  const x0 = (VIEW.width - totalW) / 2;
  return {
    x: x0 + index * (UPGRADE_CARDS.w + UPGRADE_CARDS.gap),
    y: UPGRADE_CARDS.y,
    w: UPGRADE_CARDS.w,
    h: UPGRADE_CARDS.h,
    width: UPGRADE_CARDS.w,
    height: UPGRADE_CARDS.h,
  };
}

export function upgradeCardAt(a, b, c) {
  if (typeof a === 'number' && b === undefined) {
    return cardRect(Math.max(0, Math.min(2, Math.floor(a))));
  }
  const world = a;
  if (c === undefined && typeof b === 'number') {
    return cardRect(Math.max(0, Math.min(2, Math.floor(b))));
  }
  const x = b;
  const y = c;
  const count = world && Array.isArray(world.draft) ? world.draft.length : 3;
  for (let i = 0; i < count; i += 1) {
    const rect = cardRect(i);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return i;
    }
  }
  return -1;
}

export function startGame(world) {
  world.rng = createRandom(world.seed);
  world.nextId = 1;
  world.player = makePlayer();
  world.enemies = [];
  world.boss = null;
  world.bullets = [];
  world.enemyBullets = [];
  world.gems = [];
  world.mines = [];
  world.telegraphs = [];
  world.score = 0;
  world.lives = PLAYER.startLives;
  world.maxLives = PLAYER.startLives;
  world.bombs = PLAYER.startBombs;
  world.combo = 0;
  world.comboTimer = 0;
  world.multiplier = 1;
  world.upgrades = {};
  world.draft = [];
  world.draftHover = 0;
  world.stats = makeStats();
  world.deathReason = null;
  world.killer = '';
  world.phase = 'playing';
  startWave(world, 1);
  return world;
}

function startWave(world, wave) {
  world.wave = wave;
  world.waveHitTaken = false;
  world.budgetLeft = waveBudget(wave);
  world.spawnT = 0.55;
  world.waveActive = true;
  world.telegraphs = [];
  world.bullets = [];
  world.enemyBullets = [];
  emit(world, { type: EVENTS.waveStart, wave });
  if (isBossWave(wave)) {
    const boss = spawnBoss(world);
    setBanner(world, `WAVE ${wave}`, `BOSS — ${boss.name}`);
  } else {
    setBanner(world, `WAVE ${wave}`, wave === 1 ? 'SURVIVE THE DRIFT' : '');
  }
}

function spawnPosition(world) {
  const player = world.player;
  let best = null;
  let bestDist = -1;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const edge = world.rng.int(0, 3);
    let x;
    let y;
    if (edge === 0) {
      x = world.rng.range(ARENA.left + 30, ARENA.right - 30);
      y = ARENA.top + 34;
    } else if (edge === 1) {
      x = world.rng.range(ARENA.left + 30, ARENA.right - 30);
      y = ARENA.bottom - 34;
    } else if (edge === 2) {
      x = ARENA.left + 34;
      y = world.rng.range(ARENA.top + 30, ARENA.bottom - 30);
    } else {
      x = ARENA.right - 34;
      y = world.rng.range(ARENA.top + 30, ARENA.bottom - 30);
    }
    const dist = Math.hypot(x - player.x, y - player.y);
    if (dist > bestDist) {
      bestDist = dist;
      best = { x, y };
    }
    if (dist >= 240) return { x, y };
  }
  return best;
}

function queueSpawn(world, kind, x, y) {
  const spec = ENEMY_KINDS[kind];
  world.telegraphs.push({
    id: world.nextId++,
    kind,
    x,
    y,
    radius: spec.radius,
    t: SPAWN_TELEGRAPH_SECONDS,
    maxT: SPAWN_TELEGRAPH_SECONDS,
  });
  emit(world, { type: EVENTS.spawnTelegraph, x, y, kind });
}

function queueFormation(world, kind) {
  const anchor = spawnPosition(world);
  const count = world.rng.int(3, 5);
  const baseAngle = world.rng.range(0, TAU);
  const spacing = 44;
  let spent = 0;
  for (let i = 0; i < count; i += 1) {
    const offset = (i - (count - 1) / 2) * spacing;
    const x = anchor.x + Math.cos(baseAngle) * offset;
    const y = anchor.y + Math.sin(baseAngle) * offset;
    const clampedX = Math.max(ARENA.left + 24, Math.min(ARENA.right - 24, x));
    const clampedY = Math.max(ARENA.top + 24, Math.min(ARENA.bottom - 24, y));
    queueSpawn(world, kind, clampedX, clampedY);
    spent += ENEMY_KINDS[kind].cost;
  }
  return spent;
}

// The spawn director spends the wave budget through telegraphed arrivals,
// sometimes as a formation, never past the alive cap.
function stepSpawning(world, dt) {
  for (let i = world.telegraphs.length - 1; i >= 0; i -= 1) {
    const mark = world.telegraphs[i];
    mark.t -= dt;
    if (mark.t <= 0) {
      world.telegraphs.splice(i, 1);
      world.enemies.push(createEnemy(mark.kind, mark.x, mark.y, world));
    }
  }

  if (world.budgetLeft <= 0) return;
  world.spawnT -= dt;
  if (world.spawnT > 0) return;
  world.spawnT = spawnInterval(world.wave);

  const alive = world.enemies.filter((enemy) => !enemy.dead).length
    + world.telegraphs.length;
  if (alive >= maxAlive(world.wave)) return;

  const weights = enemyWeights(world.wave);
  if (!weights.length) return;

  if (world.rng.chance(formationChance(world.wave))) {
    const cheapKinds = weights.filter(
      (entry) => ENEMY_KINDS[entry.value].cost <= 2,
    );
    const kind = world.rng.pickWeighted(cheapKinds.length ? cheapKinds : weights);
    if (kind && ENEMY_KINDS[kind].cost * 3 <= world.budgetLeft) {
      world.budgetLeft -= queueFormation(world, kind);
      return;
    }
  }

  const kind = world.rng.pickWeighted(weights);
  if (!kind) return;
  const cost = ENEMY_KINDS[kind].cost;
  if (cost > world.budgetLeft) {
    const affordable = weights.filter(
      (entry) => ENEMY_KINDS[entry.value].cost <= world.budgetLeft,
    );
    if (!affordable.length) {
      world.budgetLeft = 0;
      return;
    }
    const fallback = world.rng.pickWeighted(affordable);
    const spot = spawnPosition(world);
    queueSpawn(world, fallback, spot.x, spot.y);
    world.budgetLeft -= ENEMY_KINDS[fallback].cost;
    return;
  }
  const spot = spawnPosition(world);
  queueSpawn(world, kind, spot.x, spot.y);
  world.budgetLeft -= cost;
}

function availableUpgrades(world) {
  return UPGRADES.filter((upgrade) => {
    const owned = Math.floor(Number(world.upgrades[upgrade.id]) || 0);
    return owned < upgrade.maxStacks;
  });
}

// Draft three distinct cards, weighted, from whatever is not yet maxed.
function rollDraft(world) {
  const pool = availableUpgrades(world).map((upgrade) => ({
    value: upgrade.id,
    weight: upgrade.weight,
  }));
  const draft = [];
  while (draft.length < 3 && pool.length) {
    const picked = world.rng.pickWeighted(pool);
    if (!picked) break;
    draft.push(picked);
    const index = pool.findIndex((entry) => entry.value === picked);
    if (index >= 0) pool.splice(index, 1);
  }
  while (draft.length < 3) draft.push('bombbay');
  return draft;
}

function applyUpgrade(world, index) {
  const id = world.draft[index];
  if (!id) return false;
  const upgrade = upgradeById(id);
  world.upgrades[id] = Math.floor(Number(world.upgrades[id]) || 0) + 1;
  if (id === 'plating') {
    world.maxLives = Math.min(PLAYER.maxLives, world.maxLives + 1);
    world.lives = Math.min(world.maxLives, world.lives + 1);
  } else if (id === 'bombbay') {
    world.bombs = Math.min(PLAYER.maxBombs, world.bombs + 1);
  }
  emit(world, {
    type: EVENTS.upgradeChosen,
    name: upgrade ? upgrade.name : id.toUpperCase(),
    id,
  });
  world.draft = [];
  world.draftHover = 0;
  world.phase = 'playing';
  startWave(world, world.wave + 1);
  return true;
}

function finishWave(world) {
  world.waveActive = false;
  world.stats.wavesCleared += 1;
  let bonus = SCORE.waveClear;
  if (!world.waveHitTaken) bonus += SCORE.noHitWave;
  const points = addScore(world, bonus);
  emit(world, { type: EVENTS.waveClear, points, wave: world.wave });
  world.draft = rollDraft(world);
  world.draftHover = 0;
  world.phase = 'upgrade';
  setBanner(world, `WAVE ${world.wave} CLEAR`, world.waveHitTaken ? '' : 'NO-HIT BONUS');
}

function waveCleared(world) {
  if (!world.waveActive) return false;
  if (world.budgetLeft > 0) return false;
  if (world.telegraphs.length > 0) return false;
  if (world.enemies.some((enemy) => !enemy.dead)) return false;
  if (world.boss && !world.boss.dead) return false;
  return true;
}

function cleanupDead(world) {
  world.enemies = world.enemies.filter((enemy) => !enemy.dead);
  world.bullets = world.bullets.filter((bullet) => !bullet.dead);
  world.enemyBullets = world.enemyBullets.filter((bullet) => !bullet.dead);
  world.gems = world.gems.filter((gem) => !gem.dead);
  world.mines = world.mines.filter((mine) => !mine.dead);
  if (world.boss && world.boss.dead) world.boss = null;
}

function stepUpgradePhase(world, dt, input) {
  stepBanner(world, dt);
  const stats = computeStats(world);
  stepGems(world, dt, stats);
  cleanupDead(world);

  const hover = upgradeCardAt(world, input.aimX ?? -1, input.aimY ?? -1);
  if (hover >= 0) world.draftHover = hover;

  if (typeof input.choose === 'number' && input.choose >= 0 && input.choose < world.draft.length) {
    applyUpgrade(world, input.choose);
    return;
  }
  if (input.clicked) {
    const picked = upgradeCardAt(world, input.clickX ?? -1, input.clickY ?? -1);
    if (picked >= 0) applyUpgrade(world, picked);
  }
}

function stepPlaying(world, dt, input) {
  const stats = computeStats(world);
  stepBanner(world, dt);
  decayCombo(world, dt, stats);

  stepPlayer(world, dt, input, stats);
  if (input.bomb) tryBomb(world, stats);
  tryFire(world, input, stats);

  stepSpawning(world, dt);
  for (const enemy of world.enemies) stepEnemy(world, enemy, dt);
  stepBoss(world, dt);

  stepBullets(world, dt, stats);
  stepDashThrough(world, stats);
  stepEnemyBullets(world, dt, stats);
  stepContact(world);
  stepMines(world, dt);
  stepGems(world, dt, stats);

  cleanupDead(world);

  if (world.phase === 'playing' && waveCleared(world)) {
    finishWave(world);
  }
}

// One fixed step. Events are rebuilt per step so the effects and audio
// layers can consume exactly what this step produced.
export function stepWorld(world, dt, input = {}) {
  world.events = [];
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.05)) : 0;
  world.time += step;

  if (world.phase === 'title' || world.phase === 'over') {
    stepBanner(world, step);
    return world;
  }
  if (world.phase === 'paused') return world;
  if (world.phase === 'upgrade') {
    stepUpgradePhase(world, step, input);
    return world;
  }
  if (world.phase === 'playing') {
    stepPlaying(world, step, input);
  }
  return world;
}
