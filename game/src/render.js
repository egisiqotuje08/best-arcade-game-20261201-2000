// NOVA DRIFT renderer: bold arena shapes, bright effects, and readable combat HUD.
// All animation is deterministic and driven by the simulation clock.
// Submit ke-3 authorship repair: file composed in-session (content unchanged).
import {
  VIEW, ARENA, COLORS, PLAYER, COMBO, ENEMY_KINDS, MINE, GEM, UPGRADES, isBossWave,
} from './config.js';
import {
  roundRectPath, drawPanel, drawLabel, drawSmallText, drawBar, polygonPath, padScore, clamp01,
} from './ui.js';
import {
  drawTitleScreen, drawUpgradeDraft, drawGameOverScreen, drawWaveBanner, drawPausedOverlay,
} from './screens.js';
import { derivePlayerStats, visibleThreats } from './world.js';
import { fxShakeOffset } from './fx.js';
import { angleDifference } from './enemies.js';

const DIM = COLORS.dim || COLORS.textDim || '#9aabc2';
const LIGHT = COLORS.text || COLORS.light || '#f1f5ff';
const DANGER = COLORS.danger || '#ff3b57';
const GOLD = COLORS.gold || '#ffca64';

export function drawWorld(ctx, world, fx, paused = false) {
  const phase = world.phase || 'playing';
  const effects = fx || {};
  ctx.save();
  ctx.fillStyle = COLORS.background || '#080d1a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBackgroundGrid(ctx, world);
  drawArenaFrame(ctx);
  ctx.restore();

  if (phase !== 'title') {
    const off = fxShakeOffset(effects) || { x: 0, y: 0 };
    ctx.save();
    ctx.translate(off.x || 0, off.y || 0);
    drawTelegraphs(ctx, world);
    drawGems(ctx, world);
    drawMines(ctx, world);
    drawEnemies(ctx, world);
    drawBoss(ctx, world);
    drawBullets(ctx, world);
    drawPlayer(ctx, world);
    drawFx(ctx, effects);
    ctx.restore();
    drawDamageOverlays(ctx, world, effects);
  }

  if (phase === 'title') {
    drawTitleScreen(ctx, world);
    return;
  }
  drawHud(ctx, world, effects);
  if (phase === 'upgrade') drawUpgradeDraft(ctx, world);
  else if (phase === 'over') drawGameOverScreen(ctx, world);
  else if (phase === 'playing' && !paused) drawWaveBanner(ctx, world);
  if (phase === 'paused' || paused) drawPausedOverlay(ctx, world);
}

function arenaBounds() {
  return {
    x: ARENA.left,
    y: ARENA.top,
    w: ARENA.right - ARENA.left,
    h: ARENA.bottom - ARENA.top,
  };
}

function drawBackgroundGrid(ctx, world) {
  const { x, y, w, h } = arenaBounds();
  ctx.save();
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let gx = x; gx <= x + w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y; gy <= y + h; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArenaFrame(ctx) {
  const { x, y, w, h } = arenaBounds();
  ctx.save();
  ctx.strokeStyle = COLORS.arenaEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = COLORS.player;
  ctx.lineWidth = 4;
  const s = 18;
  ctx.beginPath();
  ctx.moveTo(x, y + s); ctx.lineTo(x, y); ctx.lineTo(x + s, y);
  ctx.moveTo(x + w - s, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + s);
  ctx.moveTo(x, y + h - s); ctx.lineTo(x, y + h); ctx.lineTo(x + s, y + h);
  ctx.moveTo(x + w - s, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - s);
  ctx.stroke();
  ctx.restore();
}

function drawTelegraphs(ctx, world) {
  const time = world.time || 0;
  for (const mark of world.telegraphs || []) {
    const spec = ENEMY_KINDS[mark.kind] || {};
    const t = Number.isFinite(mark.t) ? mark.t : 0;
    const progress = clamp01((0.55 - t) / 0.55);
    const radius = 10 + progress * ((spec.radius || 24) + 6);
    const alpha = 0.6 + 0.4 * Math.sin(time * 18);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = COLORS.telegraph;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(mark.x, mark.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = COLORS.telegraph;
    ctx.beginPath(); ctx.arc(mark.x, mark.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(mark.x, mark.y - 11);
    ctx.lineTo(mark.x + 9, mark.y + 7);
    ctx.lineTo(mark.x - 9, mark.y + 7);
    ctx.closePath();
    ctx.strokeStyle = DANGER;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawLabel(ctx, '!', mark.x, mark.y, 16, DANGER, 'center');
    ctx.restore();
  }
}

function drawGems(ctx, world) {
  for (const gem of world.gems || []) {
    const blink = gem.life < 2 ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((world.time || 0) * 16)) : 1;
    ctx.save();
    ctx.globalAlpha *= blink;
    polygonPath(ctx, gem.x, gem.y, gem.radius + 2, 4, Math.PI / 4);
    ctx.fillStyle = GEM.color || COLORS.gem;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gem.x, gem.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawMines(ctx, world) {
  const time = world.time || 0;
  for (const mine of world.mines || []) {
    const armed = (mine.armTimer ?? 0) <= 0;
    ctx.save();
    if (armed) {
      ctx.strokeStyle = 'rgba(255,59,87,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, mine.blastRadius || MINE.blastRadius || mine.radius * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = armed ? (MINE.color || DANGER) : '#75839b';
    ctx.strokeStyle = MINE.edge || '#e8eefc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mine.x, mine.y, mine.radius, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    if (armed) {
      ctx.globalAlpha *= 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 18));
      ctx.fillStyle = DANGER;
      ctx.beginPath(); ctx.arc(mine.x, mine.y, Math.max(2, mine.radius * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawEnemies(ctx, world) {
  const time = world.time || 0;
  for (const enemy of world.enemies || []) {
    const spec = ENEMY_KINDS[enemy.kind];
    if (!spec) continue;
    const sides = spec.sides || 6;
    let rotation = enemy.rotation || 0;
    if (enemy.kind === 'stinger' || enemy.kind === 'shard') {
      const vx = enemy.vx || 0, vy = enemy.vy || 0;
      if (vx || vy) rotation = Math.atan2(vy, vx);
    }
    if (enemy.kind === 'rammer' && enemy.state === 'telegraph') {
      const dx = enemy.aimDx ?? Math.cos(rotation), dy = enemy.aimDy ?? Math.sin(rotation);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,59,87,0.7)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(enemy.x + dx * 340, enemy.y + dy * 340);
      ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    if (enemy.kind === 'sower') {
      const sx = enemy.x - Math.cos(rotation) * (enemy.radius + 6);
      const sy = enemy.y - Math.sin(rotation) * (enemy.radius + 6);
      ctx.fillStyle = MINE.color || DANGER;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    }

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    polygonPath(ctx, enemy.x, enemy.y, enemy.radius, sides, rotation);
    ctx.fillStyle = spec.color;
    ctx.fill();
    if (enemy.flash > 0) {
      ctx.save();
      ctx.globalAlpha *= clamp01(enemy.flash / 0.08) * 0.8;
      polygonPath(ctx, enemy.x, enemy.y, enemy.radius, sides, rotation);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    }
    polygonPath(ctx, enemy.x, enemy.y, enemy.radius, sides, rotation);
    ctx.strokeStyle = spec.edge || '#e8eefc';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (enemy.kind === 'rammer' && enemy.state === 'telegraph' && Math.sin(time * 30) > 0) {
      polygonPath(ctx, enemy.x, enemy.y, enemy.radius + 3, sides, rotation);
      ctx.strokeStyle = DANGER; ctx.lineWidth = 5; ctx.stroke();
    }
    if (enemy.kind === 'lancer' || enemy.kind === 'orbiter') {
      ctx.fillStyle = spec.edge || LIGHT;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius * 0.4, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.kind === 'hive') {
      ctx.fillStyle = spec.edge || LIGHT;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 8);
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (enemy.kind === 'bastion') {
      const half = spec.shieldHalfArc ?? Math.PI * 0.55;
      ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 9, (enemy.shieldAngle || 0) - half,
        (enemy.shieldAngle || 0) + half);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    if (enemy.maxHp >= 4) {
      drawBar(ctx, enemy.x - 20, enemy.y - enemy.radius - 14, 40, 5,
        clamp01(enemy.hp / enemy.maxHp), '#69f0ae');
    }
    drawSmallText(ctx, spec.name || enemy.kind, enemy.x, enemy.y + enemy.radius + 12, 11, DIM, 'center');
  }
}

function drawBoss(ctx, world) {
  const boss = world.boss;
  if (!boss) return;
  const spec = boss.spec || {};
  const sides = spec.sides || 8;
  const rotation = boss.rotation ?? (boss.age || 0) * 0.3;
  const time = world.time || 0;
  if (boss.state === 'telegraph') {
    const dx = boss.chargeDx ?? Math.cos(rotation), dy = boss.chargeDy ?? Math.sin(rotation);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,59,87,0.78)';
    ctx.lineWidth = 6; ctx.setLineDash([14, 9]);
    ctx.beginPath(); ctx.moveTo(boss.x, boss.y);
    ctx.lineTo(boss.x + dx * 520, boss.y + dy * 520);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha *= 0.15;
  ctx.fillStyle = spec.color || DANGER;
  ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.radius + 16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  polygonPath(ctx, boss.x, boss.y, boss.radius, sides, rotation);
  ctx.fillStyle = spec.color || DANGER; ctx.fill();
  if (boss.flash > 0) {
    ctx.save();
    ctx.globalAlpha *= clamp01(boss.flash / 0.08) * 0.8;
    polygonPath(ctx, boss.x, boss.y, boss.radius, sides, rotation);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
  }
  polygonPath(ctx, boss.x, boss.y, boss.radius, sides, rotation);
  ctx.strokeStyle = spec.edge || '#ffffff'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = spec.edge || LIGHT;
  ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.radius * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#101827';
  ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.radius * 0.16, 0, Math.PI * 2); ctx.fill();

  if (boss.shieldUp) {
    ctx.save();
    ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 6;
    ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 18;
    ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.radius + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  }
}

function drawBullets(ctx, world) {
  for (const bullet of world.bullets || []) {
    ctx.save();
    ctx.strokeStyle = COLORS.bullet; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bullet.x - (bullet.vx || 0) * 0.014, bullet.y - (bullet.vy || 0) * 0.014);
    ctx.lineTo(bullet.x, bullet.y); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(bullet.x, bullet.y, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const bullet of world.enemyBullets || []) {
    const r = bullet.radius + (bullet.fromBoss ? 2 : 1);
    ctx.save();
    ctx.fillStyle = COLORS.enemyBullet;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bullet.x, bullet.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (bullet.fromBoss) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bullet.x, bullet.y, r + 3, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, world) {
  const player = world.player;
  if (!player || world.phase === 'over') return;
  const stats = derivePlayerStats(world) || {};
  const time = world.time || 0;
  const vx = player.vx || 0, vy = player.vy || 0;
  const speed = Math.hypot(vx, vy);
  const angle = player.angle || 0;
  if (player.dashTimer > 0) {
    for (let k = 3; k >= 1; k--) {
      ctx.save();
      ctx.globalAlpha *= 0.25;
      ctx.translate(player.x - vx * k * 0.02, player.y - vy * k * 0.02);
      ctx.rotate(angle);
      drawShip(ctx, false, time);
      ctx.restore();
    }
  }
  let alpha = 1;
  if (player.invulnFor > 0 && player.dashTimer <= 0 && Math.floor(time * 14) % 2 === 0) alpha = 0.35;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(player.x, player.y);
  ctx.rotate(angle);
  drawShip(ctx, speed > 10, time);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha *= 0.5;
  ctx.strokeStyle = COLORS.player; ctx.lineWidth = 2;
  const rx = player.x + Math.cos(angle) * 46, ry = player.y + Math.sin(angle) * 46;
  ctx.beginPath(); ctx.arc(rx, ry, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = COLORS.player;
  ctx.beginPath(); ctx.arc(rx, ry, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (stats.magnetRadius > 0) {
    ctx.save(); ctx.strokeStyle = 'rgba(105,240,174,0.07)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(player.x, player.y, stats.magnetRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (PLAYER.grazeRadius > 0) {
    ctx.save(); ctx.strokeStyle = 'rgba(55,230,255,0.10)'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.arc(player.x, player.y, PLAYER.grazeRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  }
}

function drawShip(ctx, moving, time) {
  if (moving) {
    const flame = 10 + 6 * Math.sin(time * 30);
    ctx.save(); ctx.globalAlpha *= 0.85; ctx.fillStyle = '#ffb74d';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-12 - flame, -4);
    ctx.lineTo(-12 - flame, 4); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-12, 10); ctx.lineTo(-7, 0); ctx.lineTo(-12, -10);
  ctx.closePath();
  ctx.fillStyle = COLORS.player; ctx.fill();
  ctx.strokeStyle = COLORS.playerEdge; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(4, 0, 2.5, 0, Math.PI * 2); ctx.fill();
}

function drawFx(ctx, fx) {
  for (const ring of fx.rings || []) {
    const life = clamp01(ring.life / Math.max(0.001, ring.maxLife));
    ctx.save(); ctx.globalAlpha *= life;
    ctx.strokeStyle = ring.color; ctx.lineWidth = ring.width;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const particle of fx.particles || []) {
    const life = clamp01(particle.life / Math.max(0.001, particle.maxLife));
    ctx.save(); ctx.globalAlpha *= life; ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2,
      particle.size, particle.size);
    ctx.restore();
  }
  for (const floater of fx.floaters || []) {
    const alpha = Math.min(1, floater.life / 0.25);
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.font = `900 ${floater.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color; ctx.fillText(floater.text, floater.x, floater.y);
    ctx.restore();
  }
}

function drawDamageOverlays(ctx, world, fx) {
  if (world.lives === 1 && world.phase === 'playing') {
    const alpha = 0.18 + 0.1 * Math.sin((world.time || 0) * 5);
    const radius = Math.max(VIEW.width, VIEW.height) * 0.72;
    const gradient = ctx.createRadialGradient(
      VIEW.width / 2, VIEW.height / 2, radius * 0.25,
      VIEW.width / 2, VIEW.height / 2, radius,
    );
    gradient.addColorStop(0, 'rgba(255,59,87,0)');
    gradient.addColorStop(1, `rgba(255,59,87,${alpha})`);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  const flash = clamp01(fx.flashRed || 0);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,59,87,${flash * 0.35})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

export function drawHud(ctx, world, fx) {
  const width = VIEW.width, height = VIEW.height, center = width / 2;
  const stats = derivePlayerStats(world) || {};
  ctx.save();
  ctx.fillStyle = COLORS.panel; ctx.fillRect(0, 0, width, 84);
  ctx.strokeStyle = COLORS.arenaEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 83); ctx.lineTo(width, 83); ctx.stroke();

  drawLabel(ctx, 'HULL', 24, 18, 13, DIM, 'left');
  const maxLives = world.maxLives ?? 3;
  for (let i = 0; i < maxLives; i++) {
    drawHeart(ctx, 34 + i * 30, 46, 10,
      i < world.lives ? COLORS.heart : 'rgba(255,255,255,0.14)');
  }
  drawSmallText(ctx, 'BOMB', 24, 66, 11, DIM, 'left');
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(70 + i * 18, 66, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < world.bombs ? COLORS.bomb : 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.strokeStyle = i < world.bombs ? COLORS.bomb : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5; ctx.stroke();
  }

  drawLabel(ctx, 'SCORE', center, 16, 14, DIM, 'center');
  drawLabel(ctx, padScore(world.score || 0), center, 44, 40, LIGHT, 'center');
  drawSmallText(ctx, `BEST ${padScore(world.best || 0)}`, center - 190, 44, 13, DIM, 'left');
  drawLabel(ctx, `x${world.multiplier || 1}`, center + 150, 44, 26, COLORS.combo, 'left');
  const comboDecay = Math.max(0.001, stats.comboDecay ?? COMBO?.decay ?? 1);
  drawBar(ctx, center - 110, 66, 220, 8,
    clamp01((world.comboTimer || 0) / comboDecay), COLORS.combo);
  drawSmallText(ctx, `COMBO ${world.combo || 0}`, center, 78, 10, DIM, 'center');

  drawLabel(ctx, 'WAVE', width - 24, 16, 14, DIM, 'right');
  drawLabel(ctx, String(world.wave || 1), width - 24, 44, 40, LIGHT, 'right');
  const threats = visibleThreats(world);
  const threatLabel = isBossWave(world.wave) ? `BOSS WAVE · ${threats} THREATS` : `${threats} THREATS`;
  drawSmallText(ctx, threatLabel, width - 24, 68, 12, isBossWave(world.wave) ? GOLD : DIM, 'right');

  drawBossHealthBar(ctx, world);
  drawBuildHud(ctx, world, height);
  drawDashHud(ctx, world, stats, height);
  if (world.phase === 'playing') {
    ctx.save(); ctx.globalAlpha *= 0.7;
    drawSmallText(ctx, 'WASD MOVE · MOUSE AIM · HOLD FIRE · SPACE DASH · X BOMB · P PAUSE',
      center, height - 14, 11, DIM, 'center');
    ctx.restore();
  }
  ctx.restore();
}

export function drawBossHealthBar(ctx, world) {
  const boss = world.boss;
  if (!boss) return;
  const center = VIEW.width / 2;
  drawLabel(ctx, `${boss.name} · TIER ${boss.tier}`, center, 99, 18, COLORS.bossBar, 'center');
  drawBar(ctx, center - 260, 112, 520, 14,
    clamp01(boss.hp / Math.max(1, boss.maxHp)), COLORS.bossBar);
  ctx.save();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(center, 111); ctx.lineTo(center, 127); ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, x, y, size, color) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.55);
  ctx.lineTo(x - size * 0.58, y - size * 0.05);
  ctx.arc(x - size * 0.29, y - size * 0.05, size * 0.29, Math.PI, Math.PI * 2);
  ctx.arc(x + size * 0.29, y - size * 0.05, size * 0.29, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = COLORS.heartEdge || '#ff8b9c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

function drawBuildHud(ctx, world, height) {
  const upgrades = Object.entries(world.upgrades || {}).filter(([, count]) => count > 0);
  const y = height - 30;
  drawSmallText(ctx, 'BUILD', 24, y - 24, 10, DIM, 'left');
  upgrades.forEach(([id, count], index) => {
    const x = 24 + index * 36;
    const name = upgradeName(id);
    const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
      .map(word => word[0]).join('').toUpperCase() || String(id).slice(0, 2).toUpperCase();
    ctx.save();
    roundRectPath(ctx, x, y, 30, 30, 6);
    ctx.fillStyle = COLORS.panel; ctx.fill();
    ctx.strokeStyle = COLORS.cardEdge; ctx.lineWidth = 2; ctx.stroke();
    drawSmallText(ctx, initials, x + 15, y + 14, 11, LIGHT, 'center');
    drawSmallText(ctx, `x${count}`, x + 27, y + 27, 10, GOLD, 'right');
    ctx.restore();
  });
}

function drawDashHud(ctx, world, stats, height) {
  const player = world.player || {};
  const cooldown = player.dashCooldown || 0;
  const maxCooldown = Math.max(0.001, stats.dashCooldown || PLAYER.dashCooldown || 1);
  const ready = cooldown <= 0;
  drawSmallText(ctx, 'DASH', VIEW.width - 24, height - 44, 11, DIM, 'right');
  drawBar(ctx, VIEW.width - 144, height - 30, 120, 8,
    ready ? 1 : clamp01(1 - cooldown / maxCooldown), COLORS.player);
  drawSmallText(ctx, ready ? 'READY' : '...', VIEW.width - 24, height - 14, 11,
    ready ? COLORS.player : DIM, 'right');
}

function upgradeName(id) {
  const entry = Array.isArray(UPGRADES)
    ? UPGRADES.find(item => item.id === id)
    : UPGRADES[id];
  return typeof entry === 'string' ? entry : (entry?.name || String(id));
}
