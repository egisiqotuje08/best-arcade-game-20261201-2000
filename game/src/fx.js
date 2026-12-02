// NOVA DRIFT
// One job: particles, floating score text, rings, shake and hitstop.

import { EVENTS } from './config.js';
import { createRandom } from './random.js';

export function createFx() {
  return {
    rng: createRandom(987654321),
    particles: [],
    floaters: [],
    rings: [],
    shake: 0,
    hitstop: 0,
    stepCount: 0,
    lastEventAtStep: -999,
    lastEventY: 0,
    flashRed: 0,
  };
}

function randomBetween(fx, min, max) {
  return min + fx.rng.next() * (max - min);
}

function addParticle(fx, x, y, vx, vy, life, size, color, drag = 2.2) {
  fx.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, drag });
}

function burstParticles(fx, x, y, count, color, minSpeed, maxSpeed, minLife, maxLife, minSize, maxSize) {
  for (let i = 0; i < count; i += 1) {
    const angle = fx.rng.next() * Math.PI * 2;
    const speed = randomBetween(fx, minSpeed, maxSpeed);
    const life = randomBetween(fx, minLife, maxLife);
    const size = randomBetween(fx, minSize, maxSize);
    addParticle(fx, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, life, size, color);
  }
}

function addFloater(fx, x, y, text, color, size, life = 0.9, vy = -46) {
  fx.floaters.push({
    x,
    y,
    vy,
    life,
    maxLife: life,
    text,
    color,
    size,
  });
}

function addRing(fx, x, y, maxR, color, width = 2, life = 0.4) {
  fx.rings.push({
    x,
    y,
    r: 0,
    maxR,
    life,
    maxLife: life,
    color,
    width,
  });
}

function noteScoring(fx, event) {
  fx.lastEventAtStep = fx.stepCount;
  fx.lastEventY = event.y || 0;
}

export function reactToEvents(fx, events) {
  for (const event of events || []) {
    if (!event) continue;
    const x = event.x ?? 0;
    const y = event.y ?? 0;

    switch (event.type) {
      case EVENTS.enemyDeath: {
        const color = event.color || '#ffffff';
        burstParticles(fx, x, y, 14, color, 60, 260, 0.35, 0.7, 2, 4);
        addRing(fx, x, y, 40, color);
        if (event.points > 0) {
          addFloater(fx, x, y - 10, `+${event.points}`,
            event.pointBlank ? '#ffd54f' : '#f4f8ff',
            event.pointBlank ? 22 : 16);
        }
        noteScoring(fx, event);
        break;
      }
      case EVENTS.enemyHit:
        burstParticles(fx, x, y, 3, '#fff59d', 55, 150, 0.12, 0.28, 1.5, 3);
        break;
      case EVENTS.shieldBlock:
        burstParticles(fx, x, y, 4, '#90a4c8', 40, 130, 0.16, 0.32, 1.5, 3);
        addRing(fx, x, y, 18, '#90a4c8', 2, 0.28);
        break;
      case EVENTS.graze:
        addFloater(fx, x, y - 16, `GRAZE +${event.points}`, '#37e6ff', 15);
        burstParticles(fx, x, y, 5, '#37e6ff', 35, 120, 0.18, 0.36, 1.5, 3);
        noteScoring(fx, event);
        break;
      case EVENTS.dashThrough:
        addFloater(fx, x, y, `DASH +${event.points}`, '#69f0ae', 17);
        addRing(fx, x, y, 34, '#69f0ae');
        noteScoring(fx, event);
        break;
      case EVENTS.dash: {
        const dx = event.dx ?? 0;
        const dy = event.dy ?? 0;
        for (let k = 1; k <= 8; k += 1) {
          addParticle(fx, x - dx * k * 8, y - dy * k * 8,
            -dx * 35, -dy * 35, 0.25, 3, '#37e6ff');
        }
        break;
      }
      case EVENTS.bomb:
        addRing(fx, x, y, event.radius, '#ffb74d', 5, 0.6);
        fx.shake = Math.max(fx.shake, 10);
        break;
      case EVENTS.playerHit:
        fx.shake = Math.max(fx.shake, 14);
        fx.hitstop = 0.07;
        fx.flashRed = 0.5;
        burstParticles(fx, x, y, 18, '#ff3b57', 70, 250, 0.25, 0.55, 2, 4);
        break;
      case EVENTS.gemPickup:
        addFloater(fx, x, y, `+${event.points}`, '#69f0ae', 13);
        burstParticles(fx, x, y, 4, '#69f0ae', 35, 120, 0.16, 0.34, 1.5, 3);
        noteScoring(fx, event);
        break;
      case EVENTS.waveClear:
        addFloater(fx, 640, 300, `WAVE CLEAR +${event.points}`, '#ffd54f', 26);
        break;
      case EVENTS.bossDeath: {
        const bossX = event.x ?? 640;
        const bossY = event.y ?? 300;
        burstParticles(fx, bossX, bossY, 40, '#ffd54f', 50, 280, 0.5, 1, 2, 5);
        addRing(fx, bossX, bossY, 180, '#ffd54f', 3, 0.8);
        fx.shake = Math.max(fx.shake, 16);
        addFloater(fx, bossX, bossY, `BOSS DOWN +${event.points}`, '#ffd54f', 26);
        break;
      }
      case EVENTS.bossPhase:
        addFloater(fx, 640, 240, `${event.name} — PHASE 2`, '#ff3b57', 22);
        break;
      case EVENTS.mineExplode:
        burstParticles(fx, x, y, 12, '#c0ca33', 45, 190, 0.35, 0.65, 2, 4);
        addRing(fx, x, y, 70, '#c0ca33');
        break;
      case EVENTS.upgradeChosen:
        addFloater(fx, 640, 300, `${event.name} INSTALLED`, '#37e6ff', 20);
        break;
      case EVENTS.gameOver:
        fx.shake = Math.max(fx.shake, 18);
        burstParticles(fx, 640, 420, 30, '#ff3b57', 50, 220, 0.4, 0.9, 2, 5);
        break;
      default:
        break;
    }
  }

  if (fx.particles.length > 600) {
    fx.particles.splice(0, fx.particles.length - 600);
  }
}

export function stepFx(fx, dt) {
  const delta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  fx.stepCount += 1;

  for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
    const particle = fx.particles[i];
    particle.life -= delta;
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    const damping = Math.max(0, 1 - (particle.drag ?? 2.2) * delta);
    particle.vx *= damping;
    particle.vy *= damping;
    if (particle.life <= 0) fx.particles.splice(i, 1);
  }

  for (let i = fx.floaters.length - 1; i >= 0; i -= 1) {
    const floater = fx.floaters[i];
    floater.y += floater.vy * delta;
    floater.life -= delta;
    if (floater.life <= 0) fx.floaters.splice(i, 1);
  }

  for (let i = fx.rings.length - 1; i >= 0; i -= 1) {
    const ring = fx.rings[i];
    ring.r += (ring.maxR / ring.maxLife) * delta;
    ring.life -= delta;
    if (ring.life <= 0) fx.rings.splice(i, 1);
  }

  fx.shake = Math.max(0, fx.shake - 60 * delta);
  fx.shake *= Math.exp(-6 * delta);
  fx.flashRed = Math.max(0, fx.flashRed - delta * 1.6);
  fx.hitstop = Math.max(0, fx.hitstop);
}

export function fxShakeOffset(fx) {
  if (fx.shake < 0.2) return { x: 0, y: 0 };
  return {
    x: (fx.rng.next() * 2 - 1) * fx.shake,
    y: (fx.rng.next() * 2 - 1) * fx.shake,
  };
}
