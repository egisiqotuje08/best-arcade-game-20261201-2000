// AEGIS ORBIT — seeded random source.
// One job: deterministic randomness so screenshot staging and soak tests
// replay the exact same game from a seed.

export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next: nextFloat,
    range(min, max) {
      return min + nextFloat() * (max - min);
    },
    pickWeighted(entries) {
      let total = 0;
      for (const entry of entries) total += entry.weight;
      let roll = nextFloat() * total;
      for (const entry of entries) {
        roll -= entry.weight;
        if (roll <= 0) return entry.value;
      }
      return entries[entries.length - 1].value;
    },
  };
}
