// NOVA DRIFT
// field geometry, palette, enemy/boss/upgrade tables and wave tuning — every number the rules and renderer agree on

// Shared field geometry and palette.
export const VIEW = { width: 1280, height: 800 };
export const ARENA = { left: 40, right: 1240, top: 92, bottom: 758 };

export const COLORS = {
  background: '#05060f', grid: 'rgba(80,110,200,0.10)', arenaEdge: '#2b3a67',
  panel: 'rgba(8,14,30,0.92)', card: 'rgba(10,18,40,0.96)', cardEdge: '#37e6ff',
  player: '#37e6ff', playerEdge: '#e8fbff', bullet: '#fff59d', enemyBullet: '#ff5252',
  gem: '#69f0ae', text: '#f4f8ff', dim: '#8fa3c8', danger: '#ff3b57',
  gold: '#ffd54f', heart: '#ff4d6d', bomb: '#ffb74d', combo: '#37e6ff',
  bossBar: '#ff3b57', telegraph: 'rgba(255,82,82,0.55)',
};

// Player movement, combat, and scoring rules.
export const PLAYER = {
  radius: 14, speed: 265, fireRate: 7, bulletSpeed: 620, bulletRadius: 4, bulletDamage: 1,
  dashSpeed: 780, dashTime: 0.16, dashCooldown: 1.6, dashInvuln: 0.21, invulnTime: 1.2,
  startLives: 3, maxLives: 5, startBombs: 1, maxBombs: 5,
  bombRadius: 260, bombBossDamage: 20, magnetRadius: 90, grazeRadius: 30,
  dashThroughRadius: 34, pointBlankRadius: 110,
};

export const SCORE = {
  graze: 5, dashThrough: 15, pointBlankFactor: 2, waveClear: 100, noHitWave: 150,
  gem: 10, bossKill: 1000, bossTierBonus: 250,
};

export const COMBO = {
  perMultiplier: 4, maxMultiplier: 8, decaySeconds: 3.5,
  killGain: 1, grazeGain: 1, dashThroughGain: 2,
};

// Combat event names.
export const EVENTS = {
  shoot: 'shoot', enemyHit: 'enemyHit', enemyDeath: 'enemyDeath', shieldBlock: 'shieldBlock',
  graze: 'graze', dashThrough: 'dashThrough', dash: 'dash', bomb: 'bomb',
  playerHit: 'playerHit', gemPickup: 'gemPickup', waveClear: 'waveClear',
  waveStart: 'waveStart', bossStart: 'bossStart', bossDeath: 'bossDeath',
  bossPhase: 'bossPhase', upgradeChosen: 'upgradeChosen', gameOver: 'gameOver',
  mineExplode: 'mineExplode', spawnTelegraph: 'spawnTelegraph',
};

// Enemy definitions and behavior tuning.
export const ENEMY_KINDS = {
  stinger: {
    name: 'STINGER', radius: 13, hp: 2, speed: 96, score: 50, cost: 1, unlock: 1,
    color: '#ff4d6d', edge: '#ffd6de', sides: 3,
  },
  weaver: {
    name: 'WEAVER', radius: 12, hp: 2, speed: 86, score: 60, cost: 1, unlock: 2,
    color: '#b388ff', edge: '#e9ddff', sides: 4, swayAmp: 46, swayRate: 3.4,
  },
  burster: {
    name: 'BURSTER', radius: 18, hp: 3, speed: 70, score: 80, cost: 2, unlock: 3,
    color: '#ff9f43', edge: '#ffe3c2', sides: 8, shardCount: 3,
  },
  shard: {
    name: 'SHARD', radius: 8, hp: 1, speed: 152, score: 20, cost: 0, unlock: 99,
    color: '#ffd166', edge: '#fff3cf', sides: 3,
  },
  lancer: {
    name: 'LANCER', radius: 14, hp: 3, speed: 62, score: 100, cost: 2, unlock: 3,
    color: '#4dd0e1', edge: '#d8f7ff', sides: 5, keepRange: 300,
    fireEvery: 2.2, bulletSpeed: 215,
  },
  rammer: {
    name: 'RAMMER', radius: 15, hp: 4, speed: 82, score: 120, cost: 3, unlock: 4,
    color: '#ff6b35', edge: '#ffd9c9', sides: 4, lungeRange: 310,
    telegraphTime: 0.5, lungeSpeed: 540, lungeTime: 0.45, recoverTime: 0.8,
  },
  orbiter: {
    name: 'ORBITER', radius: 13, hp: 3, speed: 112, score: 130, cost: 3, unlock: 6,
    color: '#69f0ae', edge: '#dcffe9', sides: 6, orbitRadius: 232,
    fireEvery: 2.8, bulletSpeed: 200, spread: 0.16,
  },
  bastion: {
    name: 'BASTION', radius: 24, hp: 14, speed: 42, score: 250, cost: 5, unlock: 6,
    color: '#90a4c8', edge: '#e8eefc', sides: 7, shieldHalfArc: 1.22,
  },
  hive: {
    name: 'HIVE', radius: 20, hp: 8, speed: 50, score: 200, cost: 4, unlock: 7,
    color: '#f06292', edge: '#ffd7e8', sides: 0, keepRange: 310,
    spawnEvery: 3.0, maxMinions: 4,
  },
  sower: {
    name: 'SOWER', radius: 14, hp: 3, speed: 76, score: 150, cost: 3, unlock: 8,
    color: '#aed581', edge: '#eef7dc', sides: 5, mineEvery: 2.5,
  },
};

export const MINE = {
  radius: 10, armTime: 0.8, blastRadius: 72, lifeSeconds: 12, hp: 1, score: 15,
  color: '#c0ca33', edge: '#f4ffd6',
};

export const GEM = { radius: 6, lifeSeconds: 9, driftSpeed: 340 };

// Boss definitions and attack tuning.
export const BOSSES = [
  {
    id: 'warden', name: 'WARDEN-9', radius: 50, hp: 150, color: '#ff3b57',
    edge: '#ffd6de', sides: 8, moveSpeed: 55, ringEvery: 3.2, ringCount: 18,
    ringCountPhase2: 24, spreadEvery: 2.4, spreadCount: 5, bulletSpeed: 175, summonEvery: 6,
  },
  {
    id: 'maelstrom', name: 'MAELSTROM', radius: 54, hp: 245, color: '#b388ff',
    edge: '#e9ddff', sides: 6, moveSpeed: 70, spiralEvery: 0.14, spiralSpeed: 175,
    chargeEvery: 5.5, chargeSpeed: 430, telegraphTime: 0.6,
  },
  {
    id: 'voidbloom', name: 'VOIDBLOOM', radius: 56, hp: 340, color: '#69f0ae',
    edge: '#dcffe9', sides: 9, moveSpeed: 48, burstEvery: 2.6, burstCount: 7,
    ringEvery: 4.2, ringCount: 22, shieldCycle: 5.0, shieldUpTime: 2.2,
    summonEvery: 7, bulletSpeed: 185,
  },
];

// Upgrade choices and card layout.
export const UPGRADES = [
  { id: 'rapid', name: 'RAPID CYCLER', blurb: 'Fire rate +18%', maxStacks: 5, weight: 10 },
  { id: 'multishot', name: 'SPLIT LANCE', blurb: '+1 bullet per shot', maxStacks: 3, weight: 7 },
  { id: 'pierce', name: 'PHASE ROUNDS', blurb: 'Bullets pierce +1 enemy', maxStacks: 3, weight: 7 },
  { id: 'damage', name: 'HEAVY CORES', blurb: 'Bullet damage +1', maxStacks: 4, weight: 5 },
  { id: 'dashdrive', name: 'DASH DRIVE', blurb: 'Dash cooldown -18%', maxStacks: 4, weight: 8 },
  { id: 'thrusters', name: 'ION THRUSTERS', blurb: 'Move speed +10%', maxStacks: 4, weight: 8 },
  { id: 'magnet', name: 'TRACTOR FIELD', blurb: 'Gem magnet +45 radius', maxStacks: 4, weight: 8 },
  { id: 'plating', name: 'HULL PLATING', blurb: '+1 max hull, repair 1', maxStacks: 3, weight: 6 },
  { id: 'bombbay', name: 'BOMB BAY', blurb: '+1 bomb now', maxStacks: 5, weight: 6 },
  { id: 'comboengine', name: 'COMBO ENGINE', blurb: 'Combo lasts +25% longer', maxStacks: 3, weight: 7 },
];

export const UPGRADE_CARDS = { w: 300, h: 196, gap: 28, y: 318 };

// Wave pacing and lookup helpers.
export function waveBudget(wave) {
  return isBossWave(wave) ? 8 : 6 + wave * 3;
}

export function spawnInterval(wave) {
  return Math.max(0.35, 1.1 * Math.pow(0.92, wave - 1));
}

export function maxAlive(wave) {
  return Math.min(26, 13 + wave);
}

export function isBossWave(wave) {
  return wave % 5 === 0;
}

export function bossForWave(wave) {
  const tier = Math.floor(wave / 5);
  const spec = BOSSES[(tier - 1) % 3];
  const hp = Math.round(spec.hp * (1 + 0.35 * (tier - 1)));
  return { spec, tier, hp };
}

export function enemyWeights(wave) {
  const WEIGHTS = {
    stinger: 30, weaver: 16, burster: 10, lancer: 11, rammer: 10,
    orbiter: 9, bastion: 5, hive: 6, sower: 6,
  };

  return Object.entries(ENEMY_KINDS)
    .filter(([, kind]) => kind.unlock <= wave && kind.cost > 0)
    .map(([id]) => ({ value: id, weight: WEIGHTS[id] }));
}

export function formationChance(wave) {
  return wave < 4 ? 0 : Math.min(0.3, 0.1 + wave * 0.015);
}

export function upgradeById(id) {
  return UPGRADES.find((upgrade) => upgrade.id === id) ?? null;
}
