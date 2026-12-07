import { ABILITY_TUNING, PLAYER, platformSurfaceY } from '../shared/constants.js';
import { clamp, lerp, overlaps, randInt, round, FULL_CHARGE_FRAC } from './combat-utils.js';
import { useLegacyAbility } from './legacy-abilities.js';

export function useCleo(g, p, id, t) {
  const cfg = ABILITY_TUNING[id];
  switch (id) {
    case 'blink':
      g.clearStun(p);
      return blink(g, p, cfg);

    case 'powerShield':
      p.shieldCharges = cfg.charges;
      p.shieldSetBlocks = 0;
      p.shieldUntil = t + cfg.durationMs;
      g.fx.push({ k: 'power_shield', id: p.id, x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2, team: p.team, c: p.shieldCharges });
      return { charges: p.shieldCharges };

    case 'sandBlast':
      sandBlast(g, p, cfg, t);
      return true;

    case 'chargedUppercut':
      chargedUppercut(g, p, cfg, t);
      return true;

    default:
      return useLegacyAbility(g, p, id, t);
  }
}

export function blink(g, p, cfg) {
  p.knockback = null;
  const fromX = p.x;
  const fromY = p.y;
  const stoodOnGround = p.onGround && g.platformAtFeet(p)?.ground;
  const wantedX = p.x + p.facing * cfg.distance;
  const resolved = resolveBlinkX(g, p, clamp(wantedX, 0, g.world.w - PLAYER.w), p.facing);
  p.x = resolved.x;
  if (stoodOnGround) {
    const feet = p.y + PLAYER.h;
    let raisedSurface = feet;
    for (const platform of g.layout.platforms) {
      if (!platform.ground || !g.overlapsPlatformX(p, platform)) continue;
      const surfaceY = platformSurfaceY(platform, p.x + PLAYER.w / 2);
      raisedSurface = Math.min(raisedSurface, surfaceY);
    }
    if (raisedSurface < feet) {
      p.y = raisedSurface - PLAYER.h;
      p.vy = 0;
    }
  }
  p.vx = 0;
  p.history.length = 0;

  g.fx.push({
    k: 'blink',
    id: p.id,
    x: fromX + PLAYER.w / 2,
    y: fromY + PLAYER.h / 2,
    tx: p.x + PLAYER.w / 2,
    ty: p.y + PLAYER.h / 2,
    f: p.facing,
    team: p.team,
  });
  return {
    hpBefore: p.hp,
    fromX: round(fromX),
    toX: round(p.x),
    distance: round(Math.abs(p.x - fromX)),
    throughPlayer: resolved.throughPlayer,
    clamped: resolved.clamped,
  };
}

export function resolveBlinkX(g, p, x, facing) {
  const gap = 0.5;
  const requested = x;
  let throughPlayer = false;

  for (let guard = 0; guard < g.players.size; guard++) {
    const blocker = g.playerOverlappingAt(p, x, p.y);
    if (!blocker) return { x, throughPlayer, clamped: x !== requested };

    throughPlayer = true;
    const nextX = facing > 0 ? blocker.x + PLAYER.w + gap : blocker.x - PLAYER.w - gap;
    const clamped = clamp(nextX, 0, g.world.w - PLAYER.w);
    if (clamped === x) return { x: clamped, throughPlayer, clamped: clamped !== requested };
    x = clamped;
  }
  return { x, throughPlayer, clamped: x !== requested };
}

export function sandBlast(g, p, cfg, t) {
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.55;
  g.fx.push({
    k: 'sand_blast',
    id: p.id,
    x: cx,
    y: cy,
    f: p.facing,
    team: p.team,
    r: cfg.range,
    nh: cfg.nearHalfHeight,
    fh: cfg.farHalfHeight,
  });

  const target = findSandBlastTarget(g, p, cfg, cx, cy);
  if (!target) return;

  const meta = { cause: 'sandBlast', abilityId: 'sandBlast' };
  if (g.negateIncomingAttack(target, p, t, meta)) return;

  const dmg = randInt(cfg.damageMin, cfg.damageMax);
  g.stun(target, cfg.stunMs, t, { source: p, cause: 'sandBlast' });
  g.damage(target, p, dmg, p.facing * cfg.knockbackX, cfg.knockbackY, t, meta);
  g.fx.push({ k: 'stun', id: target.id, x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h * 0.18 });
}

/** Only the nearest enemy in the uppercut's hitbox is launched. */
export function chargedUppercut(g, p, cfg, t) {
  const box = uppercutBox(p, cfg);
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.46;
  g.fx.push({
    k: 'charged_uppercut',
    id: p.id,
    x: cx,
    y: cy,
    f: p.facing,
    team: p.team,
    bx: round(box.x),
    by: round(box.y),
    bw: round(box.w),
    bh: round(box.h),
  });

  let target = null;
  let bestDist = Infinity;
  for (const o of g.players.values()) {
    if (!g.isEnemy(p, o) || o.dead) continue;
    if (!overlaps(box, { x: o.x, y: o.y, w: PLAYER.w, h: PLAYER.h })) continue;
    const distance = Math.abs(o.x + PLAYER.w / 2 - cx);
    if (distance < bestDist) {
      target = o;
      bestDist = distance;
    }
  }
  if (!target) return;

  const meta = { cause: 'chargedUppercut', abilityId: 'chargedUppercut' };
  if (g.negateIncomingAttack(target, p, t, meta)) return;

  // rng i tester kan medvetet vara exakt 1; clampen haller det dokumenterade
  // skadespannet aven da (Math.random() ar annars alltid mindre an 1).
  const damage = Math.min(cfg.damageMax, g.rollDamage(cfg.damageMin, cfg.damageMax));
  g.damage(target, p, damage, 0, cfg.launchVelocity, t, meta);
  if (!target.dead) {
    target.uppercutLaunchUntil = t + cfg.launchWindowMs;
    target.uppercutLaunchedBy = p.id;
    // Offret ar hjalplost under hela flygturen - inga kvarvarande rusningar,
    // kanaler eller redan startade slag far fortsatta i luften.
    target.dashUntil = 0;
    target.chargeUntil = 0;
    target.chargeHits = null;
    target.chargeType = null;
    target.channel = null;
    target.swing = null;
    target.swingUntil = 0;
  }
}

export function findSandBlastTarget(g, p, cfg, cx, cy) {
  let target = null;
  let best = Infinity;

  for (const o of g.players.values()) {
    if (!g.isEnemy(p, o) || o.dead) continue;
    const ox = o.x + PLAYER.w / 2;
    const oy = o.y + PLAYER.h / 2;
    if (!inSandCone(ox, oy, cx, cy, p.facing, cfg)) continue;

    const d = Math.abs(ox - cx);
    if (d < best) {
      best = d;
      target = o;
    }
  }
  return target;
}

export function startSunFire(g, p, slot, t) {
  if (p.channel?.id === 'sunFire') return false;
  const cfg = ABILITY_TUNING.sunFire;
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.4 + cfg.channelUp;
  p.channel = { id: 'sunFire', slot, started: t };
  g.fx.push({ k: 'sun_fire_channel', id: p.id, x: cx + p.facing * cfg.channelForward, y: cy, f: p.facing, team: p.team });
  return true;
}

export function releaseSunFire(g, p, channel, t) {
  const cfg = ABILITY_TUNING.sunFire;
  const strength = clamp((t - channel.started) / cfg.channelMaxMs, 0, 1);
  const cx = p.x + PLAYER.w / 2;
  const cy = p.y + PLAYER.h * 0.4 + cfg.channelUp;
  const dx = p.facing;
  const dy = 0;
  const speed = lerp(cfg.speedMin, cfg.speedMax, strength);
  const w = lerp(cfg.wMin, cfg.wMax, strength);
  const h = lerp(cfg.hMin, cfg.hMax, strength);
  const damage = Math.round(lerp(cfg.damageMin, cfg.damageMax, strength));
  const knockbackX = lerp(cfg.knockbackXMin, cfg.knockbackXMax, strength);
  const spawnX = cx + dx * cfg.spawnForward;

  g.projectiles.push({
    id: g.nextProjectileId++,
    kind: 'sun_fire',
    ownerId: p.id,
    team: p.team,
    x: spawnX,
    y: cy,
    sx: spawnX,
    sy: cy,
    px: cx,
    py: cy,
    vx: dx * speed,
    vy: dy * speed,
    f: Math.sign(dx) || p.facing,
    born: t,
    angle: 0,
    strength,
    w,
    h,
    lifeMs: cfg.lifeMs,
    maxRange: lerp(cfg.maxRangeMin, cfg.maxRangeMax, strength),
    damageMin: damage,
    damageMax: damage,
    knockbackX,
    knockbackY: cfg.knockbackY,
    rotationSpeed: cfg.rotationSpeed,
  });
  g.fx.push({ k: 'sun_fire_release', id: p.id, x: cx, y: cy, f: Math.sign(dx) || p.facing, team: p.team, s: strength });
  g.stat('ability_release', {
    player: g.playerRef(p),
    abilityId: 'sunFire',
    chargeMs: Math.max(0, t - channel.started),
    strength: round(strength),
    fullCharge: strength >= FULL_CHARGE_FRAC,
  });
}

/** First platform underside crossed while an uppercut victim travels up. */
export function uppercutPlatformHit(g, p, prevTop) {
  let hit = null;
  for (const pl of g.layout.platforms) {
    if (pl.ground || !g.overlapsPlatformX(p, pl)) continue;
    const underside = pl.y + pl.h;
    if (prevTop >= underside && p.y <= underside && (!hit || underside > hit.y + hit.h)) hit = pl;
  }
  return hit;
}

export function hasPowerShield(g, p, t) {
  expirePowerShield(g, p, t);
  return p.shieldCharges > 0;
}

export function expirePowerShield(g, p, t) {
  if (p.shieldCharges <= 0 || t < p.shieldUntil) return;
  p.shieldCharges = 0;
  p.shieldSetBlocks = 0;
  p.shieldUntil = 0;
}

function uppercutBox(p, cfg) {
  const cx = p.x + PLAYER.w / 2;
  const front = cx + p.facing * cfg.reach;
  const back = cx - p.facing * (PLAYER.w / 2);
  return {
    x: Math.min(front, back),
    y: p.y + (PLAYER.h - cfg.hitH) / 2,
    w: Math.abs(front - back),
    h: cfg.hitH,
  };
}

function inSandCone(x, y, cx, cy, facing, cfg) {
  const forward = (x - cx) * facing;
  if (forward < 0 || forward > cfg.range) return false;
  const k = forward / cfg.range;
  const halfH = cfg.nearHalfHeight + (cfg.farHalfHeight - cfg.nearHalfHeight) * k;
  return Math.abs(y - cy) <= halfH;
}
