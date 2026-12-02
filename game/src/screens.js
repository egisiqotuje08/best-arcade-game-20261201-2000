// NOVA DRIFT
// Title, upgrade draft, game-over and banner screens.

import {
  VIEW, ARENA, COLORS, PLAYER, SCORE, COMBO, ENEMY_KINDS, UPGRADES,
  UPGRADE_CARDS, upgradeById
} from './config.js';
import {
  roundRectPath, drawPanel, drawLabel, drawSmallText, drawBar,
  polygonPath, padScore, clamp01
} from './ui.js';
import { derivePlayerStats, upgradeCardAt } from './world.js';

const TEXT_COLOR = COLORS.text || '#eef7ff';
const DIM_COLOR = COLORS.dim || 'rgba(220,235,255,0.65)';

function fillOverlay(ctx, color, top = 0) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(0, top, VIEW.width, VIEW.height - top);
  ctx.restore();
}

function enemyInfo(id) {
  if (Array.isArray(ENEMY_KINDS)) {
    return ENEMY_KINDS.find(kind =>
      kind && [kind.id, kind.key, kind.name].some(value => String(value).toLowerCase() === id)
    ) || {};
  }
  return ENEMY_KINDS?.[id] || ENEMY_KINDS?.[id.toUpperCase()] || {};
}

export function drawTitleScreen(ctx, world) {
  fillOverlay(ctx, 'rgba(3,5,14,0.72)');
  ctx.save();
  ctx.shadowBlur = 24;
  ctx.shadowColor = COLORS.player;
  drawLabel(ctx, 'NOVA DRIFT', VIEW.width / 2, 250, 92, COLORS.player, 'center');
  ctx.restore();

  drawLabel(ctx, 'DASH THROUGH DANGER · GRAZE · COMBO x8', VIEW.width / 2, 312, 22, COLORS.gold, 'center');
  drawSmallText(ctx, 'Move WASD · Aim mouse · Hold fire · Space dash · X bomb',
    VIEW.width / 2, 368, 19, TEXT_COLOR, 'center');

  const time = Number.isFinite(world.time) ? world.time : 0;
  ctx.save();
  ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 4);
  drawLabel(ctx, 'PRESS ENTER OR CLICK TO LAUNCH', VIEW.width / 2, 436, 24, COLORS.gold, 'center');
  ctx.restore();

  drawSmallText(ctx, `BEST ${padScore(world.best ?? 0)}`, VIEW.width / 2, 486, 17, DIM_COLOR, 'center');

  const names = ['stinger', 'weaver', 'lancer', 'rammer', 'bastion'];
  const fallbackSides = [3, 5, 3, 4, 6];
  const fallbackColors = [
    COLORS.danger || '#ff5c75', COLORS.gold || '#ffd166',
    COLORS.player || '#37e6ff', '#ff8c69', '#ae8bff'
  ];
  names.forEach((name, i) => {
    const kind = enemyInfo(name);
    const sides = Number.isFinite(Number(kind.sides)) && Number(kind.sides) >= 3
      ? Math.floor(Number(kind.sides))
      : fallbackSides[i];
    const color = kind.color || kind.tint || fallbackColors[i];
    const x = VIEW.width * (i + 1) / 6;
    polygonPath(ctx, x, 560, 18, sides, -Math.PI / 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawSmallText(ctx, name.toUpperCase(), x, 588, 12, DIM_COLOR, 'center');
  });

  drawSmallText(ctx, 'Boss every 5 waves · Draft an upgrade after every wave',
    VIEW.width / 2, 640, 15, DIM_COLOR, 'center');
}

function getUpgrade(id) {
  const found = upgradeById(id);
  if (found) return found;
  if (Array.isArray(UPGRADES)) return UPGRADES.find(item => item.id === id) || {};
  return UPGRADES?.[id] || {};
}

function textWidth(ctx, text) {
  return typeof ctx.measureText === 'function' ? ctx.measureText(text).width : text.length * 9;
}

function ellipsize(ctx, text, maxWidth) {
  let value = text;
  while (value.length && textWidth(ctx, `${value}…`) > maxWidth) value = value.slice(0, -1);
  return `${value}…`;
}

function wrapBlurb(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const previousFont = ctx.font;
  ctx.font = '17px Arial, sans-serif';
  const lines = [];
  let line = '';

  for (let i = 0; i < words.length; i++) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (!line || textWidth(ctx, candidate) <= maxWidth) {
      line = candidate;
    } else if (lines.length === 0) {
      lines.push(line);
      line = words[i];
    } else {
      lines.push(ellipsize(ctx, [line, ...words.slice(i)].join(' '), maxWidth));
      line = '';
      break;
    }
  }
  if (line && lines.length < 2) lines.push(line);
  ctx.font = previousFont;
  return lines;
}

function upgradeInitials(item, id) {
  const words = String(item.name || item.title || id).trim().split(/\s+/).filter(Boolean);
  return (words.length > 1
    ? words.slice(0, 2).map(word => word[0]).join('')
    : (words[0] || '?').slice(0, 2)).toUpperCase();
}

export function drawUpgradeDraft(ctx, world) {
  fillOverlay(ctx, 'rgba(3,5,14,0.62)', 84);
  drawLabel(ctx, `WAVE ${world.wave} CLEAR`, VIEW.width / 2, 150, 34, COLORS.gold, 'center');
  drawSmallText(ctx, 'CHOOSE AN UPGRADE — KEYS 1 · 2 · 3 OR CLICK',
    VIEW.width / 2, 192, 19, TEXT_COLOR, 'center');

  const cardW = UPGRADE_CARDS.w || 300;
  const cardH = UPGRADE_CARDS.h || 236;
  const gap = UPGRADE_CARDS.gap ?? 20;
  const cardTop = UPGRADE_CARDS.y ?? 245;
  const totalW = 3 * cardW + 2 * gap;
  const x0 = (VIEW.width - totalW) / 2;
  const draft = Array.isArray(world.draft) ? world.draft : [];
  const derivedStats = derivePlayerStats(world) || {};

  draft.forEach((id, i) => {
    let rect = null;
    try {
      rect = upgradeCardAt(i);
    } catch {
      rect = null;
    }
    const hover = i === world.draftHover;
    const x = Number.isFinite(rect?.x) ? rect.x : x0 + i * (cardW + gap);
    const y0 = Number.isFinite(rect?.y) ? rect.y : cardTop;
    const w = rect?.w ?? rect?.width ?? cardW;
    const h = rect?.h ?? rect?.height ?? cardH;
    const y = y0 - (hover ? 6 : 0);
    const upgrade = getUpgrade(id);
    const name = upgrade.name || upgrade.title || String(id).replace(/[-_]/g, ' ').toUpperCase();
    const blurb = upgrade.blurb || upgrade.description || upgrade.desc || upgrade.text || '';
    const maxStacks = Math.max(1, Math.floor(Number(upgrade.maxStacks ?? upgrade.max ?? 1) || 1));
    const count = Number(world.upgrades?.[id] ?? derivedStats.upgrades?.[id] ?? 0) || 0;

    roundRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = COLORS.card;
    ctx.fill();
    ctx.strokeStyle = hover ? COLORS.gold : COLORS.cardEdge;
    ctx.lineWidth = hover ? 4 : 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 24, y + 23, 13, 0, Math.PI * 2);
    ctx.fillStyle = hover ? COLORS.gold : COLORS.cardEdge;
    ctx.fill();
    drawLabel(ctx, String(i + 1), x + 24, y + 23, 14, hover ? '#07111a' : TEXT_COLOR, 'center');

    drawLabel(ctx, name, x + w / 2, y + 44, 24, hover ? COLORS.gold : TEXT_COLOR, 'center');
    wrapBlurb(ctx, blurb, w - 36).forEach((line, lineIndex) => {
      drawSmallText(ctx, line, x + 18, y + 84 + lineIndex * 20, 17, TEXT_COLOR, 'left');
    });
    drawSmallText(ctx, `STACK ${count} / ${maxStacks}`, x + 18, y + 128, 13, DIM_COLOR, 'left');

    const pipSize = 8;
    const pipGap = 4;
    const pipStart = x + w - 18 - (maxStacks * pipSize + (maxStacks - 1) * pipGap);
    for (let pip = 0; pip < maxStacks; pip++) {
      const px = pipStart + pip * (pipSize + pipGap);
      roundRectPath(ctx, px, y + 124, pipSize, pipSize, 2);
      ctx.fillStyle = pip < count ? COLORS.gold : 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = COLORS.cardEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });

  const buildY = cardTop + cardH + 46;
  drawSmallText(ctx, 'CURRENT BUILD', x0, buildY, 14, DIM_COLOR, 'left');
  const owned = Object.entries(world.upgrades || {}).filter(([, count]) => Number(count) > 0);
  if (!owned.length) {
    drawSmallText(ctx, '—', x0 + 150, buildY, 14, DIM_COLOR, 'left');
  }
  owned.forEach(([id, amount], i) => {
    const item = getUpgrade(id);
    const count = Math.floor(Number(amount) || 0);
    const x = x0 + 150 + i * 44;
    roundRectPath(ctx, x, buildY - 17, 34, 34, 7);
    ctx.fillStyle = COLORS.card;
    ctx.fill();
    ctx.strokeStyle = COLORS.cardEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawLabel(ctx, upgradeInitials(item, id), x + 17, buildY, 12, TEXT_COLOR, 'center');
    ctx.beginPath();
    ctx.arc(x + 34, buildY + 17, 9, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.gold;
    ctx.fill();
    drawLabel(ctx, String(Math.min(count, 99)), x + 34, buildY + 17, 10, '#07111a', 'center');
  });
}

function drawBestLine(ctx, best, isNewBest) {
  const base = `BEST ${padScore(best)}`;
  if (!isNewBest) {
    drawLabel(ctx, base, VIEW.width / 2, 410, 20, DIM_COLOR, 'center');
    return;
  }
  const suffix = ' — NEW BEST!';
  const previousFont = ctx.font;
  ctx.font = 'bold 20px "Arial Black", Arial, sans-serif';
  const baseW = textWidth(ctx, base);
  const suffixW = textWidth(ctx, suffix);
  ctx.font = previousFont;
  const x = (VIEW.width - baseW - suffixW) / 2;
  drawLabel(ctx, base, x, 410, 20, DIM_COLOR, 'left');
  drawLabel(ctx, suffix, x + baseW, 410, 20, COLORS.gold, 'left');
}

export function drawGameOverScreen(ctx, world) {
  fillOverlay(ctx, 'rgba(10,3,8,0.78)', 84);
  ctx.save();
  ctx.shadowBlur = 22;
  ctx.shadowColor = COLORS.danger;
  drawLabel(ctx, 'GAME OVER', VIEW.width / 2, 240, 84, COLORS.danger, 'center');
  ctx.restore();

  drawSmallText(ctx, 'FINAL SCORE', VIEW.width / 2, 316, 20, DIM_COLOR, 'center');
  drawLabel(ctx, padScore(world.score ?? 0), VIEW.width / 2, 362, 64, COLORS.gold, 'center');
  const score = Number(world.score) || 0;
  const best = Number(world.best) || 0;
  drawBestLine(ctx, best, score >= best && score > 0);

  const panelW = 620;
  const panelH = 92;
  drawPanel(ctx, (VIEW.width - panelW) / 2, 440, panelW, panelH, 14);
  const death = world.deathReason || {};
  drawLabel(ctx, `DESTROYED BY ${death.by || 'UNKNOWN'}`,
    VIEW.width / 2, 466, 24, COLORS.danger, 'center');
  drawSmallText(ctx, death.reason || '', VIEW.width / 2, 502, 17, DIM_COLOR, 'center');

  const stats = world.stats || {};
  drawSmallText(ctx,
    `WAVE ${world.wave} · KILLS ${stats.kills || 0} · GRAZES ${stats.grazes || 0} · DASH-THROUGHS ${stats.dashThroughs || 0}`,
    VIEW.width / 2, 580, 18, TEXT_COLOR, 'center');
  const shotsFired = Number(stats.shotsFired) || 0;
  const accuracy = shotsFired > 0
    ? Math.round(100 * (Number(stats.shotsHit) || 0) / shotsFired)
    : 0;
  drawSmallText(ctx, `ACCURACY ${accuracy}% · BOSSES DOWN ${stats.bossesKilled || 0}`,
    VIEW.width / 2, 612, 16, DIM_COLOR, 'center');

  const time = Number.isFinite(world.time) ? world.time : 0;
  ctx.save();
  ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 4);
  drawLabel(ctx, 'PRESS R OR ENTER TO RETRY', VIEW.width / 2, 668, 22, COLORS.gold, 'center');
  ctx.restore();
}

export function drawWaveBanner(ctx, world) {
  if (!world.banner) return;
  const banner = world.banner;
  const t = Number(banner.t);
  const alpha = clamp01(Number.isFinite(t) ? t / 0.35 : 1);
  const sub = String(banner.sub || '');
  const color = sub.toUpperCase().startsWith('BOSS') ? COLORS.danger : TEXT_COLOR;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowBlur = 16;
  ctx.shadowColor = color;
  drawLabel(ctx, String(banner.text || ''), VIEW.width / 2, 300, 54, color, 'center');
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  drawLabel(ctx, sub, VIEW.width / 2, 344, 22, COLORS.gold, 'center');
  ctx.restore();
}

export function drawPausedOverlay(ctx, world) {
  fillOverlay(ctx, 'rgba(3,5,14,0.6)', 84);
  drawLabel(ctx, 'PAUSED', VIEW.width / 2, 380, 54, TEXT_COLOR, 'center');
  drawSmallText(ctx, 'P TO RESUME · R TO RESTART', VIEW.width / 2, 430, 18, DIM_COLOR, 'center');
}
