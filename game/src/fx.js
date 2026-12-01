// Effects: particle bursts, impact flash rings, floating score text,
// the pulse shockwave and screen shake. Pure decoration over world events.

import { FIELD, PALETTE } from './config.js';

const FLASH_POOL = 10;

export function createFx() {
  const fx = {
    particles: [],
    texts: [],
    flashes: [],
    pulseWave: -1, // 0..1 while a pulse shockwave expands
    shake: 0,
    stepsSinceEvent: 999,
  };

  function burst(x, y, count, speed, color, size) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.75);
      fx.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        size: size * (0.6 + Math.random() * 0.8),
        color,
      });
    }
  }

  function flash(x, y, color) {
    if (fx.flashes.length >= FLASH_POOL) fx.flashes.shift();
    fx.flashes.push({ x, y, age: 0, life: 0.38, color });
  }

  function floatText(x, y, text, color, size) {
    fx.texts.push({ x, y, text, color, size: size || 22, age: 0, life: 0.95 });
  }

  fx.onEvent = function onEvent(event) {
    fx.stepsSinceEvent = 0;
    switch (event.type) {
      case 'deflect':
        burst(event.x, event.y, 14, 170, PALETTE.shield, 3.2);
        flash(event.x, event.y, PALETTE.shield);
        break;
      case 'collect':
        burst(event.x, event.y, 18, 190, PALETTE.gate, 3.4);
        flash(event.x, event.y, PALETTE.gate);
        floatText(event.x, event.y - 14, '+' + event.amount, PALETTE.gate, 24);
        break;
      case 'rim-miss':
        floatText(event.x, event.y - 12, '+' + event.amount, PALETTE.dimText, 18);
        break;
      case 'graze':
        burst(event.x, event.y, 20, 210, PALETTE.goldText, 3.6);
        flash(event.x, event.y, PALETTE.goldText);
        floatText(event.x, event.y - 26, 'GRAZE +' + event.amount, PALETTE.goldText, 28);
        break;
      case 'pulse':
        fx.pulseWave = 0;
        burst(FIELD.coreX, FIELD.coreY, 26, 300, PALETTE.shield, 3.4);
        break;
      case 'core-hit':
        burst(event.x, event.y, 26, 260, PALETTE.dangerText, 4);
        flash(event.x, event.y, PALETTE.dangerText);
        floatText(FIELD.coreX, FIELD.coreY - 70, 'CORE HIT', PALETTE.dangerText, 30);
        fx.shake = 9;
        break;
      case 'split':
        burst(event.x, event.y, 10, 150, '#e8b4e0', 2.8);
        break;
      case 'wave-clear':
        floatText(FIELD.coreX, FIELD.coreY - 150, 'WAVE CLEAR  +1 PULSE', PALETTE.gate, 26);
        break;
      default:
        break;
    }
  };

  fx.step = function step(dt) {
    fx.stepsSinceEvent += 1;
    for (const p of fx.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    fx.particles = fx.particles.filter((p) => p.age < p.life);
    for (const t of fx.texts) {
      t.age += dt;
      t.y -= 42 * dt;
    }
    fx.texts = fx.texts.filter((t) => t.age < t.life);
    for (const f of fx.flashes) f.age += dt;
    fx.flashes = fx.flashes.filter((f) => f.age < f.life);
    if (fx.pulseWave >= 0) {
      fx.pulseWave += dt / 0.62;
      if (fx.pulseWave > 1) fx.pulseWave = -1;
    }
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 26);
  };

  fx.draw = function draw(ctx) {
    for (const p of fx.particles) {
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of fx.flashes) {
      const t = f.age / f.life;
      ctx.globalAlpha = 0.85 * (1 - t);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 4 - 2.5 * t;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 10 + 46 * t, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (fx.pulseWave >= 0) {
      ctx.globalAlpha = 0.8 * (1 - fx.pulseWave);
      ctx.strokeStyle = PALETTE.shield;
      ctx.lineWidth = 7 - 4 * fx.pulseWave;
      ctx.beginPath();
      ctx.arc(FIELD.coreX, FIELD.coreY, FIELD.pulseRadius * fx.pulseWave, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'center';
    for (const t of fx.texts) {
      ctx.globalAlpha = 1 - t.age / t.life;
      ctx.font = 'bold ' + t.size + 'px system-ui, sans-serif';
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  };

  fx.shakeOffset = function shakeOffset() {
    if (fx.shake <= 0) return { x: 0, y: 0 };
    return { x: (Math.random() - 0.5) * fx.shake, y: (Math.random() - 0.5) * fx.shake };
  };

  return fx;
}
