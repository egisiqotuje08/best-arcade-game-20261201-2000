// NOVA DRIFT
// One job: seeded random source
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + next() * (max - min);
  }

  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick(array) {
    return array.length ? array[int(0, array.length - 1)] : undefined;
  }

  function pickWeighted(entries) {
    let total = 0;
    for (const { weight } of entries) {
      if (weight > 0) total += weight;
    }
    if (total === 0) return undefined;

    let roll = next() * total;
    let last;
    for (const { value, weight } of entries) {
      if (weight <= 0) continue;
      last = value;
      if (roll < weight) return value;
      roll -= weight;
    }
    return last;
  }

  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = int(0, i);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  function sign() {
    return next() < 0.5 ? -1 : 1;
  }

  function chance(p) {
    return next() < p;
  }

  return { next, range, int, pick, pickWeighted, shuffle, sign, chance };
}
