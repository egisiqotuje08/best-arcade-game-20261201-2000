// NOVA DRIFT
// The autopilot: a pilot that plays the real rules well enough to stage
// screenshots and soak-test balance. Skill bends reaction, aim, and nerve.

import { ARENA, PLAYER, isBossWave } from './config.js';
import { reactToEvents, stepFx } from './fx.js';
import { createRandom } from './random.js';
import { startGame, stepWorld, visibleThreats } from './world.js';

const STEP = 1 / 60;
const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizePilot(pilot) {
  if (typeof pilot === 'number') {
    return { skill: clamp(pilot, 0, 1), rng: createRandom(555), thinkT: 0, moveX: 0, moveY: 0, strafeDir: 1, strafeT: 0, aimAngle: 0, panicT: 0 };
  }
  const p = pilot && typeof pilot === 'object' ? pilot : {};
  if (typeof p.skill !== 'number') p.skill = 0.85;
  p.skill = clamp(p.skill, 0, 1);
  if (!p.rng) p.rng = createRandom(9000 + Math.round(p.skill * 1000));
  if (typeof p.thinkT !== 'number') p.thinkT = 0;
  if (typeof p.moveX !== 'number') p.moveX = 0;
  if (typeof p.moveY !== 'number') p.moveY = 0;
  if (typeof p.strafeDir !== 'number') p.strafeDir = 1;
  if (typeof p.strafeT !== 'number') p.strafeT = 0;
  if (typeof p.aimAngle !== 'number') p.aimAngle = 0;
  if (typeof p.panicT !== 'number') p.panicT = 0;
  return p;
}

function pickTarget(world) {
  if (world.boss && !world.boss.dead) return world.boss;
  const player = world.player;
  let best = null;
  let bestScore = Infinity;
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const score = dist + enemy.hp * 9 - (enemy.kind === 'rammer' && enemy.state === 'lunge' ? 160 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }
  return best;
}

function nearestGem(world) {
  const player = world.player;
  let best = null;
  let bestDist = Infinity;
  for (const gem of world.gems) {
    if (gem.dead) continue;
    const dist = Math.hypot(gem.x - player.x, gem.y - player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = gem;
    }
  }
  return best;
}

// Seconds until a bullet's closest approach, and how close that pass gets.
function bulletThreat(player, bullet) {
  const relX = bullet.x - player.x;
  const relY = bullet.y - player.y;
  const speedSq = bullet.vx * bullet.vx + bullet.vy * bullet.vy;
  if (speedSq < 1) return { time: 99, miss: Math.hypot(relX, relY) };
  const time = Math.max(0, -(relX * bullet.vx + relY * bullet.vy) / speedSq);
  const closestX = relX + bullet.vx * time;
  const closestY = relY + bullet.vy * time;
  return { time, miss: Math.hypot(closestX, closestY), closestX, closestY };
}

function strongMovement(world, pilot) {
  const player = world.player;
  const target = pickTarget(world);
  let moveX = 0;
  let moveY = 0;

  pilot.strafeT -= STEP;
  if (pilot.strafeT <= 0) {
    pilot.strafeT = pilot.rng.range(1.6, 3.2);
    if (pilot.rng.chance(0.4)) pilot.strafeDir *= -1;
  }

  if (target) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const ideal = target.kind === 'boss' ? 300 : 255;
    const radial = clamp((dist - ideal) / 130, -1, 1);
    moveX += ux * radial * 1.05;
    moveY += uy * radial * 1.05;
    moveX += -uy * pilot.strafeDir * 0.95;
    moveY += ux * pilot.strafeDir * 0.95;
  } else {
    const centerX = (ARENA.left + ARENA.right) / 2;
    const centerY = (ARENA.top + ARENA.bottom) / 2;
    moveX += (centerX - player.x) / 220;
    moveY += (centerY - player.y) / 220;
  }

  let nearestDanger = Infinity;
  for (const threat of visibleThreats(world)) {
    const dx = player.x - threat.x;
    const dy = player.y - threat.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    nearestDanger = Math.min(nearestDanger, dist);
    if (threat.kind === 'bullet') {
      const forecast = bulletThreat(player, threat);
      if (forecast.time < 0.55 && forecast.miss < 46) {
        const urgency = (0.55 - forecast.time) * 3.2 + (46 - forecast.miss) / 22;
        const bulletAngle = Math.atan2(threat.vy, threat.vx);
        const side = (forecast.closestX * -Math.sin(bulletAngle)
          + forecast.closestY * Math.cos(bulletAngle)) >= 0 ? 1 : -1;
        moveX += Math.cos(bulletAngle + (Math.PI / 2) * side) * urgency;
        moveY += Math.sin(bulletAngle + (Math.PI / 2) * side) * urgency;
        moveX += (dx / dist) * urgency * 0.4;
        moveY += (dy / dist) * urgency * 0.4;
      } else if (dist < 120 && world.multiplier < 4 && player.dashCooldown <= 0) {
        // Skim past rounds on purpose: grazes are combo fuel.
        const bulletAngle = Math.atan2(threat.vy, threat.vx);
        moveX += Math.cos(bulletAngle) * 0.22;
        moveY += Math.sin(bulletAngle) * 0.22;
      }
      continue;
    }
    const range = threat.kind === 'mine' ? 150 : threat.kind === 'boss' ? 230 : 185;
    if (dist < range) {
      const weight = threat.kind === 'mine' ? 2.6 : threat.kind === 'boss' ? 2.1 : 1.9;
      const push = ((range - dist) / range) * weight;
      moveX += (dx / dist) * push;
      moveY += (dy / dist) * push;
    }
  }

  const wallMargin = 105;
  if (player.x < ARENA.left + wallMargin) moveX += (ARENA.left + wallMargin - player.x) / 60;
  if (player.x > ARENA.right - wallMargin) moveX -= (player.x - (ARENA.right - wallMargin)) / 60;
  if (player.y < ARENA.top + wallMargin) moveY += (ARENA.top + wallMargin - player.y) / 60;
  if (player.y > ARENA.bottom - wallMargin) moveY -= (player.y - (ARENA.bottom - wallMargin)) / 60;

  const gem = nearestGem(world);
  if (gem && nearestDanger > 150) {
    const dx = gem.x - player.x;
    const dy = gem.y - player.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    if (dist > 26) {
      moveX += (dx / dist) * 0.55;
      moveY += (dy / dist) * 0.55;
    }
  }

  const length = Math.hypot(moveX, moveY);
  if (length > 1) {
    moveX /= length;
    moveY /= length;
  }
  return { moveX, moveY, nearestDanger };
}

function strongDashDecision(world, pilot) {
  const player = world.player;
  if (player.dashCooldown > 0 || player.dashTimer > 0) return false;
  for (const bullet of world.enemyBullets) {
    if (bullet.dead) continue;
    const forecast = bulletThreat(player, bullet);
    if (forecast.time < 0.22 && forecast.miss < 26) return true;
  }
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist < 64) return true;
    if (enemy.kind === 'rammer' && enemy.state === 'lunge' && dist < 150) return true;
  }
  if (world.boss && world.boss.chargeState === 'charging') {
    const dist = Math.hypot(world.boss.x - player.x, world.boss.y - player.y);
    if (dist < 190) return true;
  }
  void pilot;
  return false;
}

function strongBombDecision(world) {
  if (world.bombs <= 0) return false;
  const player = world.player;
  let crowded = 0;
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < 190) crowded += 1;
  }
  if (crowded >= 4) return true;
  let bulletsNear = 0;
  for (const bullet of world.enemyBullets) {
    if (bullet.dead) continue;
    if (Math.hypot(bullet.x - player.x, bullet.y - player.y) < 120) bulletsNear += 1;
  }
  if (world.lives <= 1 && bulletsNear >= 3) return true;
  if (world.boss && world.boss.phase === 2 && bulletsNear >= 5) return true;
  return false;
}

function aimAt(world, pilot, target) {
  const player = world.player;
  if (!target) {
    return { aimX: player.x + Math.cos(pilot.aimAngle) * 200, aimY: player.y + Math.sin(pilot.aimAngle) * 200 };
  }
  const dist = Math.hypot(target.x - player.x, target.y - player.y);
  const lead = (dist / PLAYER.bulletSpeed) * pilot.skill;
  const noise = (1 - pilot.skill) * 0.22 + 0.008;
  const angle = Math.atan2(
    target.y + (target.vy || 0) * lead - player.y,
    target.x + (target.vx || 0) * lead - player.x,
  ) + pilot.rng.range(-noise, noise);
  pilot.aimAngle = angle;
  return {
    aimX: player.x + Math.cos(angle) * 320,
    aimY: player.y + Math.sin(angle) * 320,
  };
}

function weakInput(world, pilot) {
  const player = world.player;
  pilot.thinkT -= STEP;
  pilot.panicT -= STEP;
  if (pilot.panicT <= -2.4) pilot.panicT = 0.6;

  if (pilot.thinkT <= 0) {
    pilot.thinkT = 0.5;
    const target = pickTarget(world);
    if (target) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const approach = pilot.panicT > 0 ? 1 : dist > 120 ? 0.7 : -0.2;
      pilot.moveX = clamp((dx / dist) * approach + pilot.rng.range(-0.5, 0.5), -1, 1) * 0.6;
      pilot.moveY = clamp((dy / dist) * approach + pilot.rng.range(-0.5, 0.5), -1, 1) * 0.6;
    } else {
      pilot.moveX = pilot.rng.range(-0.4, 0.4);
      pilot.moveY = pilot.rng.range(-0.4, 0.4);
    }
  }

  const target = pickTarget(world);
  const aim = aimAt(world, pilot, target);
  return {
    moveX: pilot.moveX,
    moveY: pilot.moveY,
    aimX: aim.aimX,
    aimY: aim.aimY,
    firing: true,
    dash: pilot.rng.chance(0.0015),
    bomb: false,
    start: false,
    restart: false,
    pause: false,
    choose: -1,
    clickX: 0,
    clickY: 0,
    clicked: false,
  };
}

export function autopilotInput(world, pilot) {
  const p = normalizePilot(pilot);
  if (world.phase !== 'playing') {
    return {
      moveX: 0, moveY: 0,
      aimX: world.player.x + 200, aimY: world.player.y,
      firing: false, dash: false, bomb: false,
      start: false, restart: false, pause: false,
      choose: -1, clickX: 0, clickY: 0, clicked: false,
    };
  }
  if (p.skill < 0.5) return weakInput(world, p);

  const movement = strongMovement(world, p);
  const target = pickTarget(world);
  const aim = aimAt(world, p, target);
  const targetDist = target
    ? Math.hypot(target.x - world.player.x, target.y - world.player.y)
    : Infinity;
  return {
    moveX: movement.moveX,
    moveY: movement.moveY,
    aimX: aim.aimX,
    aimY: aim.aimY,
    firing: targetDist < 600,
    dash: strongDashDecision(world, p),
    bomb: strongBombDecision(world),
    start: false,
    restart: false,
    pause: false,
    choose: -1,
    clickX: 0,
    clickY: 0,
    clicked: false,
  };
}

// Draft taste: raw damage first, survival when the hull is thin.
export function chooseUpgradeIndex(world) {
  const draft = Array.isArray(world.draft) ? world.draft : [];
  if (!draft.length) return 0;
  const owned = world.upgrades || {};
  let bestIndex = 0;
  let bestScore = -Infinity;
  draft.forEach((id, index) => {
    const stacks = Math.floor(Number(owned[id]) || 0);
    let score = 0;
    switch (id) {
      case 'multishot': score = 100 - stacks * 9; break;
      case 'damage': score = 92 - stacks * 7; break;
      case 'pierce': score = 80 - stacks * 8; break;
      case 'rapid': score = 76 - stacks * 6; break;
      case 'dashdrive': score = 58 - stacks * 5; break;
      case 'thrusters': score = 52 - stacks * 5; break;
      case 'comboengine': score = 46 - stacks * 5; break;
      case 'magnet': score = 34 - stacks * 5; break;
      case 'bombbay': score = world.bombs <= 0 ? 66 : 28; break;
      case 'plating': score = world.lives <= 2 ? 96 : world.lives < world.maxLives ? 62 : 30; break;
      default: score = 20; break;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
}

function baseInput() {
  return {
    moveX: 0, moveY: 0, aimX: 640, aimY: 300,
    firing: false, dash: false, bomb: false,
    start: false, restart: false, pause: false,
    choose: -1, clickX: 0, clickY: 0, clicked: false,
  };
}

function report(world, extra = {}) {
  return {
    phase: world.phase,
    wave: world.wave,
    score: world.score,
    lives: world.lives,
    bombs: world.bombs,
    multiplier: world.multiplier,
    combo: world.combo,
    enemies: world.enemies.filter((enemy) => !enemy.dead).length,
    threats: visibleThreats(world).length,
    kills: world.stats.kills,
    bossesKilled: world.stats.bossesKilled,
    boss: world.boss ? world.boss.name : null,
    draft: [...world.draft],
    ...extra,
  };
}

// Play the run headlessly for a span of simulated seconds.
export function soakAutopilot(world, seconds, skill) {
  const skillValue = typeof skill === 'object' && skill !== null
    ? (skill.skill ?? 0.85)
    : (skill ?? 0.85);
  const pilot = normalizePilot({ skill: skillValue });
  if (world.phase === 'title' || world.phase === 'over') startGame(world);

  const totalSteps = Math.max(0, Math.floor((Number(seconds) || 0) / STEP));
  let upgradeWait = 0;
  let stepsRun = 0;
  for (let i = 0; i < totalSteps; i += 1) {
    if (world.phase === 'over') break;
    stepsRun += 1;
    if (world.phase === 'upgrade') {
      upgradeWait += STEP;
      const input = baseInput();
      input.aimX = world.player.x + 200;
      input.aimY = world.player.y;
      if (upgradeWait >= 0.3) {
        input.choose = pilot.skill < 0.5
          ? world.rng.int(0, Math.max(0, world.draft.length - 1))
          : chooseUpgradeIndex(world);
        upgradeWait = 0;
      }
      stepWorld(world, STEP, input);
      continue;
    }
    stepWorld(world, STEP, autopilotInput(world, pilot));
  }
  return report(world, { secondsSimulated: stepsRun * STEP, skill: pilot.skill });
}

function playWithFx(world, fx, pilot, predicate, maxSeconds) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  let upgradeWait = 0;
  for (let i = 0; i < maxSteps; i += 1) {
    if (predicate(world)) return true;
    if (world.phase === 'over') return predicate(world);
    if (world.phase === 'upgrade') {
      upgradeWait += STEP;
      const input = baseInput();
      input.aimX = world.player.x + 200;
      input.aimY = world.player.y;
      if (upgradeWait >= 0.35) {
        input.choose = pilot.skill < 0.5
          ? world.rng.int(0, Math.max(0, world.draft.length - 1))
          : chooseUpgradeIndex(world);
        upgradeWait = 0;
      }
      stepWorld(world, STEP, input);
    } else {
      stepWorld(world, STEP, autopilotInput(world, pilot));
    }
    if (fx) {
      reactToEvents(fx, world.events);
      stepFx(fx, STEP);
    }
  }
  return predicate(world);
}

function settle(world, fx, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, baseInput());
    if (fx) {
      reactToEvents(fx, world.events);
      stepFx(fx, STEP);
    }
  }
}

// Stage a screenshot scene by genuinely playing to it.
export function stageShot(world, fx, scene) {
  startGame(world);
  const strong = normalizePilot({ skill: 0.92 });
  const weak = normalizePilot({ skill: 0.25 });
  let ok = false;

  if (scene === 'cover') {
    ok = playWithFx(world, fx, strong, (w) => (
      w.phase === 'playing'
      && isBossWave(w.wave)
      && w.boss && !w.boss.dead
      && visibleThreats(w).length >= 6
      && w.multiplier >= 3
    ), 300);
  } else if (scene === 'play') {
    ok = playWithFx(world, fx, strong, (w) => (
      w.phase === 'playing'
      && w.wave >= 4
      && !isBossWave(w.wave)
      && w.enemies.filter((enemy) => !enemy.dead).length >= 5
      && w.multiplier >= 3
    ), 240);
  } else if (scene === 'upgrade') {
    ok = playWithFx(world, fx, strong, (w) => (
      w.phase === 'upgrade' && w.wave >= 4
    ), 240);
    if (world.phase === 'upgrade') world.draftHover = 1;
  } else if (scene === 'over') {
    ok = playWithFx(world, fx, weak, (w) => w.phase === 'over', 240);
    settle(world, fx, 0.5);
  } else {
    ok = playWithFx(world, fx, strong, (w) => (
      w.phase === 'playing' && w.enemies.length >= 3
    ), 60);
  }

  return report(world, { scene: scene || 'play', ok });
}

void TAU;
