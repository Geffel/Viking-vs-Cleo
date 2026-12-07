import { ABILITY_TUNING, PLAYER } from '../shared/constants.js';
import { randInt, round, LONG_RANGE_FRAC } from './combat-utils.js';
import { useLegacyAbility } from './legacy-abilities.js';

export function useViking(g, p, id, t) {
  const cfg = ABILITY_TUNING[id];
  switch (id) {
    case 'shieldCharge':
      g.clearStun(p);
      p.vx = p.facing * cfg.speed;
      p.chargeUntil = t + cfg.durationMs;
      p.chargeHits = new Set();
      p.chargeType = 'shield';
      g.fx.push({ k: 'shield_charge', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
      return true;

    case 'axeThrow':
      throwAxe(g, p, cfg, t);
      return true;

    case 'mushrooms':
      p.berserkUntil = t + cfg.durationMs;
      g.fx.push({ k: 'mushrooms', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, team: p.team });
      return { durationMs: cfg.durationMs };

    case 'lasso':
      lasso(g, p, cfg, t);
      return true;

    case 'iceSpikes':
      iceSpikes(g, p, cfg, t);
      return true;

    default:
      return useLegacyAbility(g, p, id, t);
  }
}

export function iceSpikes(g, p, cfg, t) {
  const cx = p.x + PLAYER.w / 2;
  const groundY = p.y + PLAYER.h;
  const count = iceSpikeGroundCount(g, cx, groundY, p.facing, cfg);
  if (count <= 0) return;
  g.fx.push({
    k: 'ice_spikes',
    id: p.id,
    x: cx,
    y: groundY,
    f: p.facing,
    team: p.team,
    r: cfg.range,
    n: count,
  });
  g.iceSpikeWaves.push({ ownerId: p.id, team: p.team, x: cx, y: groundY, f: p.facing, born: t, next: 0, count, hit: new Set() });
}

export function iceSpikeGroundCount(g, cx, groundY, facing, cfg) {
  const spacing = cfg.range / cfg.count;
  let count = 0;

  for (let i = 0; i < cfg.count; i++) {
    const x = cx + facing * (i + 1) * spacing;
    const left = x - cfg.groundProbeHalfWidth;
    const right = x + cfg.groundProbeHalfWidth;
    let supported = false;
    for (const pl of g.layout.platforms) {
      if (
        Math.abs(pl.y - groundY) <= cfg.groundLevelTolerance &&
        right > pl.x &&
        left < pl.x + pl.w
      ) {
        supported = true;
        break;
      }
    }
    if (!supported) break;
    count++;
  }

  return count;
}

export function updateIceSpikes(g, t) {
  const cfg = ABILITY_TUNING.iceSpikes;
  const spacing = cfg.range / cfg.count;

  for (let w = g.iceSpikeWaves.length - 1; w >= 0; w--) {
    const wave = g.iceSpikeWaves[w];
    const source = g.players.get(wave.ownerId);
    if (!source) {
      g.iceSpikeWaves.splice(w, 1);
      continue;
    }

    while (wave.next < wave.count && t - wave.born >= wave.next * cfg.stepMs) {
      const index = wave.next++;
      const bandMin = index * spacing;
      const bandMax = (index + 1) * spacing;

      for (const target of g.players.values()) {
        if (!g.isEnemy(source, target) || target.dead || wave.hit.has(target.id)) continue;
        const tx = target.x + PLAYER.w / 2;
        const forward = (tx - wave.x) * wave.f;
        const targetBottom = target.y + PLAYER.h;
        const inBand = forward >= bandMin && forward <= bandMax;
        const nearGround = targetBottom >= wave.y - cfg.hitHeight && target.y <= wave.y + cfg.groundTolerance;
        if (!inBand || !nearGround) continue;

        wave.hit.add(target.id);
        const meta = {
          cause: 'iceSpikes',
          abilityId: 'iceSpikes',
          range: round(forward),
          longRange: forward >= cfg.range * LONG_RANGE_FRAC,
        };
        if (g.negateIncomingAttack(target, source, t, meta)) continue;

        g.damage(target, source, g.rollDamage(cfg.damageMin, cfg.damageMax), cfg.knockbackX, cfg.knockbackY, t, meta);
        if (!target.dead) target.iceSlowUntil = Math.max(target.iceSlowUntil, t + cfg.slowMs);
      }
    }

    if (wave.next >= wave.count) g.iceSpikeWaves.splice(w, 1);
  }
}

/** The harpoon travels first; contact applies damage and then starts pulling. */
export function lasso(g, p, cfg, t) {
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.42;
  const dx = p.facing;
  const spawnX = cx + dx * cfg.spawnForward;

  g.projectiles.push({
    id: g.nextProjectileId++,
    kind: 'harpoon',
    ownerId: p.id,
    team: p.team,
    x: spawnX,
    y: cy,
    sx: spawnX,
    sy: cy,
    px: cx,
    py: cy,
    vx: dx * cfg.speed,
    vy: 0,
    f: Math.sign(dx) || p.facing,
    born: t,
    angle: 0,
  });
  g.fx.push({ k: 'lasso_throw', id: p.id, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team });
}

export function harpoonConnect(g, target, source, pr, cfg, t) {
  g.fx.push({ k: 'lasso_hit', x: pr.x, y: pr.y, team: pr.team });
  const traveled = Math.hypot(pr.x - pr.sx, pr.y - pr.sy);
  g.damage(target, source, randInt(cfg.damageMin, cfg.damageMax), 0, 0, t, {
    cause: 'harpoon',
    abilityId: pr.deflected ? 'deflect' : 'lasso',
    noKnockback: true,
    range: round(traveled),
    longRange: traveled >= cfg.maxRange * LONG_RANGE_FRAC,
  });
  if (!target.dead) grab(g, target, source, t);
}

/** A connected hook interrupts the victim's existing actions. */
export function grab(g, target, source, t) {
  const cfg = ABILITY_TUNING.lasso;
  target.pulledUntil = t + cfg.durationMs;
  target.pulledBy = source.id;
  target.lastHarpoonedBy = source.id;
  target.lastHarpoonedAt = t;
  target.dashUntil = 0;
  target.chargeUntil = 0;
  target.chargeHits = null;
  target.chargeType = null;
  target.slamming = false;
  target.channel = null;
  g.stat('harpoon_pull', {
    player: g.playerRef(source),
    target: g.playerRef(target),
    durationMs: cfg.durationMs,
  });
}

export function isReeling(g, source, t) {
  if (source.dead || t < source.stunnedUntil) return false;
  for (const target of g.players.values()) {
    if (!target.dead && target.pulledBy === source.id && t < target.pulledUntil) return true;
  }
  return false;
}

/** Pull owns horizontal movement until release, owner death or owner stun. */
export function applyPull(g, p, t) {
  const puller = g.players.get(p.pulledBy);
  const cfg = ABILITY_TUNING.lasso;
  if (!puller || puller.dead || t < puller.stunnedUntil) {
    p.pulledUntil = 0;
    return false;
  }
  const dx = puller.x + PLAYER.w / 2 - (p.x + PLAYER.w / 2);
  if (Math.abs(dx) <= cfg.releaseDist) {
    p.pulledUntil = 0;
    return false;
  }
  // Keep the hook attached while the victim is still approaching the puller's
  // current position, even when the puller runs beyond the casting position.
  p.pulledUntil = t + cfg.durationMs;
  p.vx = Math.sign(dx) * cfg.reelSpeed;
  p.facing = Math.sign(dx) || p.facing; // slapas med ansiktet mot fangaren
  return true;
}

export function throwAxe(g, p, cfg, t) {
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.42;
  const dx = p.facing;
  const dy = 0;
  const projectileId = g.nextProjectileId++;

  g.projectiles.push({
    id: projectileId,
    ownerId: p.id,
    team: p.team,
    x: cx + dx * cfg.spawnForward,
    y: cy + dy * cfg.spawnForward,
    sx: cx + dx * cfg.spawnForward,
    sy: cy + dy * cfg.spawnForward,
    px: cx,
    py: cy,
    vx: dx * cfg.speed,
    vy: dy * cfg.speed,
    f: Math.sign(dx) || p.facing,
    born: t,
    angle: 0,
  });
  g.fx.push({ k: 'axe_throw', id: p.id, pr: projectileId, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team });
}

export function resolveCharge(g, p, t) {
  if (!p.chargeHits) return;
  if (t < p.stunnedUntil) {
    p.chargeUntil = 0;
    p.chargeHits = null;
    p.chargeType = null;
    return;
  }
  if (t > p.chargeUntil) {
    p.chargeHits = null;
    p.chargeType = null;
    return;
  }
  const shield = p.chargeType === 'shield';
  const cfg = shield ? ABILITY_TUNING.shieldCharge : ABILITY_TUNING.charge;
  const box = shield ? shieldChargeBox(p, cfg) : { x: p.x, y: p.y, w: PLAYER.w, h: PLAYER.h };
  const boxRight = box.x + box.w;
  const boxBottom = box.y + box.h;

  for (const o of g.players.values()) {
    if (!g.isEnemy(p, o) || o.dead || p.chargeHits.has(o.id)) continue;
    if (box.x >= o.x + PLAYER.w || boxRight <= o.x || box.y >= o.y + PLAYER.h || boxBottom <= o.y) continue;
    p.chargeHits.add(o.id);
    const damage = shield ? randInt(cfg.damageMin, cfg.damageMax) : cfg.damage;
    const meta = { cause: shield ? 'shieldCharge' : 'charge', abilityId: shield ? 'shieldCharge' : 'charge' };
    if (shield) {
      if (g.negateIncomingAttack(o, p, t, meta)) {
        p.chargeUntil = 0;
        p.chargeHits = null;
        p.chargeType = null;
        p.vx *= 0.35;
        break;
      }
      g.stun(o, cfg.stunMs, t, { source: p, cause: 'shieldCharge' });
      g.damage(o, p, damage, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
      g.fx.push({ k: 'stun', id: o.id, x: o.x + PLAYER.w / 2, y: o.y + PLAYER.h * 0.18 });
      p.chargeUntil = 0;
      p.chargeHits = null;
      p.chargeType = null;
      p.vx *= 0.35;
      break;
    }
    g.damage(o, p, damage, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
  }

}

export function landSlam(g, p, t) {
  p.slamming = false;
  const cfg = ABILITY_TUNING.slam;
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h;
  g.fx.push({ k: 'slam', id: p.id, x: cx, y: cy, r: cfg.radius, team: p.team });

  for (const o of g.players.values()) {
    if (!g.isEnemy(p, o) || o.dead) continue;
    const ox = o.x + PLAYER.w / 2;
    const oy = o.y + PLAYER.h / 2;
    const d = Math.hypot(ox - cx, oy - cy);
    if (d > cfg.radius) continue;
    const dir = ox < cx ? -1 : 1;
    const meta = { cause: 'slam', abilityId: 'slam', range: round(d) };
    if (g.negateIncomingAttack(o, p, t, meta)) continue;
    g.damage(o, p, cfg.damage, dir * cfg.knockbackX, cfg.knockbackY, t, meta);
  }
}

function shieldChargeBox(p, cfg) {
  const cx = p.x + PLAYER.w / 2;
  const front = cx + p.facing * cfg.hitW;
  const back = cx - p.facing * (PLAYER.w / 2);
  return {
    x: Math.min(front, back),
    y: p.y + (PLAYER.h - cfg.hitH) / 2,
    w: Math.abs(front - back),
    h: cfg.hitH,
  };
}
