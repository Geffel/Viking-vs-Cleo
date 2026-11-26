// Shared geometry, numeric helpers and combat-stat thresholds. Keep these
// free of Game imports so fighter modules and the engine cannot form cycles.
export const LONG_RANGE_FRAC = 0.8;
export const FULL_CHARGE_FRAC = 0.9;

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, k) {
  return a + (b - a) * k;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function round(v) {
  return Math.round(v * 100) / 100;
}

export function randInt(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}
