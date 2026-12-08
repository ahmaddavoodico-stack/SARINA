/**
 * Deterministic pseudo-random number generation.
 * The engine never uses Math.random(): every generated variation derives from
 * the farm seed plus a stable entity identifier, so the same farm document
 * always produces the same scene.
 */
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, well-distributed 32-bit PRNG. Returns floats in [0, 1). */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convenience: an RNG scoped to a named entity within a farm. */
export function entityRng(farmSeed, entityId) {
  return createRng(hashSeed(`${farmSeed}::${entityId}`));
}

export function range(rng, min, max) {
  return min + (max - min) * rng();
}