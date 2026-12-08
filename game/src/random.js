// A tiny seeded random number generator (mulberry32), so staged screenshot
// scenes and smoke tests can replay the exact same match from a seed.

/** Make a generator: call it for a float in [0, 1), like Math.random. */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float between min and max from the given generator. */
export function rngRange(rng, min, max) {
  return min + (max - min) * rng();
}

/** An integer between min and max, both included. */
export function rngInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one item of a non-empty array. */
export function rngPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
