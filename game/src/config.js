// AEGIS ORBIT — field geometry, palette, scoring and wave tuning.
// One job: every number the rules and the renderer agree on lives here.

export const VIEW = { width: 1280, height: 800 };
export const CENTER = { x: 640, y: 408 };

export const ARENA = {
  coreRadius: 26,
  shieldRadius: 132,
  shieldArcHalf: 0.48,
  dangerRadius: 200,
  rimRadius: 330,
  spawnRadius: 472,
  removeRadius: 600,
  pulseRadius: 252,
  splitRadius: 268,
};

// Four collector gates on the rim, centred on the diagonals.
export const GATES = [
  { angle: Math.PI * 0.25, halfWidth: 0.18 },
  { angle: Math.PI * 0.75, halfWidth: 0.18 },
  { angle: Math.PI * 1.25, halfWidth: 0.18 },
  { angle: Math.PI * 1.75, halfWidth: 0.18 },
];

export const SCORE = {
  collect: 10,
  graze: 25,
  escape: 2,
  pulseKill: 3,
  cometFactor: 3,
  maxMultiplier: 8,
  comboPerStep: 3,
};

export const RULES = {
  startLives: 3,
  maxLives: 5,
  lifeEveryWaves: 3,
  startPulseCharges: 2,
  maxPulseCharges: 5,
  invulnerableSeconds: 1.2,
  grazeDangerSeconds: 0.32,
  aimGain: 0.95,
  deflectSpeedBoost: 1.32,
  deflectMinSpeed: 158,
};

export const ASTEROID_KINDS = {
  rock:     { radius: 17, speedFactor: 1.0,  color: '#c98f4e', edge: '#ffe1b0', sides: 7 },
  drifter:  { radius: 15, speedFactor: 0.92, color: '#9a6bff', edge: '#e3d4ff', sides: 6 },
  splitter: { radius: 21, speedFactor: 0.95, color: '#ff8a3d', edge: '#ffd9ae', sides: 8 },
  speeder:  { radius: 12, speedFactor: 1.75, color: '#ff4d5e', edge: '#ffc2c9', sides: 5 },
  comet:    { radius: 14, speedFactor: 1.25, color: '#7ee7ff', edge: '#ffffff', sides: 6 },
  shard:    { radius: 9,  speedFactor: 1.2,  color: '#ffb03d', edge: '#ffe9c4', sides: 3 },
};

export function waveQuota(wave) {
  return 8 + 4 * (wave - 1);
}

export function spawnInterval(wave) {
  return Math.max(0.34, 1.0 * Math.pow(0.93, wave - 1));
}

export function baseSpeed(wave) {
  return Math.min(112, 54 + wave * 4);
}

export const COLORS = {
  background: '#05070f',
  panel: 'rgba(8, 14, 30, 0.92)',
  core: '#ffb020',
  coreEdge: '#fff3cf',
  shield: '#37e6ff',
  gate: '#3dff7a',
  danger: '#ff3b57',
  text: '#f4f8ff',
  dim: '#8fa3c8',
  combo: '#37e6ff',
};
