// A tiny seeded random generator (mulberry32). Every match and every staged
// screenshot scene runs on one of these, so a seed always replays the same game:
// AI choices, shot error, crowd placement and confetti all draw from it.

export function hashSeed(text) {
  let hash = 2166136261;
  const value = String(text);
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function makeRng(seed) {
  let state = (typeof seed === 'string' ? hashSeed(seed) : seed >>> 0) || 1;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(low, high) {
      return low + next() * (high - low);
    },
    int(low, high) {
      return Math.floor(low + next() * (high - low + 1));
    },
    chance(probability) {
      return next() < probability;
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    // A signed error around zero, for shots and passes that should not be perfect.
    wobble(amount) {
      return (next() + next() - 1) * amount;
    },
  };
}
