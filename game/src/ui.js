// NOVA DRIFT
// Shared canvas text, panel and shape helpers for HUD and screens.

import { VIEW, COLORS } from './config.js';

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arc(x + w - radius, y + radius, radius, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arc(x + w - radius, y + h - radius, radius, 0, Math.PI / 2);
  ctx.lineTo(x + radius, y + h);
  ctx.arc(x + radius, y + h - radius, radius, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + radius);
  ctx.arc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, r = 14) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = 'rgba(55,230,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawLabel(ctx, text, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawSmallText(ctx, text, x, y, size, color, align = 'left') {
  ctx.font = `${size}px Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawBar(ctx, x, y, w, h, frac, color, backColor = 'rgba(255,255,255,0.12)') {
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = backColor;
  ctx.fill();
  roundRectPath(ctx, x, y, w * clamp01(frac), h, h / 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function polygonPath(ctx, x, y, radius, sides, rotation) {
  ctx.beginPath();
  if (sides === 0) {
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    return;
  }
  if (sides < 3) return;
  for (let i = 0; i < sides; i++) {
    const angle = rotation + (Math.PI * 2 * i) / sides;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function padScore(n) {
  return String(Math.floor(n)).padStart(6, '0');
}

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
