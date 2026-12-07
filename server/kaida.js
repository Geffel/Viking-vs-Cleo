import { ABILITIES, ABILITY_TUNING, PLAYER } from '../shared/constants.js';
import { overlaps } from './combat-utils.js';

const cfg = ABILITY_TUNING.kaida;
const box = p => ({ x: p.x, y: p.y, w: PLAYER.w, h: PLAYER.h });
const slots = Object.fromEntries(Object.entries(ABILITIES.kaida).map(([slot, ability]) => [ability.id, slot]));

export function useKaida(g, p, id, t) {
  if (!slots[id]) return false;
  const ability = cfg[id];
  p.swing = null;
  p.kaida = {
    id, slot: slots[id], started: t, until: t + ability.durationMs,
    facing: p.facing, frame: 0, hits: new Set(), distance: 0,
  };
  const s = p.kaida;
  g.fx.push({ k: 'kaida_cast', id: p.id, slot: s.slot, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: p.facing, team: p.team });
  if (id === 'crescentCut') {
    const x = p.x + PLAYER.w / 2 + p.facing * ability.spawnForward;
    const y = p.y + PLAYER.h / 2;
    g.projectiles.push({
      id: g.nextProjectileId++, kind: 'crescent', ownerId: p.id, team: p.team,
      x, y, px: x, py: y, sx: x, sy: y, vx: p.facing * ability.speed, vy: 0,
      f: p.facing, angle: 0, born: t, lifeMs: ability.lifeMs, maxRange: ability.maxRange,
      w: ability.w, h: ability.h, damageMin: ability.damageMin, damageMax: ability.damageMax,
      damageMul: cfg.abilityDamageMul,
      knockbackX: ability.knockbackX, knockbackY: ability.knockbackY, rotationSpeed: 0,
    });
  } else if (id === 'deflect') {
    s.parryUntil = t + ability.parryMs;
  } else if (id === 'windStep' || id === 'silentHorizon') {
    s.limit = ability.range;
  } else if (id === 'fallingStar') {
    s.startY = p.y;
    p.vy = p.onGround ? ability.groundJumpVelocity : Math.min(p.vy, ability.airJumpVelocity);
    p.onGround = false;
  }
  return true;
}

function hit(g, p, target, t, min, max, kx, ky, id) {
  if (target.dead || !g.isEnemy(p, target)) return;
  const amount = Math.round(g.rollDamage(min, max) * cfg.abilityDamageMul);
  g.damage(target, p, amount, kx, ky, t, { cause: id, abilityId: id });
}

export function parryKaida(g, target, source, t, meta) {
  const s = target.kaida;
  const ability = cfg.deflect;
  if (!s || s.id !== 'deflect' || t >= s.parryUntil || t < target.stunnedUntil || t < target.pulledUntil || t < target.uppercutLaunchUntil || !g.isEnemy(target, source)) return false;
  const cause = meta.cause ?? meta.abilityId;
  if (!ability.blockableCauses.includes(cause)) return false;
  const fromBehind = meta.incomingX === undefined
    ? (source.x - target.x) * s.facing < -PLAYER.w
    : meta.incomingX * s.facing > 0;
  if (fromBehind) return false;
  s.parryUntil = 0;
  s.frame = 2;
  s.until = t + ability.recoveryMs;
  s.success = true;
  g.fx.push({ k: 'kaida_deflect', id: target.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h / 2, f: s.facing, team: target.team });
  meta.reflect?.(target);
  if (Math.hypot(source.x - target.x, source.y - target.y) < ability.counterRange) {
    g.stun(source, ability.stunMs, t, { source: target, cause: 'deflect' });
    hit(g, target, source, t, ability.damageMin, ability.damageMax, s.facing * ability.knockbackX, ability.knockbackY, 'deflect');
  }
  return true;
}

export function updateKaida(g, p, t, after = false) {
  const s = p.kaida;
  if (!s) return;
  const ability = cfg[s.id];
  if (p.dead || t < p.stunnedUntil || t < p.pulledUntil || t < p.uppercutLaunchUntil) {
    if (s.id === 'silentHorizon' && t - s.started < ability.prepareMs) {
      p.cd.a5 = Math.min(p.cd.a5, t + ability.interruptedCooldownMs);
    }
    p.kaida = null;
    p.dashUntil = 0;
    return;
  }
  const age = t - s.started;
  if (t >= s.until) {
    p.kaida = null;
    p.dashUntil = 0;
    return;
  }
  if (!after) {
    s.prev = { x: p.x, y: p.y };
    p.facing = s.facing;
    if (s.id === 'crescentCut') {
      s.frame = Math.min(2, Math.floor(age / ability.frameMs));
      return;
    }
    if (s.id === 'deflect') {
      s.frame = s.success ? 2 : age < ability.windupMs ? 0 : age < ability.parryMs ? 1 : 3;
      p.vx = 0;
      p.dashUntil = t + cfg.actionLockMs;
      return;
    }
    if (s.id === 'silentHorizon' && age < ability.prepareMs) {
      s.frame = age < ability.preparePoseMs ? 0 : 1;
      p.vx = 0;
      p.dashUntil = t + cfg.actionLockMs;
      return;
    }
    if (s.id === 'silentHorizon' && !s.released) {
      s.released = true;
      g.fx.push({ k: 'kaida_horizon', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, f: s.facing, team: p.team });
    }
    if (s.id === 'fallingStar') {
      s.frame = s.landed ? 3 : age < ability.anticipationMs ? 0 : age < ability.windupMs ? 1 : 2;
      if (s.landed) { p.vx = 0; return; }
      if (age >= ability.windupMs) {
        p.vx = s.facing * ability.speed;
        p.vy = ability.fallSpeed;
        p.dashUntil = t + cfg.actionLockMs;
      }
      return;
    }
    if (s.done) {
      p.vx = 0;
      s.frame = s.id === 'windStep' ? 2 : 4;
      return;
    }
    s.frame = s.id === 'windStep'
      ? (age < ability.windupMs ? 0 : 1)
      : (age < ability.prepareMs + ability.releasePoseMs ? 2 : 3);
    p.vx = s.facing * Math.min(ability.speed, s.limit - s.distance);
    if (s.id === 'windStep' && p.onGround) {
      const pl = g.platformAtFeet(p);
      if (pl) p.vx = Math.max(pl.x - p.x, Math.min(pl.x + pl.w - PLAYER.w - p.x, p.vx));
    }
    p.dashUntil = t + cfg.actionLockMs;
    return;
  }
  if (['crescentCut', 'deflect'].includes(s.id) || (s.id === 'silentHorizon' && age < ability.prepareMs) || s.done) return;
  const sweep = {
    x: Math.min(s.prev.x, p.x) - cfg.sweepPadding,
    y: Math.min(s.prev.y, p.y),
    w: Math.abs(p.x - s.prev.x) + PLAYER.w + cfg.sweepPadding * 2,
    h: Math.abs(p.y - s.prev.y) + PLAYER.h,
  };
  const dive = s.id === 'fallingStar';
  if (!dive || (age >= ability.windupMs && !s.landed)) {
    for (const o of g.players.values()) {
      if (s.hits.has(o.id) || !g.isEnemy(p, o) || o.dead || !overlaps(sweep, box(o))) continue;
      if (s.id === 'windStep' && s.hits.size) break;
      s.hits.add(o.id);
      const bonus = dive ? Math.floor(Math.max(0, p.y - s.startY) / ability.fallBonusPerPx) : 0;
      hit(g, p, o, t, ability.damageMin + bonus, ability.damageMax + bonus, s.facing * ability.knockbackX, ability.knockbackY, s.id);
    }
  }
  if (dive) {
    if (p.onGround && age >= ability.windupMs && !s.landed) {
      s.landed = true;
      s.frame = 3;
      s.until = t + ability.recoveryMs;
      p.vx = 0;
      const bonus = Math.floor(Math.max(0, p.y - s.startY) / ability.fallBonusPerPx);
      for (const o of g.players.values()) {
        if (!s.hits.has(o.id) && Math.hypot(o.x - p.x, o.y - p.y) < ability.landingRadius) {
          hit(g, p, o, t, ability.landingDamageMin + bonus, ability.landingDamageMax + bonus, s.facing * ability.landingKnockbackX, ability.landingKnockbackY, s.id);
        }
      }
      g.fx.push({ k: 'kaida_impact', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h, f: s.facing, team: p.team });
    }
  } else {
    s.distance += Math.abs(p.x - s.prev.x);
    if (s.distance >= s.limit || p.x === s.prev.x || p.x <= 0 || p.x >= g.world.w - PLAYER.w) {
      s.done = true;
      s.until = t + cfg.dashRecoveryMs;
      p.vx = 0;
      p.dashUntil = 0;
    }
  }
}
