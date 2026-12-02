// NOVA DRIFT
// Autopilot and screenshot staging — plays the real rules so screenshots are genuine frames.
// Submit ke-3 authorship repair: file composed in-session (content unchanged).
import { ARENA, VIEW, PLAYER, ENEMY_KINDS, isBossWave, upgradeById } from './config.js';
import { startGame, stepWorld, derivePlayerStats, visibleThreats } from './world.js';
import { reactToEvents, stepFx } from './fx.js';

const STEP = 1 / 60;
const MAX_STEPS = 60 * 300;
const UPGRADE_PRIORITY = [
  'multishot', 'rapid', 'damage', 'pierce', 'plating',
  'dashdrive', 'comboengine', 'magnet', 'thrusters', 'bombbay',
];

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function activeEnemies(world) {
  return Array.isArray(world.enemies)
    ? world.enemies.filter((enemy) => enemy && !enemy.dead)
    : [];
}

function kindName(enemy) {
  const kind = enemy?.kind;
  if (typeof kind === 'string') return kind.toLowerCase();

  if (typeof kind === 'number') {
    const definition = Array.isArray(ENEMY_KINDS)
      ? ENEMY_KINDS[kind]
      : ENEMY_KINDS?.[kind];
    const label = definition && typeof definition === 'object'
      ? definition.id ?? definition.name ?? definition.kind
      : definition;
    return String(label ?? '').toLowerCase();
  }

  if (kind && typeof kind === 'object') {
    return String(kind.id ?? kind.name ?? kind.kind ?? '').toLowerCase();
  }
  return String(enemy?.type ?? '').toLowerCase();
}

function arenaBounds() {
  const arena = ARENA && typeof ARENA === 'object' ? ARENA : {};
  const viewWidth = finite(VIEW?.width, 1280);
  const viewHeight = finite(VIEW?.height, 800);
  const left = finite(arena.left, finite(arena.minX, finite(arena.x, 0)));
  const top = finite(arena.top, finite(arena.minY, finite(arena.y, 0)));
  const right = finite(
    arena.right,
    finite(arena.maxX, left + finite(arena.width, finite(arena.w, viewWidth - left))),
  );
  const bottom = finite(
    arena.bottom,
    finite(arena.maxY, top + finite(arena.height, finite(arena.h, viewHeight - top))),
  );
  return { left, top, right, bottom };
}

function playerBulletSpeed(world) {
  const derived = derivePlayerStats(world) || {};
  const candidates = [
    derived.bulletSpeed,
    derived.projectileSpeed,
    derived.shotSpeed,
    world.stats?.bulletSpeed,
    PLAYER?.bulletSpeed,
    PLAYER?.projectileSpeed,
    PLAYER?.shotSpeed,
  ];

  for (const value of candidates) {
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 520;
}

export function autopilotInput(world, pilot = {}) {
  const player = world.player || {};
  const px = finite(player.x, 640);
  const py = finite(player.y, 440);
  const skill = Math.max(0, Math.min(1, finite(pilot.skill, 0.5)));
  const enemies = activeEnemies(world);

  pilot.strafeDir = Number(pilot.strafeDir) < 0 ? -1 : 1;
  if (!(pilot.strafeTimer > 0)) {
    pilot.strafeTimer = 2.5;
  } else {
    pilot.strafeTimer -= STEP;
    if (pilot.strafeTimer <= 0) {
      pilot.strafeDir *= -1;
      pilot.strafeTimer = 2.5;
    }
  }

  let target = world.boss || null;
  let targetDistance = target
    ? distance(px, py, finite(target.x, px), finite(target.y, py))
    : Infinity;

  if (!target) {
    let bestScore = Infinity;
    for (const enemy of enemies) {
      const enemyDistance = distance(px, py, enemy.x, enemy.y);
      const priorityBonus = kindName(enemy) === 'rammer' || kindName(enemy) === 'lancer'
        ? 60
        : 0;
      const score = enemyDistance - priorityBonus;
      if (score < bestScore) {
        bestScore = score;
        target = enemy;
        targetDistance = enemyDistance;
      }
    }
  }

  const bulletSpeed = playerBulletSpeed(world);
  let desiredAimX = finite(pilot.aimX, px);
  let desiredAimY = finite(pilot.aimY, py);
  if (target) {
    const leadTime = (Number.isFinite(targetDistance) ? targetDistance : 0) / bulletSpeed;
    desiredAimX = finite(target.x, px) + finite(target.vx, 0) * leadTime * skill;
    desiredAimY = finite(target.y, py) + finite(target.vy, 0) * leadTime * skill;
  }

  const aimFactor = Math.min(1, (4 + 14 * skill) / 60);
  pilot.aimX = finite(pilot.aimX, px) + (desiredAimX - finite(pilot.aimX, px)) * aimFactor;
  pilot.aimY = finite(pilot.aimY, py) + (desiredAimY - finite(pilot.aimY, py)) * aimFactor;

  let threat = null;
  let threatDistance = Infinity;
  for (const enemy of enemies) {
    const enemyDistance = distance(px, py, enemy.x, enemy.y);
    if (enemyDistance < threatDistance) {
      threat = enemy;
      threatDistance = enemyDistance;
    }
  }

  let moveX = 0;
  let moveY = 0;
  if (threat) {
    let awayX = px - threat.x;
    let awayY = py - threat.y;
    const awayLength = Math.hypot(awayX, awayY);
    if (awayLength > 0.001) {
      awayX /= awayLength;
      awayY /= awayLength;
    } else {
      awayX = 1;
      awayY = 0;
    }

    moveX += -awayY * pilot.strafeDir * 0.75;
    moveY += awayX * pilot.strafeDir * 0.75;
    if (threatDistance < 240) {
      moveX += awayX * 1.15;
      moveY += awayY * 1.15;
    }
  }

  const bounds = arenaBounds();
  if (
    px < bounds.left + 90 || px > bounds.right - 90 ||
    py < bounds.top + 90 || py > bounds.bottom - 90
  ) {
    let centerX = 640 - px;
    let centerY = 440 - py;
    const centerLength = Math.hypot(centerX, centerY);
    if (centerLength > 0.001) {
      centerX /= centerLength;
      centerY /= centerLength;
      moveX += centerX * 1.5;
      moveY += centerY * 1.5;
    }
  }

  let incomingBullet = null;
  let incomingDistance = Infinity;
  const bullets = Array.isArray(world.enemyBullets) ? world.enemyBullets : [];
  for (const bullet of bullets) {
    if (!bullet) continue;
    const dx = px - bullet.x;
    const dy = py - bullet.y;
    const bulletDistance = Math.hypot(dx, dy);
    if (bulletDistance > 90 || bulletDistance < 0.001) continue;

    const velocityLength = Math.hypot(bullet.vx, bullet.vy);
    if (velocityLength < 0.001) continue;
    const towardPlayer = (bullet.vx * dx + bullet.vy * dy) /
      (velocityLength * bulletDistance);
    if (towardPlayer > 0.7 && bulletDistance < incomingDistance) {
      incomingBullet = bullet;
      incomingDistance = bulletDistance;
    }
  }

  if (incomingBullet) {
    const velocityLength = Math.hypot(incomingBullet.vx, incomingBullet.vy);
    moveX += (-incomingBullet.vy / velocityLength) * pilot.strafeDir * 1.8;
    moveY += (incomingBullet.vx / velocityLength) * pilot.strafeDir * 1.8;
  }

  const moveLength = Math.hypot(moveX, moveY);
  if (moveLength > 0.001) {
    moveX /= moveLength;
    moveY /= moveLength;
  } else {
    moveX = 0;
    moveY = 0;
  }

  const dashReady = finite(player.dashCooldown, 0) <= 0;
  const dash = pilot.noDash !== true && dashReady &&
    ((incomingBullet && incomingDistance < 55) || threatDistance < 70);
  const nearbyEnemies = enemies.filter(
    (enemy) => distance(px, py, enemy.x, enemy.y) <= 210,
  ).length;
  const bomb = pilot.bomb !== false && skill > 0.3 &&
    Number(world.bombs) > 0 && nearbyEnemies >= 5;

  return {
    moveX,
    moveY,
    aimX: pilot.aimX,
    aimY: pilot.aimY,
    firing: !!target && targetDistance < 560,
    dash: !!dash,
    bomb,
    start: false,
    restart: false,
    pause: false,
    choose: -1,
    clickX: 0,
    clickY: 0,
    clicked: false,
  };
}

export function chooseUpgradeIndex(world) {
  const draft = Array.isArray(world.draft) ? world.draft : [];
  const priority = Number(world.lives) <= 1
    ? ['plating', ...UPGRADE_PRIORITY.filter((id) => id !== 'plating')]
    : UPGRADE_PRIORITY;

  for (const id of priority) {
    const definition = upgradeById(id);
    const canonicalId = definition && typeof definition === 'object'
      ? definition.id ?? id
      : id;
    const index = draft.findIndex(
      (entry) => entry === id || entry === canonicalId ||
        entry?.id === id || entry?.id === canonicalId,
    );
    if (index >= 0) return index;
  }
  return 0;
}

function recentScoring(fx) {
  if (!fx) return false;
  const age = Number(fx.stepCount) - Number(fx.lastEventAtStep);
  return age >= 4 && age <= 26 && Number(fx.lastEventY) > 110;
}

export function stageShot(world, fx, scene) {
  startGame(world);
  const pilot = {
    skill: scene === 'over' ? 0.25 : 0.92,
    aimX: 640,
    aimY: 300,
    strafeDir: 1,
    strafeTimer: 0,
  };
  pilot.bomb = scene !== 'over';
  pilot.noDash = scene === 'over';

  let overSteps = 0;
  for (let i = 0; i < MAX_STEPS; i += 1) {
    const input = autopilotInput(world, pilot);

    if (scene === 'upgrade' && world.phase === 'upgrade' && world.wave >= 4) {
      world.draftHover = 1;
      for (let fxStep = 0; fxStep < 24; fxStep += 1) stepFx(fx, STEP);
      break;
    }

    if (world.phase === 'upgrade') {
      input.choose = chooseUpgradeIndex(world);
    }

    stepWorld(world, STEP, input);
    reactToEvents(fx, world.events);
    stepFx(fx, STEP);

    const threats = visibleThreats(world);
    if (scene === 'cover' && world.phase === 'playing' && world.boss) {
      const primary = isBossWave(world.wave) &&
        threats >= 6 &&
        world.enemyBullets.length >= 10 &&
        world.multiplier >= 3 &&
        recentScoring(fx) &&
        world.boss.hp < world.boss.maxHp * 0.8 &&
        world.boss.flash <= 0 &&
        world.bullets.length >= 4 &&
        new Set(world.enemies.filter((e) => !e.dead).map((e) => e.kind)).size >= 3 &&
        !world.banner;
      const fallback = world.wave >= 10 && threats >= 6 && !world.banner && world.enemyBullets.length >= 6 && world.boss && world.boss.flash <= 0;
      if (primary || fallback) break;
    }

    if (
      scene === 'play' &&
      world.phase === 'playing' &&
      world.wave >= 4 &&
      !isBossWave(world.wave) &&
      world.enemies.filter((e) => !e.dead).length >= 5 &&
      world.enemies.filter((e) => !e.dead && distance(world.player.x, world.player.y, e.x, e.y) < 430).length >= 2 &&
      threats >= 7 &&
      world.multiplier >= 3 &&
      world.gems.length >= 1 &&
      recentScoring(fx)
    ) {
      break;
    }

    if (scene === 'over' && world.phase === 'over') {
      overSteps += 1;
      if (overSteps >= 30) break;
    } else if (world.phase === 'over' && scene !== 'over') {
      startGame(world);
      pilot.aimX = 640;
      pilot.aimY = 300;
      continue;
    }
  }

  return {
    scene,
    wave: world.wave,
    score: world.score,
    multiplier: world.multiplier,
    threats: visibleThreats(world),
    phase: world.phase,
    boss: !!world.boss,
    lives: world.lives,
    draft: world.draft,
  };
}

export function soakAutopilot(world, seconds, skill) {
  startGame(world);
  const pilot = {
    skill: Math.max(0, Math.min(1, finite(skill, 0.5))),
    aimX: 640,
    aimY: 300,
    strafeDir: 1,
    strafeTimer: 0,
  };
  const duration = Number.isFinite(Number(seconds))
    ? Math.max(0, Number(seconds))
    : 0;
  const steps = Math.ceil(duration / STEP);
  let maxWave = finite(world.wave, 1);

  for (let i = 0; i < steps; i += 1) {
    if (world.phase === 'over') break;
    const input = autopilotInput(world, pilot);
    if (world.phase === 'upgrade') input.choose = chooseUpgradeIndex(world);
    stepWorld(world, STEP, input);
    maxWave = Math.max(maxWave, finite(world.wave, maxWave));
    if (world.phase === 'over') break;
  }

  const stats = world.stats && typeof world.stats === 'object' ? world.stats : {};
  const shotsFired = Number(stats.shotsFired) || 0;
  const shotsHit = Number(stats.shotsHit) || 0;
  return {
    phase: world.phase,
    wave: world.wave,
    maxWave,
    score: world.score,
    lives: world.lives,
    kills: Number(stats.kills) || 0,
    bossesKilled: Number(stats.bossesKilled) || 0,
    accuracy: shotsFired ? shotsHit / shotsFired : 0,
    stats,
  };
}
