// NOVA DRIFT
// Canvas rendering: starfield arena, every entity, effects, and the HUD.
// The world decides what exists; this module decides how it glows.

import {
  ARENA, COLORS, COMBO, ENEMY_KINDS, MINE, PLAYER, VIEW,
} from './config.js';
import { createRandom } from './random.js';
import {
  drawBar, drawLabel, drawPanel, drawSmallText, padScore, polygonPath,
  roundRectPath,
} from './ui.js';
import {
  drawGameOverScreen, drawPausedOverlay, drawTitleScreen, drawUpgradeDraft,
  drawWaveBanner,
} from './screens.js';
import { fxShakeOffset } from './fx.js';
import { derivePlayerStats } from './world.js';

const TAU = Math.PI * 2;

// A fixed starfield, seeded once so the sky never reshuffles between frames.
const STARS = (() => {
  const rng = createRandom(20261201);
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({
      x: rng.range(0, VIEW.width),
      y: rng.range(0, VIEW.height),
      r: rng.range(0.6, 2.1),
      twinkle: rng.range(0, TAU),
      drift: rng.range(2, 9),
    });
  }
  return stars;
})();

function drawBackground(ctx, world) {
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (const star of STARS) {
    const y = (star.y + world.time * star.drift) % VIEW.height;
    const alpha = 0.35 + 0.3 * Math.sin(world.time * 1.7 + star.twinkle);
    ctx.globalAlpha = Math.max(0.08, alpha);
    ctx.fillStyle = '#cfe6ff';
    ctx.beginPath();
    ctx.arc(star.x, y, star.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  const cell = 56;
  ctx.beginPath();
  for (let x = ARENA.left; x <= ARENA.right; x += cell) {
    ctx.moveTo(x, ARENA.top);
    ctx.lineTo(x, ARENA.bottom);
  }
  for (let y = ARENA.top; y <= ARENA.bottom; y += cell) {
    ctx.moveTo(ARENA.left, y);
    ctx.lineTo(ARENA.right, y);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = COLORS.arenaEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(
    ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top,
  );
  ctx.strokeStyle = 'rgba(55,230,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    ARENA.left + 5, ARENA.top + 5,
    ARENA.right - ARENA.left - 10, ARENA.bottom - ARENA.top - 10,
  );
  ctx.restore();
}

function drawSpawnTelegraph(ctx, mark) {
  const progress = 1 - Math.max(0, mark.t) / mark.maxT;
  const pulse = 0.6 + 0.4 * Math.sin(progress * Math.PI * 6);
  ctx.save();
  ctx.globalAlpha = 0.35 + progress * 0.55;
  ctx.strokeStyle = COLORS.danger;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mark.x, mark.y, mark.radius * (1.7 - progress * 0.7), 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 0.25 + progress * 0.5;
  ctx.fillStyle = COLORS.telegraph;
  ctx.beginPath();
  ctx.arc(mark.x, mark.y, mark.radius * pulse, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = COLORS.danger;
  ctx.beginPath();
  ctx.moveTo(mark.x - 8, mark.y);
  ctx.lineTo(mark.x + 8, mark.y);
  ctx.moveTo(mark.x, mark.y - 8);
  ctx.lineTo(mark.x, mark.y + 8);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, gem) {
  const blink = gem.life < 2 ? (Math.sin(gem.t * 18) > 0 ? 1 : 0.25) : 1;
  const bob = Math.sin(gem.t * 5) * 1.6;
  ctx.save();
  ctx.globalAlpha = blink;
  ctx.translate(gem.x, gem.y + bob);
  ctx.rotate(Math.PI / 4 + Math.sin(gem.t * 3) * 0.15);
  ctx.shadowBlur = 12;
  ctx.shadowColor = COLORS.gem;
  ctx.fillStyle = COLORS.gem;
  const half = gem.radius * 0.95;
  ctx.fillRect(-half, -half, half * 2, half * 2);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-half * 0.4, -half * 0.4, half * 0.8, half * 0.8);
  ctx.restore();
}

function drawMine(ctx, mine) {
  const armed = mine.armT <= 0;
  const blinkRate = armed ? 9 : 3;
  const lit = Math.sin(mine.t * blinkRate) > 0;
  ctx.save();
  if (armed) {
    ctx.globalAlpha = 0.10 + 0.05 * Math.sin(mine.t * 4);
    ctx.fillStyle = COLORS.danger;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, MINE.blastRadius, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.translate(mine.x, mine.y);
  ctx.rotate(mine.t * 0.8);
  polygonPath(ctx, 0, 0, mine.radius, 6, 0);
  ctx.fillStyle = MINE.color;
  ctx.fill();
  ctx.strokeStyle = MINE.edge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.rotate(-mine.t * 0.8);
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, TAU);
  ctx.fillStyle = lit ? COLORS.danger : '#5a1408';
  ctx.fill();
  if (!armed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, mine.radius + 4, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - mine.armT / MINE.armTime));
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemyBullet(ctx, bullet) {
  ctx.save();
  ctx.shadowBlur = 10;
  ctx.shadowColor = COLORS.enemyBullet;
  ctx.fillStyle = COLORS.enemyBullet;
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe3e3';
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, bullet.radius * 0.42, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPlayerBullet(ctx, bullet) {
  const angle = Math.atan2(bullet.vy, bullet.vx);
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  ctx.rotate(angle);
  ctx.shadowBlur = 9;
  ctx.shadowColor = COLORS.bullet;
  ctx.fillStyle = COLORS.bullet;
  roundRectPath(ctx, -8, -2.4, 16, 4.8, 2.4);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, -4, -1.2, 8, 2.4, 1.2);
  ctx.fill();
  ctx.restore();
}

function drawHealthPips(ctx, enemy) {
  if (enemy.maxHp <= 3 || enemy.hp >= enemy.maxHp) return;
  const width = Math.max(22, enemy.radius * 1.7);
  const x = enemy.x - width / 2;
  const y = enemy.y - enemy.radius - 11;
  drawBar(ctx, x, y, width, 4, Math.max(0, enemy.hp / enemy.maxHp), enemy.color);
}

function drawRammerTelegraph(ctx, enemy) {
  if (enemy.state !== 'telegraph') return;
  const spec = ENEMY_KINDS.rammer;
  const length = spec.lungeSpeed * spec.lungeTime;
  const progress = 1 - Math.max(0, enemy.stateT) / spec.telegraphTime;
  ctx.save();
  ctx.globalAlpha = 0.16 + progress * 0.3;
  ctx.fillStyle = COLORS.telegraph;
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(enemy.lungeAngle);
  ctx.fillRect(0, -enemy.radius * 0.8, length, enemy.radius * 1.6);
  ctx.globalAlpha = 0.5 + progress * 0.5;
  ctx.strokeStyle = COLORS.danger;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBastionShield(ctx, enemy) {
  const spec = ENEMY_KINDS.bastion;
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.strokeStyle = 'rgba(200,220,255,0.9)';
  ctx.lineWidth = 5;
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#90a4c8';
  ctx.beginPath();
  ctx.arc(
    0, 0, enemy.radius + 7,
    enemy.shieldAngle - spec.shieldHalfArc,
    enemy.shieldAngle + spec.shieldHalfArc,
  );
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(
    0, 0, enemy.radius + 11,
    enemy.shieldAngle - spec.shieldHalfArc,
    enemy.shieldAngle + spec.shieldHalfArc,
  );
  ctx.stroke();
  ctx.restore();
}

function drawEnemy(ctx, enemy, world) {
  drawRammerTelegraph(ctx, enemy);
  ctx.save();
  if (enemy.graceFor > 0) ctx.globalAlpha = 0.55;
  ctx.translate(enemy.x, enemy.y);

  if (enemy.kind === 'hive') {
    const pulse = 1 + Math.sin(enemy.t * 3.2) * 0.06;
    ctx.scale(pulse, pulse);
  }

  ctx.shadowBlur = 10;
  ctx.shadowColor = enemy.color;
  if (enemy.sides === 0) {
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius, 0, TAU);
  } else {
    polygonPath(ctx, 0, 0, enemy.radius, enemy.sides, enemy.angle);
  }
  ctx.fillStyle = enemy.color;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = enemy.edge;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner core reads as the vulnerable heart of every hull.
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(3, enemy.radius * 0.34), 0, TAU);
  ctx.fillStyle = 'rgba(5,6,15,0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.6, enemy.radius * 0.16), 0, TAU);
  ctx.fillStyle = enemy.edge;
  ctx.fill();

  if (enemy.kind === 'lancer' || enemy.kind === 'orbiter') {
    const charge = enemy.chargeT > 0 ? enemy.chargeT / 0.35 : 0;
    if (charge > 0) {
      ctx.beginPath();
      ctx.arc(
        Math.cos(enemy.angle) * (enemy.radius + 6),
        Math.sin(enemy.angle) * (enemy.radius + 6),
        3 + charge * 4, 0, TAU,
      );
      ctx.fillStyle = COLORS.enemyBullet;
      ctx.fill();
    }
  }

  if (enemy.kind === 'hive') {
    for (let i = 0; i < 3; i += 1) {
      const a = enemy.t * 1.4 + (i / 3) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * enemy.radius * 0.62, Math.sin(a) * enemy.radius * 0.62, 3, 0, TAU);
      ctx.fillStyle = enemy.edge;
      ctx.fill();
    }
  }

  if (enemy.kind === 'rammer' && enemy.state === 'lunge') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(enemy.lungeAngle) * enemy.radius, -Math.sin(enemy.lungeAngle) * enemy.radius);
    ctx.lineTo(-Math.cos(enemy.lungeAngle) * enemy.radius * 2.4, -Math.sin(enemy.lungeAngle) * enemy.radius * 2.4);
    ctx.stroke();
  }

  ctx.restore();
  if (enemy.kind === 'bastion') drawBastionShield(ctx, enemy);
  drawHealthPips(ctx, enemy);
  void world;
}

function drawBossTelegraph(ctx, boss) {
  if (boss.specId !== 'maelstrom' || boss.chargeState !== 'telegraph') return;
  const spec = boss.spec;
  const length = spec.chargeSpeed * 0.72;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = COLORS.telegraph;
  ctx.translate(boss.x, boss.y);
  ctx.rotate(boss.chargeAngle);
  ctx.fillRect(0, -boss.radius * 0.85, length, boss.radius * 1.7);
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = COLORS.danger;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBoss(ctx, boss) {
  drawBossTelegraph(ctx, boss);
  ctx.save();
  ctx.translate(boss.x, boss.y);

  if (boss.shieldUp) {
    ctx.strokeStyle = 'rgba(150,255,210,0.85)';
    ctx.lineWidth = 4;
    ctx.shadowBlur = 14;
    ctx.shadowColor = boss.color;
    ctx.beginPath();
    ctx.arc(0, 0, boss.radius + 12 + Math.sin(boss.t * 6) * 2, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.shadowBlur = 18;
  ctx.shadowColor = boss.color;
  polygonPath(ctx, 0, 0, boss.radius, boss.sides, boss.angle);
  ctx.fillStyle = boss.color;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = boss.edge;
  ctx.lineWidth = 3;
  ctx.stroke();

  polygonPath(ctx, 0, 0, boss.radius * 0.66, boss.sides, -boss.angle * 0.7);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const corePulse = boss.phase === 2 ? 0.34 + Math.sin(boss.t * 7) * 0.05 : 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * corePulse, 0, TAU);
  ctx.fillStyle = boss.phase === 2 ? '#ffffff' : 'rgba(5,6,15,0.6)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, boss.radius * 0.14, 0, TAU);
  ctx.fillStyle = boss.phase === 2 ? boss.color : boss.edge;
  ctx.fill();

  for (let i = 0; i < boss.sides; i += 1) {
    const a = boss.angle + (i / boss.sides) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * boss.radius * 0.86, Math.sin(a) * boss.radius * 0.86, 3.2, 0, TAU);
    ctx.fillStyle = boss.edge;
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, world) {
  const player = world.player;
  const invulnerable = player.invulnFor > 0 && player.dashTimer <= 0;
  if (invulnerable && Math.sin(world.time * 26) > 0.35) return;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  if (player.dashTimer > 0) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 3;
    for (let i = 1; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-player.radius - i * 9, -5 + i);
      ctx.lineTo(-player.radius - i * 22, -2 + i);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-player.radius - i * 9, 5 - i);
      ctx.lineTo(-player.radius - i * 22, 2 - i);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const flame = 8 + player.thrust * 14 + Math.sin(world.time * 24) * 2.5;
  ctx.beginPath();
  ctx.moveTo(-player.radius + 2, -5);
  ctx.lineTo(-player.radius - flame, 0);
  ctx.lineTo(-player.radius + 2, 5);
  ctx.closePath();
  ctx.fillStyle = player.dashTimer > 0 ? COLORS.player : '#ffb74d';
  ctx.fill();

  ctx.shadowBlur = 14;
  ctx.shadowColor = COLORS.player;
  ctx.beginPath();
  ctx.moveTo(player.radius + 7, 0);
  ctx.lineTo(-player.radius + 2, -player.radius * 0.78);
  ctx.lineTo(-player.radius * 0.35, 0);
  ctx.lineTo(-player.radius + 2, player.radius * 0.78);
  ctx.closePath();
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLORS.playerEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(2, 0, 4.4, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  if (world.phase === 'playing') {
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = COLORS.player;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.grazeRadius, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFxLayer(ctx, fx) {
  if (!fx) return;
  for (const ring of fx.rings || []) {
    const frac = Math.max(0, ring.life / ring.maxLife);
    ctx.save();
    ctx.globalAlpha = frac * 0.85;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  for (const particle of fx.particles || []) {
    const frac = Math.max(0, particle.life / particle.maxLife);
    ctx.save();
    ctx.globalAlpha = frac;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * frac + 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  for (const floater of fx.floaters || []) {
    const frac = Math.max(0, floater.life / floater.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, frac * 1.6);
    ctx.font = `bold ${floater.size}px "Arial Black", Arial, sans-serif`;
    ctx.fillStyle = floater.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(floater.text, floater.x, floater.y);
    ctx.restore();
  }
}

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -2, -7, -10, 0, -4);
  ctx.bezierCurveTo(7, -10, 11, -2, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? COLORS.heart : 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#ffd6de' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawBombIcon(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 2, 8, 0, TAU);
  ctx.fillStyle = filled ? COLORS.bomb : 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#ffe3c2' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(3, -10);
  ctx.strokeStyle = filled ? COLORS.gold : 'rgba(255,255,255,0.25)';
  ctx.stroke();
  ctx.restore();
}

export function drawBossHealthBar(ctx, world) {
  const boss = world.boss;
  if (!boss || boss.dead) return;
  const width = 640;
  const x = (VIEW.width - width) / 2;
  const y = 66;
  drawLabel(ctx, boss.name, VIEW.width / 2, y - 14, 17, COLORS.danger, 'center');
  drawBar(ctx, x, y, width, 14, Math.max(0, boss.hp / boss.maxHp), COLORS.bossBar);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, x, y, width, 14, 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width / 2, y + 14);
  ctx.stroke();
  ctx.restore();
  if (boss.phase === 2) {
    drawSmallText(ctx, 'PHASE 2', x + width + 12, y + 7, 13, COLORS.danger, 'left');
  }
}

export function drawHud(ctx, world, fx) {
  void fx;
  drawPanel(ctx, 24, 14, VIEW.width - 48, 58, 12);

  drawSmallText(ctx, 'SCORE', 44, 30, 12, COLORS.dim, 'left');
  drawLabel(ctx, padScore(world.score), 44, 54, 27, COLORS.text, 'left');
  drawSmallText(ctx, `BEST ${padScore(world.best)}`, 196, 54, 14, COLORS.dim, 'left');

  drawLabel(ctx, `WAVE ${world.wave}`, VIEW.width / 2, 34, 22, COLORS.gold, 'center');
  const remaining = world.enemies.filter((enemy) => !enemy.dead).length
    + world.telegraphs.length
    + (world.budgetLeft > 0 ? 1 : 0);
  drawSmallText(
    ctx,
    world.boss && !world.boss.dead ? 'BOSS ENGAGED' : `HOSTILES ${remaining}`,
    VIEW.width / 2, 58, 13, COLORS.dim, 'center',
  );

  const stats = derivePlayerStats(world);
  const comboFrac = world.combo > 0
    ? Math.max(0, Math.min(1, world.comboTimer / stats.comboDecay))
    : 0;
  const comboColor = world.multiplier >= 5 ? COLORS.gold : COLORS.combo;
  drawLabel(ctx, `x${world.multiplier}`, 902, 38, 30, comboColor, 'center');
  drawSmallText(ctx, `COMBO ${world.combo}`, 902, 60, 12, COLORS.dim, 'center');
  drawBar(ctx, 852, 66, 100, 5, comboFrac, comboColor);
  if (world.multiplier >= COMBO.maxMultiplier) {
    drawSmallText(ctx, 'MAX', 962, 38, 12, COLORS.gold, 'left');
  }

  for (let i = 0; i < world.maxLives; i += 1) {
    drawHeart(ctx, 1006 + i * 26, 34, i < world.lives);
  }
  for (let i = 0; i < PLAYER.maxBombs; i += 1) {
    drawBombIcon(ctx, 1006 + i * 26, 60, i < world.bombs);
  }

  const dashReady = world.player.dashCooldown <= 0;
  const dashFrac = dashReady
    ? 1
    : 1 - Math.max(0, Math.min(1, world.player.dashCooldown / stats.dashCooldown));
  drawSmallText(ctx, 'DASH', 1168, 30, 11, COLORS.dim, 'center');
  drawBar(ctx, 1128, 42, 80, 7, dashFrac, dashReady ? COLORS.player : COLORS.dim);
  drawSmallText(ctx, dashReady ? 'READY' : 'CHARGING', 1168, 60, 10, dashReady ? COLORS.player : COLORS.dim, 'center');

  drawBossHealthBar(ctx, world);
}

export function drawWorld(ctx, world, fx, paused = false) {
  const offset = fx ? fxShakeOffset(fx) : { x: 0, y: 0 };
  ctx.save();
  ctx.translate(offset.x, offset.y);
  drawBackground(ctx, world);

  for (const mark of world.telegraphs) drawSpawnTelegraph(ctx, mark);
  for (const gem of world.gems) drawGem(ctx, gem);
  for (const mine of world.mines) drawMine(ctx, mine);
  for (const bullet of world.enemyBullets) drawEnemyBullet(ctx, bullet);
  for (const enemy of world.enemies) drawEnemy(ctx, enemy, world);
  if (world.boss) drawBoss(ctx, world.boss);
  if (world.phase !== 'over') drawPlayer(ctx, world);
  for (const bullet of world.bullets) drawPlayerBullet(ctx, bullet);
  drawFxLayer(ctx, fx);
  ctx.restore();

  if (fx && fx.flashRed > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.4, fx.flashRed * 0.55);
    ctx.fillStyle = COLORS.danger;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
  }

  if (world.phase !== 'title') drawHud(ctx, world, fx);
  drawWaveBanner(ctx, world);

  if (world.phase === 'title') drawTitleScreen(ctx, world);
  else if (world.phase === 'upgrade') drawUpgradeDraft(ctx, world);
  else if (world.phase === 'over') drawGameOverScreen(ctx, world);

  if (paused || world.phase === 'paused') drawPausedOverlay(ctx, world);
}
