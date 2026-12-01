// AEGIS ORBIT tuning: field geometry, palette, scoring and wave escalation.
// One place for every number the rules in world.js read.

export const FIELD = {
  width: 1280,
  height: 720,
  coreX: 640,
  coreY: 372,
  coreRadius: 27,
  shieldRadius: 132,      // the orbit the shield arc rides
  shieldHalfArc: 0.44,    // half the arc's angular width, radians
  dangerRadius: 190,      // inside this ring a late save earns a graze
  rimRadius: 318,         // deflected rocks are judged against the gates here
  spawnRadius: 445,       // asteroids enter from this far out
  flyByRadius: 605,       // past this an asteroid has left the arena
  pulseRadius: 245,       // a pulse blast clears everything inside this
  gateHalfArc: 0.17,      // half the angular width of one collector gate
  gateAngles: [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4],
};

export const SCORING = {
  collectPoints: 10,      // through a gate: 10 x multiplier
  rimMissPoints: 2,       // out past the rim elsewhere
  grazePoints: 25,        // deflect after 0.32 s inside the danger ring: 25 x multiplier
  pulsePoints: 3,         // per asteroid a pulse destroys
  cometFactor: 3,         // comets pay triple
  grazeDwellSeconds: 0.32,
  comboPerMultiplier: 3, // multiplier = 1 + floor(combo / 3)
  maxMultiplier: 8,
};

export const WAVES = {
  baseQuota: 8,           // quota = baseQuota + quotaGrowth * (wave - 1)
  quotaGrowth: 4,
  baseSpawnInterval: 1.0, // seconds, shrinks by spawnDecay each wave
  spawnDecay: 0.93,
  minSpawnInterval: 0.34,
  burstFromWave: 5,       // spiral bursts open each wave from here
  burstBase: 6,           // burst size = burstBase + wave
  burstInterval: 0.07,
  baseSpeed: 88,          // inward speed at wave 1, px/s
  speedGrowth: 5.5,       // extra px/s per wave
  deflectSpeedFloor: 270, // deflected rocks leave at least this fast
  deflectSpeedFactor: 1.4,
  aimFactor: 0.85,        // outgoing angle = rock angle + arc offset x aimFactor
};

export const LIVES = {
  startLives: 3,
  maxLives: 5,
  lifeEveryWaves: 3,      // +1 core life on clearing every third wave
  startPulseCharges: 2,
  maxPulseCharges: 5,
  invulnerableSeconds: 1.2,
};

export const KINDS = {
  rock:    { radius: 17, speedFactor: 1.0,  points: 1, color: '#b8c4d8', edge: '#5d6b82', sides: 7 },
  drifter: { radius: 15, speedFactor: 0.95, points: 1, color: '#9fd8c9', edge: '#3f7a6a', sides: 6 },
  splitter:{ radius: 21, speedFactor: 0.85, points: 1, color: '#e8b4e0', edge: '#8a4f82', sides: 8 },
  shard:   { radius: 9,  speedFactor: 1.25, points: 1, color: '#f2cfe9', edge: '#a86a9c', sides: 5 },
  speeder: { radius: 13, speedFactor: 1.75, points: 1, color: '#ffb37a', edge: '#a85f28', sides: 5 },
  comet:   { radius: 11, speedFactor: 1.3,  points: 3, color: '#ffe98a', edge: '#bfa02e', sides: 6 },
};

export const PALETTE = {
  background: '#05070f',
  arenaRing: 'rgba(120,160,220,0.16)',
  rimRing: 'rgba(140,190,255,0.28)',
  dangerRing: 'rgba(255,92,92,0.5)',
  gate: '#37e08b',
  gateGlow: 'rgba(55,224,139,0.35)',
  core: '#ffb02e',
  coreEdge: '#ff7a1a',
  shield: '#3fd4ff',
  shieldGlow: 'rgba(63,212,255,0.4)',
  text: '#eef4ff',
  dimText: '#8fa3c4',
  dangerText: '#ff6b6b',
  goldText: '#ffd94d',
};

export function spawnIntervalForWave(wave) {
  return Math.max(WAVES.minSpawnInterval, WAVES.baseSpawnInterval * Math.pow(WAVES.spawnDecay, wave - 1));
}

export function quotaForWave(wave) {
  return WAVES.baseQuota + WAVES.quotaGrowth * (wave - 1);
}

export function speedForWave(wave) {
  return WAVES.baseSpeed + WAVES.speedGrowth * (wave - 1);
}

export function multiplierForCombo(combo) {
  return Math.min(SCORING.maxMultiplier, 1 + Math.floor(combo / SCORING.comboPerMultiplier));
}
