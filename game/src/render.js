// Rendering: the neon orbit arena, bold polygon sprites, the arcade HUD
// (score up top, core lives and pulse credits in the corners, wave number),
// the title panel and the game-over panel with the final score.

import { FIELD, PALETTE, KINDS } from './config.js';
import { angleDiff } from './world.js';

function makeStarfield() {
  const stars = [];
  let s = 1234567;
  const rand = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 150; i++) {
    stars.push({ x: rand() * FIELD.width, y: rand() * FIELD.height, r: 0.6 + rand() * 1.7, a: 0.25 + rand() * 0.6 });
  }
  return stars;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const stars = makeStarfield();

  function drawBackground() {
    ctx.fillStyle = PALETTE.background;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of stars) {
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawArena(world) {
    const { coreX, coreY } = FIELD;
    // Orbit guide rings.
    ctx.strokeStyle = PALETTE.arenaRing;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.shieldRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.rimRing;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.rimRadius, 0, Math.PI * 2);
    ctx.stroke();
    // The red danger ring: deflect inside it late and the graze pays.
    ctx.strokeStyle = PALETTE.dangerRing;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.dangerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Name the graze ring so the risk zone reads at a glance.
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,107,107,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText('GRAZE RING', coreX - FIELD.dangerRadius - 12, coreY - 118);
    // Four green collector gates on the rim.
    for (const gate of FIELD.gateAngles) {
      ctx.strokeStyle = PALETTE.gateGlow;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.arc(coreX, coreY, FIELD.rimRadius, gate - FIELD.gateHalfArc, gate + FIELD.gateHalfArc);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.gate;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(coreX, coreY, FIELD.rimRadius, gate - FIELD.gateHalfArc, gate + FIELD.gateHalfArc);
      ctx.stroke();
      const gx = coreX + Math.cos(gate) * FIELD.rimRadius;
      const gy = coreY + Math.sin(gate) * FIELD.rimRadius;
      ctx.fillStyle = PALETTE.gate;
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Aim guide: where a rock met at the shield centre would fly.
    if (world.state === 'playing') {
      ctx.strokeStyle = 'rgba(63,212,255,0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(coreX + Math.cos(world.shieldAngle) * (FIELD.shieldRadius + 14), coreY + Math.sin(world.shieldAngle) * (FIELD.shieldRadius + 14));
      ctx.lineTo(coreX + Math.cos(world.shieldAngle) * FIELD.rimRadius, coreY + Math.sin(world.shieldAngle) * FIELD.rimRadius);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawCore(world) {
    const { coreX, coreY } = FIELD;
    const pulse = 1 + Math.sin(world.time * 3.2) * 0.05;
    const r = FIELD.coreRadius * pulse;
    const glow = ctx.createRadialGradient(coreX, coreY, 2, coreX, coreY, 70);
    glow.addColorStop(0, 'rgba(255,176,46,0.4)');
    glow.addColorStop(1, 'rgba(255,176,46,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(coreX, coreY, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + world.time * 0.25;
      const x = coreX + Math.cos(a) * r;
      const y = coreY + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.core;
    ctx.fill();
    ctx.strokeStyle = PALETTE.coreEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(coreX, coreY, 8, 0, Math.PI * 2);
    ctx.fill();
    if (world.invulnerableFor > 0) {
      ctx.globalAlpha = 0.5 + Math.sin(world.time * 22) * 0.3;
      ctx.strokeStyle = PALETTE.text;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(coreX, coreY, r + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawShield(world) {
    const { coreX, coreY } = FIELD;
    ctx.strokeStyle = PALETTE.shieldGlow;
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.shieldRadius, world.shieldAngle - FIELD.shieldHalfArc, world.shieldAngle + FIELD.shieldHalfArc);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.shield;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.shieldRadius, world.shieldAngle - FIELD.shieldHalfArc, world.shieldAngle + FIELD.shieldHalfArc);
    ctx.stroke();
    ctx.strokeStyle = '#dff7ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(coreX, coreY, FIELD.shieldRadius, world.shieldAngle - FIELD.shieldHalfArc * 0.55, world.shieldAngle + FIELD.shieldHalfArc * 0.55);
    ctx.stroke();
  }

  function drawAsteroid(rock, isNearest) {
    const spec = KINDS[rock.kind];
    // Trail behind fast movers.
    if (rock.trail.length > 3) {
      ctx.strokeStyle = rock.kind === 'comet' ? 'rgba(255,233,138,0.55)' : 'rgba(160,180,215,0.3)';
      ctx.lineWidth = rock.kind === 'comet' ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(rock.trail[0], rock.trail[1]);
      for (let i = 2; i < rock.trail.length; i += 2) ctx.lineTo(rock.trail[i], rock.trail[i + 1]);
      ctx.lineTo(rock.x, rock.y);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < spec.sides; i++) {
      const a = rock.rotation + (i / spec.sides) * Math.PI * 2;
      const wobble = 1 + Math.sin(i * 2.7 + rock.wobblePhase) * 0.14;
      const x = rock.x + Math.cos(a) * rock.radius * wobble;
      const y = rock.y + Math.sin(a) * rock.radius * wobble;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = spec.color;
    ctx.fill();
    ctx.strokeStyle = spec.edge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (rock.deflected) {
      ctx.strokeStyle = 'rgba(55,224,139,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rock.x, rock.y, rock.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (isNearest) {
      // Keep the eye on the nearest threat: a red bracket around it.
      ctx.strokeStyle = PALETTE.dangerText;
      ctx.lineWidth = 2.5;
      const b = rock.radius + 9;
      const c = 8;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(rock.x + sx * b, rock.y + sy * b - sy * c);
        ctx.lineTo(rock.x + sx * b, rock.y + sy * b);
        ctx.lineTo(rock.x + sx * b - sx * c, rock.y + sy * b);
        ctx.stroke();
      }
    }
  }

  function drawHud(world) {
    ctx.textBaseline = 'top';
    // Score, big at the top centre, with the combo multiplier under it.
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(world.score).padStart(6, '0'), FIELD.width / 2, 14);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = world.multiplier > 1 ? PALETTE.goldText : PALETTE.dimText;
    ctx.fillText('x' + world.multiplier + ' COMBO', FIELD.width / 2, 58);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('SCORE', FIELD.width / 2, 82);

    // Core lives, top-left corner.
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('CORE', 22, 16);
    for (let i = 0; i < 5; i++) {
      const x = 30 + i * 26;
      const y = 52;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = x + Math.cos(a) * 9;
        const py = y + Math.sin(a) * 9;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (i < world.lives) { ctx.fillStyle = PALETTE.core; ctx.fill(); }
      ctx.strokeStyle = PALETTE.coreEdge;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Wave number and best score, top-right corner.
    ctx.textAlign = 'right';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('WAVE ' + world.wave, FIELD.width - 22, 14);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('BEST ' + String(world.best).padStart(6, '0'), FIELD.width - 22, 46);
    const quota = 8 + 4 * (world.wave - 1);
    ctx.fillText('ROCKS ' + Math.min(world.resolvedThisWave, quota) + '/' + quota, FIELD.width - 22, 66);

    // Pulse credits, bottom-left corner.
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('PULSE', 22, FIELD.height - 58);
    for (let i = 0; i < 5; i++) {
      const x = 30 + i * 24;
      const y = FIELD.height - 26;
      ctx.beginPath();
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 9);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      if (i < world.pulseCharges) { ctx.fillStyle = PALETTE.shield; ctx.fill(); }
      ctx.strokeStyle = PALETTE.shield;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('SPACE / CLICK', 22, FIELD.height - 86);

    // Controls hint, bottom-right.
    ctx.textAlign = 'right';
    ctx.fillText('MOUSE AIM · P PAUSE · R RESTART', FIELD.width - 22, FIELD.height - 30);
    ctx.textBaseline = 'alphabetic';
  }

  function drawBanner(world) {
    if (world.bannerFor <= 0) return;
    const alpha = Math.min(1, world.bannerFor / 0.5);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(world.bannerText, FIELD.width / 2, FIELD.coreY - 190);
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,13,26,0.95)';
    ctx.strokeStyle = 'rgba(120,180,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(world) {
    panel(FIELD.width / 2 - 330, 150, 660, 400);
    ctx.textAlign = 'center';
    ctx.font = 'bold 62px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.shield;
    ctx.fillText('AEGIS ORBIT', FIELD.width / 2, 238);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Guard the core. Meet a rock with the shield to deflect it out —', FIELD.width / 2, 292);
    ctx.fillText('where it lands on the arc decides where it flies.', FIELD.width / 2, 320);
    ctx.fillStyle = PALETTE.gate;
    ctx.fillText('Send it through a green gate to collect 10x your combo.', FIELD.width / 2, 356);
    ctx.fillStyle = PALETTE.goldText;
    ctx.fillText('Deflect late, inside the red ring, and the GRAZE pays 25x.', FIELD.width / 2, 384);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('Mouse aims the shield · Space / click = pulse blast · P pause · R restart', FIELD.width / 2, 430);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    const blink = Math.sin(world.time * 4) > -0.2;
    if (blink) ctx.fillText('CLICK OR PRESS SPACE TO START', FIELD.width / 2, 492);
  }

  function drawGameOver(world) {
    panel(FIELD.width / 2 - 300, 170, 600, 360);
    ctx.textAlign = 'center';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dangerText;
    ctx.fillText('GAME OVER', FIELD.width / 2, 252);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('The core fell: ' + world.deathReason + '.', FIELD.width / 2, 292);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FINAL SCORE  ' + String(world.score).padStart(6, '0'), FIELD.width / 2, 348);
    ctx.font = '600 21px system-ui, sans-serif';
    ctx.fillText('WAVE REACHED  ' + world.wave, FIELD.width / 2, 392);
    ctx.fillText('BEST  ' + String(world.best).padStart(6, '0'), FIELD.width / 2, 426);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText(world.collectsTotal + ' collected · ' + world.grazesTotal + ' grazes · ' + world.deflectsTotal + ' deflects', FIELD.width / 2, 462);
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', FIELD.width / 2, 504);
  }

  function drawPaused() {
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.coreY - 60);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.coreY - 24);
  }

  function nearestThreat(world) {
    let best = null;
    let bestDist = Infinity;
    for (const rock of world.asteroids) {
      if (rock.deflected) continue;
      const dist = Math.hypot(rock.x - FIELD.coreX, rock.y - FIELD.coreY);
      if (dist < bestDist) { bestDist = dist; best = rock; }
    }
    return best;
  }

  return {
    draw(world, fx) {
      drawBackground();
      const shake = fx.shakeOffset();
      ctx.save();
      ctx.translate(shake.x, shake.y);
      drawArena(world);
      drawCore(world);
      const threat = nearestThreat(world);
      for (const rock of world.asteroids) drawAsteroid(rock, rock === threat);
      drawShield(world);
      fx.draw(ctx);
      ctx.restore();
      drawHud(world);
      if (world.state === 'playing') drawBanner(world);
      if (world.state === 'title') drawTitle(world);
      if (world.state === 'over') drawGameOver(world);
      if (world.state === 'paused') drawPaused();
    },
  };
}

export { angleDiff };
