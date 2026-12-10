import { PLAYER, TICK_MS, platformSurfaceY } from '../shared/constants.js';

const caches = new WeakMap();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function steerTo(p, x, acceleration) {
  const dx = x - p.x;
  const braking = p.vx ** 2 / (2 * acceleration * PLAYER.reverseAccelMul);
  return Math.abs(dx) < 6 || Math.sign(dx) === Math.sign(p.vx) && Math.abs(dx) < braking + 6
    ? Math.abs(p.vx) > 0.4 ? -Math.sign(p.vx) : 0 : Math.sign(dx);
}

export function flightDirection(p, flight) {
  if (!flight.cleared) {
    flight.cleared = p.y + PLAYER.h <= platformSurfaceY(flight.to, p.x + PLAYER.w / 2);
    if (!flight.cleared) return Math.abs(p.vx) > 0.4 ? -Math.sign(p.vx) : 0;
  }
  return steerTo(p, flight.x, PLAYER.airAccel);
}

// Test potential graph edges with the authoritative movement code. These
// unregistered probes have no combat state and cannot emit attacks or stats.
// A geometric range check alone would approve jumps through solid ceilings.
function reaches(g, from, edge) {
  const p = {
    id: -1, team: 'viking', x: edge.takeoff,
    y: platformSurfaceY(from, edge.takeoff + PLAYER.w / 2) - PLAYER.h,
    vx: 0, vy: edge.kind === 'drop' ? PLAYER.dropThroughVel : PLAYER.jumpVel,
    onGround: false, input: { left: false, right: false },
    dropThroughPlatform: edge.kind === 'drop' ? from : null,
    dropThroughUntil: edge.kind === 'drop' ? g.now() + PLAYER.dropThroughMs : 0,
  };
  const flight = { ...edge, cleared: !edge.waitForClear };
  for (let frame = 1; frame <= 85; frame++) {
    const dir = flightDirection(p, flight);
    p.input.left = dir < 0; p.input.right = dir > 0;
    // Stop before movePlayer's out-of-world death handling; probes are never
    // players in the match and must not enter the kill/event pipeline.
    if (p.y > g.world.h || p.x < 0 || p.x + PLAYER.w > g.world.w) return false;
    g.movePlayer(p, g.now() + frame * TICK_MS);
    if (p.onGround) return g.platformAtFeet(p) === edge.to;
  }
  return false;
}

function connection(g, from, to) {
  const lo = from.x + 12, hi = from.x + from.w - PLAYER.w - 12;
  if (hi < lo) return null;
  const dy = to.y - from.y;
  const gap = Math.max(to.x - from.x - from.w, from.x - to.x - to.w, 0);
  if (dy < -195 || gap > 400) return null;
  if (from.ground && to.ground && gap <= 1 && Math.abs(dy) <= 25) {
    return { kind: 'walk', to, x: to.x > from.x ? to.x + 35 : to.x + to.w - PLAYER.w - 35 };
  }
  if (dy > 0) {
    if (from.ground) return null;
    const goal = clamp(from.x + from.w / 2 - PLAYER.w / 2, to.x + 12, to.x + to.w - PLAYER.w - 12);
    for (const takeoff of [clamp(goal, lo, hi), lo, hi]) {
      const edge = { kind: 'drop', to, x: goal, takeoff, waitForClear: false };
      if (reaches(g, from, edge)) return edge;
    }
  } else {
    for (const side of [-1, 1]) {
      const takeoff = clamp(side < 0 ? to.x - PLAYER.w - 20 : to.x + to.w + 20, lo, hi);
      if (side < 0 ? takeoff + PLAYER.w > to.x : takeoff < to.x + to.w) continue;
      const x = side < 0 ? to.x + 35 : to.x + to.w - PLAYER.w - 35;
      for (const waitForClear of [false, true]) {
        const edge = { kind: 'jump', to, x, takeoff, waitForClear };
        if (reaches(g, from, edge)) return edge;
      }
    }
  }
  return null;
}

export function routeStep(g, start, end) {
  let cache = caches.get(g.layout);
  if (!cache) { cache = { edges: new Map(), paths: new Map() }; caches.set(g.layout, cache); }
  const platforms = g.layout.platforms;
  const keyFor = (from, to) => `${platforms.indexOf(from)}:${platforms.indexOf(to)}`;
  const key = keyFor(start, end);
  if (cache.paths.has(key)) return cache.paths.get(key);
  const queue = [{ platform: start, first: null }], visited = new Set([start]);
  for (let i = 0; i < queue.length; i++) {
    const { platform: from, first } = queue[i];
    if (from === end) { cache.paths.set(key, first); return first; }
    for (const to of platforms) {
      if (visited.has(to)) continue;
      const edgeKey = keyFor(from, to);
      if (!cache.edges.has(edgeKey)) cache.edges.set(edgeKey, connection(g, from, to));
      const edge = cache.edges.get(edgeKey);
      if (!edge) continue;
      visited.add(to);
      queue.push({ platform: to, first: first ?? edge });
    }
  }
  cache.paths.set(key, null);
  return null;
}
