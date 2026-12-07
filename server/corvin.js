import { ABILITIES, ABILITY_TUNING, COMBO, MELEE, PLAYER, platformSurfaceY } from '../shared/constants.js';
import { round, LONG_RANGE_FRAC } from './combat-utils.js';

const cfg = ABILITY_TUNING.corvin;
const ultimate = cfg.constellationBreak;
const slots = Object.fromEntries(Object.entries(ABILITIES.corvin).map(([slot, ability]) => [ability.id, slot]));
const center = p => ({ x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isShot = id => id === 'basicBolt' || id === 'quickBolt' || id === 'threadingShot';
const deployed = b => b.state !== 'loaded';

function makeBolts(g, owner, type, count, offset = 0) {
  return Array.from({ length: count }, (_, i) => ({
    id: g.nextBoltId++, ownerId: owner.id, type, slot: offset + i, state: 'loaded',
  }));
}

export function fillChamber(g, p) {
  p.corvin = {
    bolts: makeBolts(g, p, 'physical', cfg.physicalBolts), cast: null, ultUntil: 0,
    breaking: null, pose: null, poseUntil: 0, stepSeq: 0,
  };
}

export function clearPlayer(g, p) {
  // Detach other owners' ammunition before the carrier disappears or respawns.
  for (const other of g.players.values()) {
    other.viperSlows?.delete(p.id);
    for (const b of other.corvin?.bolts ?? []) {
      if (b.carrierId === p.id) {
        Object.assign(b, center(p), { carrierId: 0 });
        groundBolt(g, b);
      }
    }
  }
  if (p.corvin) {
    g.fx = g.fx.filter(fx => fx.id !== p.id || !fx.k.startsWith('corvin_'));
    p.corvin = null;
  }
  p.viperSlows?.clear();
}

export function slowUntil(p) {
  return p.viperSlows?.size ? Math.max(...p.viperSlows.values()) : 0;
}

function effect(g, p, k, abilityId, extra = {}) {
  g.fx.push({ k, id: p.id, team: p.team, abilityId, ...center(p), f: p.facing, ...extra });
}

function lodgedBolts(s) {
  return s.bolts.filter(b => b.state === 'lodged');
}

function canRecall(s) {
  return !s.ultUntil && !s.breaking && !s.bolts.some(b => b.state === 'returning') && s.bolts.some(b => b.state === 'lodged');
}

function boltPosition(g, b) {
  const carrier = g.players.get(b.carrierId);
  return carrier && !carrier.dead ? center(carrier) : b;
}

function findAnchor(g, p) {
  const origin = center(p);
  let newest = null;
  for (const b of p.corvin.bolts) {
    if (b.state !== 'lodged' || distance(origin, boltPosition(g, b)) > cfg.boltstep.range) continue;
    if (!newest || b.lodgedAt > newest.lodgedAt || (b.lodgedAt === newest.lodgedAt && b.id > newest.id)) newest = b;
  }
  return newest;
}

// Search standing foot positions around the authoritative rune. The player's
// full body must fit, including clearance from other players and overheads.
function stepDestination(g, p, b) {
  if (!b || b.state !== 'lodged') return null;
  const at = boltPosition(g, b);
  if (distance(at, center(p)) > cfg.boltstep.range) return null;
  const r = cfg.boltstep.safeRadius;
  const carrier = g.players.get(b.carrierId);
  const start = carrier ? PLAYER.w : 0;
  let best = null, bestDistance = Infinity;
  for (const pl of g.layout.platforms) {
    if (pl.x > at.x + r || pl.x + pl.w < at.x - r || pl.y - (pl.archRise || 0) > at.y + r || pl.y < at.y - r) continue;
    for (let offset = start; offset <= r && offset <= bestDistance; offset++) {
      for (const side of carrier || offset === 0 ? [b.f] : [b.f, -b.f]) {
        const cx = at.x + side * offset;
        if (cx < pl.x || cx > pl.x + pl.w) continue;
        const feet = platformSurfaceY(pl, cx);
        const d = Math.hypot(offset, feet - at.y);
        if (d > r || d >= bestDistance) continue;
        const x = cx - PLAYER.w / 2, y = feet - PLAYER.h;
        if (x < 0 || x + PLAYER.w > g.world.w || y < 0 || feet > g.world.h || g.playerOverlappingAt(p, x, y)) continue;
        const blocked = g.layout.platforms.some(other => {
          if (other === pl || x + PLAYER.w <= other.x || x >= other.x + other.w) return false;
          const top = platformSurfaceY(other, cx);
          return y < top + other.h && feet > top;
        });
        if (!blocked) { best = { x, y }; bestDistance = d; }
      }
    }
  }
  return best;
}

// Liang-Barsky/slab intersection with the player's actual rectangle. The
// fraction orders several contacts within a single simulation tick.
function contactFraction(x, y, dx, dy, target, w = PLAYER.w, h = PLAYER.h) {
  let lo = 0, hi = 1;
  for (const [pos, delta, min, max] of [[x, dx, target.x, target.x + w], [y, dy, target.y, target.y + h]]) {
    if (delta === 0) {
      if (pos < min || pos > max) return null;
    } else {
      const a = (min - pos) / delta, b = (max - pos) / delta;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) return null;
    }
  }
  return lo;
}

function enemiesAlong(g, p, b, dx, dy) {
  const contacts = [];
  for (const target of g.players.values()) {
    if (target.dead || !g.isEnemy(p, target) || b.hits?.has(target.id)) continue;
    const fraction = contactFraction(b.x, b.y, dx, dy, target);
    if (fraction !== null) contacts.push({ target, fraction });
  }
  return contacts.sort((a, b) => a.fraction - b.fraction || a.target.id - b.target.id);
}

function platformContact(x, y, dx, dy, pl) {
  if (!pl.archRise) return contactFraction(x, y, dx, dy, pl, pl.w, pl.h);
  // For the arch, the segment can enter at a side, the parabolic top, or
  // the underside. Solve surfaceY(x + dx*t) - (y + dy*t) = 0 or -height.
  const u = (x - pl.x) / pl.w;
  const du = dx / pl.w;
  const a = 4 * pl.archRise * du * du;
  const b = 4 * pl.archRise * du * (2 * u - 1) - dy;
  const candidates = [0];
  if (dx) candidates.push((pl.x - x) / dx, (pl.x + pl.w - x) / dx);
  for (const offset of [0, pl.h]) {
    const c = pl.y - 4 * pl.archRise * u * (1 - u) + offset - y;
    if (!a) {
      if (b) candidates.push(-c / b);
      continue;
    }
    const disc = b * b - 4 * a * c;
    if (disc >= 0) candidates.push((-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a));
  }
  for (const fraction of candidates.sort((a, b) => a - b)) {
    if (fraction < 0 || fraction > 1) continue;
    const cx = x + dx * fraction, cy = y + dy * fraction;
    if (cx < pl.x - 1e-8 || cx > pl.x + pl.w + 1e-8) continue;
    const top = platformSurfaceY(pl, cx);
    if (cy >= top - 1e-8 && cy <= top + pl.h + 1e-8) return fraction;
  }
  return null;
}

function terrainDistance(g, x, y, facing, range) {
  const length = Math.min(range, facing > 0 ? g.world.w - x : x);
  let first = 1;
  for (const pl of g.layout.platforms) {
    if (pl.y - (pl.archRise || 0) > y || pl.y + pl.h < y) continue;
    const hit = platformContact(x, y, facing * length, 0, pl);
    if (hit !== null) first = Math.min(first, hit);
  }
  return first * length;
}

function groundBolt(g, b) {
  let groundY = g.world.h;
  for (const pl of g.layout.platforms) {
    if (b.x < pl.x || b.x > pl.x + pl.w) continue;
    const surface = platformSurfaceY(pl, b.x);
    if (surface >= b.y && surface < groundY) groundY = surface;
  }
  b.y = groundY;
}

function inMeleeRange(originX, originY, facing, target) {
  const front = originX + facing * MELEE.reach;
  const back = originX - facing * PLAYER.w / 2;
  const top = originY - MELEE.height / 2;
  return target.x < Math.max(front, back) && target.x + PLAYER.w > Math.min(front, back)
    && target.y < top + MELEE.height && target.y + PLAYER.h > top;
}

function reload(g, p, b, audible = true) {
  if (audible) effect(g, p, 'corvin_reload', b.returnKind || b.shot, { boltId: b.id });
  Object.assign(b, { state: 'loaded', carrierId: 0, returnKind: null, returnBaseDamage: undefined,
    warning: null, hits: null, targetX: undefined, targetY: undefined, reflected: null });
}

function lodge(g, p, b, t, carrier = null) {
  Object.assign(b, { state: 'lodged', carrierId: carrier?.id ?? 0, lodgedAt: t,
    autoAt: t + cfg.autoReturnMs, returnKind: null, warning: null, reflected: null });
  if (carrier) Object.assign(b, center(carrier));
  else groundBolt(g, b);
  effect(g, p, 'corvin_lodge', b.shot, { boltId: b.id, x: b.x, y: b.y, f: b.f });
}

function fire(g, p, b, id, facing, t) {
  const at = center(p);
  const range = terrainDistance(g, at.x, at.y, facing, cfg[id].range);
  Object.assign(b, at, {
    state: 'flying', shot: id, born: t, updatedAt: t, f: facing, originX: at.x, originY: at.y,
    endX: at.x + facing * range, carrierId: 0, hits: new Set(), warning: null, returnKind: null,
    comboEligible: id === 'basicBolt' && [...g.players.values()].some(target =>
      !target.dead && g.isEnemy(p, target) && inMeleeRange(at.x, at.y, facing, target)),
  });
  effect(g, p, 'corvin_fire', id, { boltId: b.id, f: facing, count: p.corvin.bolts.filter(b => !deployed(b)).length });
}

export function useBasicShot(g, p, t) {
  const b = p.corvin?.bolts.find(b => b.state === 'loaded');
  if (!b) return false;
  fire(g, p, b, 'basicBolt', p.facing, t);
  return true;
}

function basicShotCombo(g, p, target, b, t, amount, meta) {
  const close = b.comboEligible && inMeleeRange(b.originX, b.originY, b.f, target);
  if (!close) {
    if (b.comboEligible) g.breakCombo(p);
    return { amount, kx: b.f * cfg.basicBolt.knockbackX, ky: cfg.basicBolt.knockbackY, combo: null };
  }
  const combo = g.advanceCombo(p, 'm1', t);
  let kx = b.f * cfg.basicBolt.knockbackX, ky = cfg.basicBolt.knockbackY;
  if (combo) {
    const bonusMul = p.team === 'viking' ? COMBO.vikingBonusMul : 1;
    amount = Math.round(amount * (1 + (combo.finisherMul - 1) * bonusMul));
    if (combo.knockback) { kx = b.f * combo.knockback.x; ky = combo.knockback.y; }
    g.finisherEffects(p, target, combo, t);
  }
  const audio = g.meleeAudioMeta(p, 'm1', combo, t);
  Object.assign(meta, { meleeSlot: 'm1', comboId: combo?.id ?? null,
    comboName: combo?.name ?? null, comboStep: audio.comboStep, axeStep: audio.axeStep });
  return { amount, kx, ky, combo };
}

function advanceShot(g, p, b, t, elapsed) {
  const c = cfg[b.shot];
  const remaining = Math.abs(b.endX - b.x);
  const step = Math.min(remaining, elapsed * c.range / c.travelMs);
  const dx = step * b.f;
  for (const { target, fraction } of enemiesAlong(g, p, b, dx, 0)) {
    // At its damage cap a piercing bolt keeps flying, but a shield or
    // facing parry can still physically stop it before the endpoint.
    const x = b.x + dx * fraction;
    const range = Math.abs(x - b.originX);
    const meta = { cause: b.shot, abilityId: b.shot === 'basicBolt' ? null : b.shot, incomingX: b.f, range: round(range),
      longRange: range >= c.range * LONG_RANGE_FRAC, noKnockback: b.shot === 'threadingShot', knockbackMs: c.knockbackMs,
      reflect: defender => reflectBolt(g, b, defender, p, t, { x, y: b.y }, {
        cause: b.shot, damageMin: c.damageMin, damageMax: c.damageMax,
        speed: c.range / c.travelMs, knockbackX: c.knockbackX || 0, knockbackY: c.knockbackY || 0,
        noKnockback: b.shot === 'threadingShot', knockbackMs: c.knockbackMs, slowMs: c.slowMs,
        maxTargets: b.shot === 'threadingShot' ? c.maxTargets : 1,
      }) };
    const capped = b.shot === 'threadingShot' && b.hits.size >= c.maxTargets;
    let outcome;
    if (b.shot === 'basicBolt') {
      outcome = g.attackProtection(target, p, t, meta);
      if (!p.corvin) return;
      if (!outcome) {
        const hit = basicShotCombo(g, p, target, b, t, g.rollDamage(c.damageMin, c.damageMax), meta);
        outcome = g.damage(target, p, hit.amount, hit.kx, hit.ky, t, { ...meta, protectionChecked: true });
        if (hit.combo) {
          g.noteCombo(p, target, hit.combo, t, target.dead);
          if (target.dead) g.enrage(p, t);
        }
      } else if (b.comboEligible) g.breakCombo(p);
    } else outcome = capped ? g.attackProtection(target, p, t, meta) :
      g.damage(target, p, g.rollDamage(c.damageMin, c.damageMax), b.f * (c.knockbackX || 0), c.knockbackY || 0, t, meta);
    if (!p.corvin) return; // A close Deflect counter can kill the shooter.
    if (outcome === 'parried' && b.reflected) return;
    if (outcome === 'shielded' || outcome === 'parried' || outcome === 'protected') {
      b.x = x;
      lodge(g, p, b, t);
      return;
    }
    if (capped) continue;
    b.hits.add(target.id);
    if (b.shot === 'quickBolt' || b.shot === 'basicBolt') {
      b.x = x;
      if (b.shot === 'quickBolt' && !target.dead) {
        target.viperSlows ??= new Map();
        target.viperSlows.set(p.id, t + c.slowMs);
      }
      if (target.dead) Object.assign(b, center(target));
      lodge(g, p, b, t, target.dead ? null : target);
      return;
    }
  }
  b.x += dx;
  if (step === remaining) {
    b.x = b.endX;
    if (b.comboEligible) g.breakCombo(p);
    lodge(g, p, b, t);
  }
}

function reflectBolt(g, b, defender, source, t, at, attack) {
  // Ammunition still belongs to Corvin; combat credit belongs to the defender.
  const destination = center(source);
  Object.assign(b, at, { state: 'returning', returnKind: 'deflect', reflected: { ...attack, byId: defender.id },
    carrierId: 0, warning: null, updatedAt: t, hits: new Set(), pierced: 0,
    targetX: destination.x, targetY: destination.y,
    f: Math.sign(destination.x - at.x) || defender.facing });
}

function advanceReflected(g, p, b, t, elapsed) {
  const attack = b.reflected;
  const source = g.players.get(attack.byId);
  if (!source) { lodge(g, p, b, t); return; }
  const length = Math.hypot(b.targetX - b.x, b.targetY - b.y);
  const step = Math.min(length, attack.speed * elapsed);
  const dx = length ? (b.targetX - b.x) * step / length : 0;
  const dy = length ? (b.targetY - b.y) * step / length : 0;
  for (const { target, fraction } of enemiesAlong(g, source, b, dx, dy)) {
    const at = { x: b.x + dx * fraction, y: b.y + dy * fraction };
    const meta = { cause: attack.cause, abilityId: 'deflect', incomingX: dx,
      noKnockback: attack.noKnockback, knockbackMs: attack.knockbackMs, noCritOrBackstab: attack.noCritOrBackstab,
      reflect: defender => reflectBolt(g, b, defender, source, t, at, attack) };
    const protection = g.attackProtection(target, source, t, meta);
    if (!p.corvin || protection === 'parried') return;
    if (protection) { Object.assign(b, at); lodge(g, p, b, t); return; }
    const amount = Math.round(g.rollDamage(attack.damageMin, attack.damageMax) * (attack.pierceMul ?? 1) ** b.hits.size);
    g.damage(target, source, amount, Math.sign(dx) * attack.knockbackX, attack.knockbackY, t, { ...meta, protectionChecked: true });
    if (!p.corvin) return;
    b.hits.add(target.id);
    if (attack.slowMs && !target.dead) {
      target.viperSlows ??= new Map();
      target.viperSlows.set(source.id, t + attack.slowMs);
    }
    if (b.hits.size >= attack.maxTargets) {
      Object.assign(b, at);
      lodge(g, p, b, t, target.dead ? null : target);
      return;
    }
  }
  b.x += dx; b.y += dy;
  if (step === length) lodge(g, p, b, t);
}

function returnDamage(g, p, target, id, t, min, max, incomingX, multiplier = 1, b = null, at = b) {
  const amount = min === max ? min : g.rollDamage(min, max);
  const result = g.damage(target, p, Math.round(amount * multiplier), 0, 0, t, {
    cause: id, abilityId: id, noCritOrBackstab: true, noKnockback: true, incomingX,
    reflect: b ? defender => reflectBolt(g, b, defender, p, t, at, {
      cause: id, damageMin: Math.round(min * multiplier), damageMax: Math.round(max * multiplier),
      speed: cfg.returnSpeed / 1000, knockbackX: 0, knockbackY: 0, noKnockback: true, noCritOrBackstab: true,
      maxTargets: id === 'constellationBreak' ? Infinity : 1,
      pierceMul: id === 'constellationBreak' ? ultimate.pierceMul : 1,
    }) : undefined,
  });
  return result;
}

function startReturn(g, p, b, kind, t) {
  const carrier = g.players.get(b.carrierId);
  const at = boltPosition(g, b);
  const destination = center(p);
  Object.assign(b, { x: at.x, y: at.y, state: 'returning', returnKind: kind,
    carrierId: 0, warning: null, hits: new Set(), pierced: 0, reflected: null,
    returnBaseDamage: kind === 'constellationBreak' ? g.rollDamage(ultimate.damageMin, ultimate.damageMax) : undefined,
    updatedAt: t,
    targetX: kind === 'auto' ? undefined : destination.x,
    targetY: kind === 'auto' ? undefined : destination.y });
  if (kind === 'runeRecall' && carrier && !carrier.dead && g.isEnemy(p, carrier)) {
    b.hits.add(carrier.id);
    const amount = cfg.runeRecall.detachDamage;
    returnDamage(g, p, carrier, kind, t, amount, amount, -b.f, 1, b, at);
  }
}

function advanceReturn(g, p, b, t, elapsed) {
  // Commit the dangerous segment after the warning. Movement cannot bend it
  // into an untelegraphed attack; the final catch-up to a moving owner is safe.
  const damaging = b.returnKind !== 'auto';
  const owner = center(p);
  const to = damaging ? { x: b.targetX, y: b.targetY } : owner;
  const length = distance(to, b);
  const step = Math.min(length, cfg.returnSpeed * elapsed / 1000);
  const dx = length ? (to.x - b.x) * step / length : 0;
  const dy = length ? (to.y - b.y) * step / length : 0;
  if (damaging) {
    const id = b.returnKind, c = cfg[id];
    for (const {target, fraction} of enemiesAlong(g, p, b, dx, dy)) {
      b.hits.add(target.id);
      const falloff = id === 'constellationBreak' ? ultimate.pierceMul ** b.pierced : 1;
      const base = id === 'constellationBreak' ? b.returnBaseDamage : null;
      const at = { x: b.x + dx * fraction, y: b.y + dy * fraction };
      const result = returnDamage(g, p, target, id, t, base ?? c.damageMin, base ?? c.damageMax, Math.sign(dx), falloff, b, at);
      if (id === 'constellationBreak') b.pierced++;
      if (!p.corvin) return;
      if (result === 'parried' && b.reflected) return;
      if (result === 'parried') {
        b.x += dx * fraction; b.y += dy * fraction;
        lodge(g, p, b, t);
        return;
      }
    }
  }
  b.x += dx; b.y += dy;
  if (step === length) {
    if (damaging && distance(owner, to) > 0.001) {
      b.returnKind = 'auto';
      b.targetX = b.targetY = undefined;
    } else reload(g, p, b);
  }
}

export function canRecast(p, id, t) {
  return id === 'constellationBreak' && p.corvin?.ultUntil > t && t >= p.corvin.ultUntil - ultimate.durationMs + ultimate.recastMs;
}

export function actionsLocked(p, t) {
  const s = p.corvin;
  return !!s.cast || s.pose === 'ultimateActivate' && s.poseUntil > t || !!s.breaking && !s.breaking.released;
}

function startBreak(g, p, t) {
  const s = p.corvin;
  s.ultUntil = 0;
  s.cast = null;
  s.breaking = { at: t + ultimate.warningMs, released: false };
  s.pose = 'ultimateBreak'; s.poseUntil = s.breaking.at;
  for (const b of s.bolts.filter(deployed)) {
    if (!b.carrierId) groundBolt(g, b);
    Object.assign(b, { state: 'lodged', warning: 'constellationBreak', returnKind: null, lodgedAt: t, reflected: null });
  }
  effect(g, p, 'corvin_break', 'constellationBreak', { count: s.bolts.filter(deployed).length });
}

export function useCorvin(g, p, id, t) {
  const s = p.corvin;
  if (!Object.hasOwn(slots, id) || !s || p.dead || actionsLocked(p, t) || s.breaking || t < p.pulledUntil || t < p.stunnedUntil || t < p.uppercutLaunchUntil) return false;
  if (id === 'constellationBreak') {
    if (s.ultUntil) {
      if (!canRecast(p, id, t)) return false;
      startBreak(g, p, t);
      return 'recast';
    }
    for (const b of s.bolts) reload(g, p, b, false);
    s.bolts.push(...makeBolts(g, p, 'spectral', ultimate.spectralBolts, s.bolts.length));
    s.ultUntil = t + ultimate.durationMs;
    s.pose = 'ultimateActivate'; s.poseUntil = t + ultimate.activationMs;
    effect(g, p, 'corvin_cast', id, { count: s.bolts.length });
    return true;
  }
  if (isShot(id) && !s.bolts.some(b => b.state === 'loaded')) return false;
  if (id === 'runeRecall' && !canRecall(s)) return false;
  const anchor = id === 'boltstep' ? findAnchor(g, p) : null;
  if (id === 'boltstep' && !stepDestination(g, p, anchor)) return false;
  s.cast = { id, until: t + cfg[id].windupMs, anchorId: anchor?.id };
  if (id === 'runeRecall') for (const b of lodgedBolts(s)) b.warning = id;
  effect(g, p, 'corvin_cast', id, { count: id === 'runeRecall' ? lodgedBolts(s).length : 1 });
  if (s.cast.until <= t) releaseCast(g, p, t);
  return 'pending';
}

export function interrupt(g, p, t) {
  const s = p.corvin;
  if (!s?.cast) return;
  const slot = slots[s.cast.id], ability = ABILITIES.corvin[slot];
  const penalty = Math.round(ability.cooldown * cfg.interruptedCooldownFrac / cfg.cooldownQuantumMs) * cfg.cooldownQuantumMs;
  p.cd[slot] = t + Math.min(g.abilityCooldown(ability), penalty);
  for (const b of s.bolts) b.warning = null;
  s.cast = null;
}

function releaseCast(g, p, t) {
  const s = p.corvin, { id, anchorId } = s.cast;
  s.cast = null;
  const slot = slots[id];
  let bolt, dest;
  if (id === 'boltstep') {
    bolt = s.bolts.find(b => b.id === anchorId);
    dest = stepDestination(g, p, bolt);
    if (!dest) return;
  }
  if (id === 'runeRecall' && !canRecall(s)) {
    for (const b of s.bolts) b.warning = null;
    return;
  }
  p.cd[slot] = t + g.abilityCooldown(ABILITIES.corvin[slot]);
  g.noteAbilityUse(p, id, t, { slot });
  if (isShot(id)) {
    fire(g, p, s.bolts.find(b => b.state === 'loaded'), id, p.facing, t);
  } else if (id === 'runeRecall') {
    for (const b of lodgedBolts(s).filter(b => b.warning === id).sort((a, b) => a.slot - b.slot)) {
      if (!p.corvin) break;
      startReturn(g, p, b, id, t);
    }
  } else {
    const from = center(p), carrier = g.players.get(bolt.carrierId);
    Object.assign(p, dest);
    // The destination is a standing surface. Preserve upward momentum, but
    // let ordinary ground-following catch a descending arrival on an arch.
    p.onGround = p.vy >= 0;
    p.history.length = 0;
    g.recordHistory(p, t);
    s.stepSeq++;
    s.pose = 'boltstepIn'; s.poseUntil = t + cfg.boltstep.windupMs;
    effect(g, p, 'corvin_step', id, { fromX: from.x, fromY: from.y, boltId: bolt.id });
    reload(g, p, bolt);
    if (carrier && !carrier.dead && g.isEnemy(p, carrier)) {
      const amount = cfg.boltstep.detachDamage;
      returnDamage(g, p, carrier, id, t, amount, amount, -bolt.f, 1, bolt, center(carrier));
    }
  }
}

function updateOwner(g, p, t) {
  const s = p.corvin;
  if (s.cast && (t < p.stunnedUntil || t < p.pulledUntil || t < p.uppercutLaunchUntil)) interrupt(g, p, t);
  if (s.ultUntil && t >= s.ultUntil) startBreak(g, p, t);
  if (s.cast && t >= s.cast.until) releaseCast(g, p, t);
  if (!p.corvin) return;
  const breaking = s.breaking;
  if (breaking && !breaking.released && t >= breaking.at) {
    breaking.released = true;
    effect(g, p, 'corvin_break_release', 'constellationBreak');
    for (const b of s.bolts.filter(deployed)) startReturn(g, p, b, 'constellationBreak', t);
  }
  // Slot order remains deterministic if the world list or chamber is reordered.
  for (const b of [...s.bolts].sort((a, b) => a.slot - b.slot)) {
    if (!p.corvin) return;
    if (b.state === 'loaded') continue;
    const elapsed = Math.max(0, t - b.updatedAt);
    b.updatedAt = t;
    if (b.reflected) advanceReflected(g, p, b, t, elapsed);
    else if (b.state === 'flying') advanceShot(g, p, b, t, elapsed);
    else if (b.state === 'returning') advanceReturn(g, p, b, t, elapsed);
    else {
      const at = boltPosition(g, b);
      b.x = at.x; b.y = at.y;
      if (!b.warning && !breaking && t >= b.autoAt) startReturn(g, p, b, 'auto', t);
    }
  }
  if (p.corvin && breaking?.released && !s.bolts.some(b => b.state === 'returning')) {
    s.bolts = s.bolts.filter(b => b.type === 'physical');
    for (const b of s.bolts) reload(g, p, b, false);
    s.breaking = null;
  }
}

export function update(g, t) {
  for (const p of g.players.values()) {
    if (p.corvin && !p.dead) updateOwner(g, p, t);
    if (p.viperSlows) for (const [ownerId, until] of p.viperSlows) {
      if (t >= until) p.viperSlows.delete(ownerId);
    }
  }
}

export function playerSnapshot(g, p, t) {
  const s = p.corvin;
  const anchor = s && !s.breaking ? findAnchor(g, p) : null;
  return {
    chamber: (s?.bolts ?? []).slice().sort((a, b) => a.slot - b.slot).map(b => b.state),
    recallCount: s ? lodgedBolts(s).length : 0,
    recallReady: !!s && !actionsLocked(p, t) && canRecall(s) && t >= p.cd.a3 && t >= p.stunnedUntil && t >= p.pulledUntil && t >= p.uppercutLaunchUntil,
    anchorId: anchor?.id ?? 0, anchorSafe: !!anchor && !!stepDestination(g, p, anchor),
    ultMs: Math.max(0, Math.ceil((s?.ultUntil || 0) - t)), canBreak: !!canRecast(p, 'constellationBreak', t),
    cast: s?.cast?.id ?? (s?.poseUntil > t ? s.pose : null),
    castMs: Math.max(0, Math.ceil((s?.cast?.until ?? s?.poseUntil ?? 0) - t)), stepSeq: s?.stepSeq ?? 0,
  };
}

export function boltSnapshot(g) {
  const out = [];
  for (const p of g.players.values()) for (const b of p.corvin?.bolts ?? []) {
    if (!deployed(b)) continue;
    const at = boltPosition(g, b);
    const destination = b.state === 'returning' && b.returnKind !== 'auto'
      ? { x: b.targetX, y: b.targetY } : center(p);
    out.push({ id: b.id, ownerId: p.id, slot: b.slot, type: b.type, shot: b.shot, state: b.state,
      x: round(at.x), y: round(at.y), f: b.state === 'returning' ? Math.sign(destination.x - at.x) || b.f : b.f, carrierId: b.carrierId || 0,
      returnKind: b.returnKind, warning: b.warning,
      ...(b.reflected ? { deflectedById: b.reflected.byId } : {}),
      ...(b.state === 'returning' && b.returnKind !== 'auto' ? { targetX: round(b.targetX), targetY: round(b.targetY) } : {}) });
  }
  return out.sort((a, b) => a.id - b.id);
}

export function canBotBasicShot(g, p, target, t) {
  if (actionsLocked(p, t) || p.cd.m1 > t || !p.corvin.bolts.some(b => b.state === 'loaded')) return false;
  const at = center(p);
  const range = terrainDistance(g, at.x, at.y, p.facing, cfg.basicBolt.range);
  return contactFraction(at.x, at.y, p.facing * range, 0, target) !== null;
}

export function useBotAbility(g, p, t) {
  const s = p.corvin;
  p.nextBotAbilityAt = t + 250;
  if (actionsLocked(p, t) || s.breaking) return false;
  const enemies = [...g.players.values()].filter(target => g.isEnemy(p, target) && !target.dead);
  if (!enemies.length) return false;
  const here = center(p);
  const clearShot = terrainDistance(g, here.x, here.y, p.facing, cfg.threadingShot.range);
  const aligned = enemies.map(e => contactFraction(here.x, here.y, p.facing * clearShot, 0, e)).filter(v => v !== null);
  const anchors = lodgedBolts(s);
  const lines = anchors.filter(b => {
    const at = boltPosition(g, b);
    return enemies.some(e => contactFraction(at.x, at.y, here.x - at.x, here.y - at.y, e) !== null);
  }).length;
  const loaded = s.bolts.filter(b => !deployed(b)).length;
  const anchor = findAnchor(g, p), dest = anchor && stepDestination(g, p, anchor);
  const nearest = pos => Math.min(...enemies.map(e => distance(pos, e)));
  const defensive = dest && nearest(p) <= PLAYER.w * 4 && nearest(dest) > nearest(p) + PLAYER.w;
  const ready = slot => p.cd[slot] <= t;
  let slot;
  if (canRecast(p, 'constellationBreak', t) && (lines >= 3 || s.ultUntil - t < 900)) slot = 'a5';
  else if (defensive && ready('a4')) slot = 'a4';
  else if (ready('a3') && canRecall(s) && (lines || !loaded && Math.min(...anchors.map(b => b.autoAt)) > t + 2000)) slot = 'a3';
  else if (loaded && ready('a2') && aligned.length >= cfg.threadingShot.maxTargets) slot = 'a2';
  else if (loaded && ready('a1') && aligned.some(f => f * clearShot <= cfg.quickBolt.range)) slot = 'a1';
  else if (!s.ultUntil && ready('a5') && enemies.some(e => {
    if (distance(p, e) > cfg.threadingShot.range) return false;
    return !g.layout.platforms.some(pl => platformContact(here.x, here.y, e.x - p.x, e.y - p.y, pl) !== null);
  })) slot = 'a5';
  if (!slot) return false;
  g.action(p, slot);
  p.nextBotAbilityAt = t + Math.min(g.botAbilityDelay(), cfg.quickBolt.cooldown);
  return true;
}
