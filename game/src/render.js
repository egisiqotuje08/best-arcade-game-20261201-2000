// AEGIS ORBIT — canvas drawing: arena, sprites, HUD and panels.
// One job: draw the world state so a screenshot reads as a complete
// arcade game at a glance — score at the top, core lives in a corner,
// wave number, pulse credits, and a game over with the final score.

import { ARENA, ASTEROID_KINDS, CENTER, COLORS, GATES, RULES, VIEW, waveQuota } from './config.js';
import { pulseRingRadius, shakeOffset } from './fx.js';

const STARS = [];
{
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 150; i++) {
    STARS.push({ x: rand() * VIEW.width, y: rand() * VIEW.height, r: 0.6 + rand() * 1.5, a: 0.25 + rand() * 0.6 });
  }
}

function padScore(score) {
  return String(Math.floor(score)).padStart(6, '0');
}

function drawBackground(ctx) {
  const gradient = ctx.createRadialGradient(CENTER.x, CENTER.y, 40, CENTER.x, CENTER.y, 620);
  gradient.addColorStop(0, '#0a1226');
  gradient.addColorStop(0.55, '#060a18');
  gradient.addColorStop(1, COLORS.background);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const star of STARS) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = '#cfe4ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawArenaRings(ctx) {
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120, 160, 230, 0.20)';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, ARENA.rimRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(55, 230, 255, 0.16)';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, ARENA.shieldRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 59, 87, 0.34)';
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, ARENA.dangerRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 120, 140, 0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DANGER RING — LATE SAVES PAY GRAZE', CENTER.x, CENTER.y + ARENA.dangerRadius + 20);
}

function drawCollectorGates(ctx) {
  for (const gate of GATES) {
    ctx.strokeStyle = COLORS.gate;
    ctx.lineWidth = 11;
    ctx.shadowColor = COLORS.gate;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(CENTER.x, CENTER.y, ARENA.rimRadius, gate.angle - gate.halfWidth, gate.angle + gate.halfWidth);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const labelX = CENTER.x + Math.cos(gate.angle) * (ARENA.rimRadius + 24);
    const labelY = CENTER.y + Math.sin(gate.angle) * (ARENA.rimRadius + 24);
    ctx.fillStyle = COLORS.gate;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLLECT', labelX, labelY + 5);
  }
}

function drawCore(ctx, world) {
  const pulse = 1 + Math.sin(world.time * 3) * 0.05;
  ctx.save();
  ctx.translate(CENTER.x, CENTER.y);
  ctx.rotate(world.time * 0.35);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = COLORS.core;
  ctx.strokeStyle = COLORS.coreEdge;
  ctx.lineWidth = 3;
  ctx.shadowColor = COLORS.core;
  ctx.shadowBlur = 22;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * ARENA.coreRadius;
    const y = Math.sin(a) * ARENA.coreRadius;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff8e2';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (world.invulnerableFor > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CENTER.x, CENTER.y, ARENA.coreRadius + 13, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawShieldArc(ctx, world) {
  const a0 = world.shieldAngle - ARENA.shieldArcHalf;
  const a1 = world.shieldAngle + ARENA.shieldArcHalf;
  ctx.strokeStyle = COLORS.shield;
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.shield;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, ARENA.shieldRadius, a0, a1);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, ARENA.shieldRadius, a0, a1);
  ctx.stroke();
  for (const end of [a0, a1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(CENTER.x + Math.cos(end) * ARENA.shieldRadius, CENTER.y + Math.sin(end) * ARENA.shieldRadius, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAsteroid(ctx, asteroid) {
  const spec = ASTEROID_KINDS[asteroid.kind];
  const speed = Math.sqrt(asteroid.vx * asteroid.vx + asteroid.vy * asteroid.vy);
  if (speed > 1) {
    ctx.strokeStyle = spec.color;
    ctx.globalAlpha = asteroid.kind === 'comet' ? 0.75 : 0.32;
    ctx.lineWidth = asteroid.kind === 'comet' ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(asteroid.x, asteroid.y);
    ctx.lineTo(asteroid.x - (asteroid.vx / speed) * asteroid.radius * 2.6, asteroid.y - (asteroid.vy / speed) * asteroid.radius * 2.6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(asteroid.x, asteroid.y);
  ctx.rotate(asteroid.rotation);
  ctx.fillStyle = spec.color;
  ctx.strokeStyle = spec.edge;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < spec.sides; i++) {
    const a = (i / spec.sides) * Math.PI * 2;
    const r = asteroid.radius * (i % 2 === 0 ? 1 : 0.78);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (asteroid.kind === 'splitter') {
    ctx.strokeStyle = 'rgba(60,20,0,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-asteroid.radius * 0.6, 0);
    ctx.lineTo(asteroid.radius * 0.6, 0);
    ctx.moveTo(0, -asteroid.radius * 0.6);
    ctx.lineTo(0, asteroid.radius * 0.6);
    ctx.stroke();
  }
  ctx.restore();
  if (asteroid.state === 'in' && asteroid.dangerTime > 0) {
    ctx.strokeStyle = 'rgba(255, 210, 61, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(asteroid.x, asteroid.y, asteroid.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFx(ctx, fx, showFloaters) {
  for (const particle of fx.particles) {
    ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const ring of fx.flashRings) {
    const t = ring.age / ring.life;
    ctx.globalAlpha = 0.85 * (1 - t);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 10 + t * 46, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const pulseRadius = pulseRingRadius(fx);
  if (pulseRadius > 0) {
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = COLORS.shield;
    ctx.lineWidth = 6;
    ctx.shadowColor = COLORS.shield;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(CENTER.x, CENTER.y, pulseRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  for (const floater of showFloaters ? fx.floaters : []) {
    ctx.globalAlpha = Math.max(0, 1 - floater.age / floater.life);
    ctx.fillStyle = floater.color;
    ctx.font = `bold ${floater.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
  if (fx.hitFlashFor > 0) {
    ctx.fillStyle = `rgba(255, 40, 70, ${(fx.hitFlashFor / 0.35) * 0.16})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawCoreLives(ctx, world) {
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('CORE', 26, 34);
  for (let i = 0; i < RULES.maxLives; i++) {
    const x = 34 + i * 30;
    const y = 56;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const px = Math.cos(a) * 11;
      const py = Math.sin(a) * 11;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (i < world.lives) {
      ctx.fillStyle = COLORS.core;
      ctx.fill();
      ctx.strokeStyle = COLORS.coreEdge;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(160,170,200,0.4)';
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawHud(ctx, world) {
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('S C O R E', CENTER.x, 30);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 42px ui-monospace, monospace';
  ctx.fillText(padScore(world.score), CENTER.x, 72);
  ctx.fillStyle = COLORS.combo;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`×${world.multiplier} COMBO`, CENTER.x, 100);

  drawCoreLives(ctx, world);

  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('WAVE', VIEW.width - 26, 34);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 38px ui-monospace, monospace';
  ctx.fillText(String(world.wave), VIEW.width - 26, 72);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`BEST ${padScore(Math.max(world.best, world.score))}`, VIEW.width - 26, 98);
  ctx.fillText(`NEXT WAVE ${world.waveResolved}/${waveQuota(world.wave)}`, VIEW.width - 26, 120);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('PULSE', 26, VIEW.height - 52);
  for (let i = 0; i < RULES.maxPulseCharges; i++) {
    const x = 34 + i * 26;
    const y = VIEW.height - 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    if (i < world.pulseCharges) {
      ctx.fillStyle = COLORS.shield;
      ctx.fillRect(-7, -7, 14, 14);
    } else {
      ctx.strokeStyle = 'rgba(160,170,200,0.4)';
      ctx.strokeRect(-7, -7, 14, 14);
    }
    ctx.restore();
  }
  ctx.fillStyle = COLORS.dim;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('SPACE / CLICK = PULSE', 26, VIEW.height - 8);

  ctx.textAlign = 'right';
  ctx.fillText('MOUSE = AIM SHIELD · P = PAUSE · R = RESTART', VIEW.width - 26, VIEW.height - 8);

  if (world.bannerFor > 0 && world.phase === 'playing') {
    ctx.globalAlpha = Math.min(1, world.bannerFor);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`WAVE ${world.wave}`, CENTER.x, 168);
    ctx.globalAlpha = 1;
  }
}

function drawPanel(ctx, width, height) {
  const x = CENTER.x - width / 2;
  const y = CENTER.y - height / 2;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 16);
  ctx.fill();
  ctx.stroke();
  return { x, y };
}

function drawTitlePanel(ctx, world) {
  drawPanel(ctx, 640, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.shield;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('AEGIS ORBIT', CENTER.x, CENTER.y - 92);
  ctx.fillStyle = COLORS.text;
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillText('Guard the amber core. Your shield arc orbits it and follows the mouse.', CENTER.x, CENTER.y - 44);
  ctx.fillText('Meet an asteroid with the shield to deflect it back out — where it lands', CENTER.x, CENTER.y - 16);
  ctx.fillText('on the arc decides where it flies. Send it through a green COLLECT gate', CENTER.x, CENTER.y + 12);
  ctx.fillText('for 10× your combo. Deflect late, inside the danger ring, for GRAZE 25×.', CENTER.x, CENTER.y + 40);
  ctx.fillStyle = COLORS.core;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO START', CENTER.x, CENTER.y + 96);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('SPACE / CLICK = PULSE · A/D = ROTATE · P = PAUSE · R = RESTART', CENTER.x, CENTER.y + 128);
  void world;
}

function drawGameOverPanel(ctx, world) {
  drawPanel(ctx, 560, 320);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.danger;
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('GAME OVER', CENTER.x, CENTER.y - 88);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', CENTER.x, CENTER.y - 44);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 52px ui-monospace, monospace';
  ctx.fillText(padScore(world.score), CENTER.x, CENTER.y + 6);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`WAVE REACHED ${world.wave}    BEST ${padScore(world.best)}`, CENTER.x, CENTER.y + 48);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`COLLECTED ${world.stats.collected} · GRAZED ${world.stats.grazed} · DEFLECTED ${world.stats.deflected}`, CENTER.x, CENTER.y + 80);
  ctx.fillStyle = COLORS.core;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('PRESS R OR CLICK TO RESTART', CENTER.x, CENTER.y + 122);
}

function drawPausePanel(ctx) {
  drawPanel(ctx, 360, 150);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', CENTER.x, CENTER.y - 8);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('PRESS P TO RESUME', CENTER.x, CENTER.y + 32);
}

export function drawWorld(ctx, world, fx, paused) {
  drawBackground(ctx);
  const shake = shakeOffset(fx);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawArenaRings(ctx);
  drawCollectorGates(ctx);
  for (const asteroid of world.asteroids) drawAsteroid(ctx, asteroid);
  drawCore(ctx, world);
  drawShieldArc(ctx, world);
  drawFx(ctx, fx, world.phase !== 'over');
  ctx.restore();
  drawHud(ctx, world);
  if (world.phase === 'title') drawTitlePanel(ctx, world);
  if (world.phase === 'over') drawGameOverPanel(ctx, world);
  if (paused && world.phase === 'playing') drawPausePanel(ctx);
}
