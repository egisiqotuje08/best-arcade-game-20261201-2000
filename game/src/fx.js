// AEGIS ORBIT — particles, impact flash rings, floating score text,
// pulse ring and screen shake.
// One job: make every rule outcome visible the frame it happens.

import { ARENA, CENTER, COLORS } from './config.js';
import { EVENT_COLLECT, EVENT_CORE_HIT, EVENT_DEFLECT, EVENT_ESCAPE, EVENT_GRAZE, EVENT_PULSE, EVENT_SPLIT, EVENT_WAVE_CLEAR } from './world.js';

export function createFx() {
  return {
    particles: [],
    flashRings: [],
    floaters: [],
    pulseRing: null,
    shakeFor: 0,
    shakePower: 0,
    hitFlashFor: 0,
    lastEventAtStep: -999,
    lastEventY: 0,
    stepCount: 0,
  };
}

function burst(fx, x, y, count, speed, color) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const velocity = speed * (0.35 + Math.random() * 0.75);
    fx.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: 0.55 + Math.random() * 0.3,
      age: 0,
      color,
      size: 2 + Math.random() * 2.5,
    });
  }
}

function addFlashRing(fx, x, y, color) {
  fx.flashRings.push({ x, y, color, age: 0, life: 0.38 });
  if (fx.flashRings.length > 10) fx.flashRings.shift();
}

function addFloater(fx, x, y, text, color, size) {
  fx.floaters.push({ x, y, text, color, size, age: 0, life: 1.15 });
}

export function reactToEvents(fx, events) {
  for (const event of events) {
    fx.lastEventAtStep = fx.stepCount;
    fx.lastEventY = event.y;
    if (event.type === EVENT_DEFLECT) {
      burst(fx, event.x, event.y, 14, 170, COLORS.shield);
      addFlashRing(fx, event.x, event.y, COLORS.shield);
    } else if (event.type === EVENT_COLLECT) {
      burst(fx, event.x, event.y, 18, 190, COLORS.gate);
      addFlashRing(fx, event.x, event.y, COLORS.gate);
      addFloater(fx, event.x, event.y - 14, `+${event.points} COLLECT`, COLORS.gate, 24);
    } else if (event.type === EVENT_GRAZE) {
      burst(fx, event.x, event.y, 20, 210, '#ffd23d');
      addFlashRing(fx, event.x, event.y, '#ffd23d');
      addFloater(fx, event.x, event.y - 16, `GRAZE +${event.points}`, '#ffd23d', 26);
    } else if (event.type === EVENT_ESCAPE) {
      addFloater(fx, event.x, event.y - 10, `+${event.points}`, COLORS.dim, 17);
    } else if (event.type === EVENT_CORE_HIT) {
      burst(fx, event.x, event.y, 26, 260, COLORS.core);
      fx.shakeFor = 0.32;
      fx.shakePower = 9;
      fx.hitFlashFor = 0.35;
      addFloater(fx, CENTER.x, CENTER.y - 64, 'CORE HIT', COLORS.danger, 30);
      addFloater(fx, CENTER.x, CENTER.y - 38, event.reason, COLORS.text, 16);
    } else if (event.type === EVENT_PULSE) {
      fx.pulseRing = { age: 0, life: 0.62 };
      burst(fx, CENTER.x, CENTER.y, 30, 240, COLORS.shield);
      if (event.kills > 0) addFloater(fx, CENTER.x, CENTER.y + 74, `PULSE +${event.points}`, COLORS.shield, 22);
    } else if (event.type === EVENT_SPLIT) {
      burst(fx, event.x, event.y, 10, 130, '#ff8a3d');
    } else if (event.type === EVENT_WAVE_CLEAR) {
      addFloater(fx, CENTER.x, CENTER.y + 96, '+1 PULSE', COLORS.shield, 19);
    }
  }
}

export function stepFx(fx, dt) {
  fx.stepCount += 1;
  for (const particle of fx.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
  }
  fx.particles = fx.particles.filter((particle) => particle.age < particle.life);
  for (const ring of fx.flashRings) ring.age += dt;
  fx.flashRings = fx.flashRings.filter((ring) => ring.age < ring.life);
  for (const floater of fx.floaters) {
    floater.age += dt;
    floater.y -= 34 * dt;
  }
  fx.floaters = fx.floaters.filter((floater) => floater.age < floater.life);
  if (fx.pulseRing) {
    fx.pulseRing.age += dt;
    if (fx.pulseRing.age >= fx.pulseRing.life) fx.pulseRing = null;
  }
  if (fx.shakeFor > 0) fx.shakeFor -= dt;
  if (fx.hitFlashFor > 0) fx.hitFlashFor -= dt;
}

export function shakeOffset(fx) {
  if (fx.shakeFor <= 0) return { x: 0, y: 0 };
  const power = fx.shakePower * (fx.shakeFor / 0.32);
  return { x: (Math.random() - 0.5) * power, y: (Math.random() - 0.5) * power };
}

export function pulseRingRadius(fx) {
  if (!fx.pulseRing) return 0;
  return ARENA.pulseRadius * (fx.pulseRing.age / fx.pulseRing.life);
}
