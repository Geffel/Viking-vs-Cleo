import { ABILITIES, ABILITY_TUNING, COMBO, MELEE, PERFORMANCE_TEST, PLAYER, platformSurfaceY } from '../shared/constants.js';
import * as Corvin from './corvin.js';
import { iceSpikeGroundCount } from './viking.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const shielded = (p, t) => p.dioraShieldUntil > t && p.dioraShieldHp > 0;
const critical = p => p.hp <= PLAYER.maxHp * 0.3;
const stop = p => { p.input.left = p.input.right = false; };
const move = (p, direction) => { p.input.left = direction < 0; p.input.right = direction > 0; };
const routes = new WeakMap();
const navigation = new WeakMap();
const skirmishes = new WeakMap();
const skirmishStyles = {
  cleo: { burstMs: 1000, retreatMs: 1600, retreatDistance: 260 },
  kaida: { burstMs: 1300, retreatMs: 1400, retreatDistance: 230 },
};

function retreating(p, target, t) {
  const style = skirmishStyles[p.team];
  if (!style || !target) { skirmishes.delete(p); return false; }
  let state = skirmishes.get(p);
  if (!state || state.life !== p.life || state.fighter !== p.team) {
    state = { life: p.life, fighter: p.team, damage: p.stats.damageDealt, burstUntil: 0, retreatUntil: 0 };
    skirmishes.set(p, state);
  }
  if (state.retreatUntil && t >= state.retreatUntil) {
    state.retreatUntil = state.burstUntil = 0;
    state.damage = p.stats.damageDealt;
  }
  const close = distance(p, target) < 220;
  // Begin the burst on confirmed close-range damage, not on a missed swing.
  // Later hits cannot extend it forever, and retreat damage cannot restart it.
  if (!state.burstUntil && !state.retreatUntil && close && p.stats.damageDealt > state.damage) state.burstUntil = t + style.burstMs;
  state.damage = p.stats.damageDealt;
  if (!state.retreatUntil && (state.burstUntil && t >= state.burstUntil || critical(p) && close)) {
    state.retreatUntil = t + style.retreatMs;
    state.burstUntil = 0;
  }
  return t < state.retreatUntil;
}

function scene(g, p, t) {
  const enemies = [], allies = [p];
  for (const other of g.players.values()) {
    if (other.dead || other.id === p.id) continue;
    (g.isEnemy(p, other) ? enemies : allies).push(other);
  }
  const vulnerable = enemies.filter(e => t >= e.invulnUntil);
  let target = null, best = Infinity;
  for (const enemy of vulnerable.length ? vulnerable : enemies) {
    // Finish wounded opponents, help the team's current focus, and avoid
    // constantly switching between two almost equally attractive targets.
    const focus = allies.some(a => a.id !== p.id && (a.botTargetId === enemy.id || enemy.lastHitBy === a.id && t - enemy.lastHitAt < 2000));
    const score = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y) * 1.8
      - (1 - enemy.hp / PLAYER.maxHp) * 180 - (focus ? 60 : 0)
      - (p.botTargetId === enemy.id ? 45 : 0);
    if (score < best) { best = score; target = enemy; }
  }
  const threats = who => enemies.filter(e => t >= e.invulnUntil && distance(e, who) < (e.corvin ? 480 : 200));
  const wounded = allies.filter(a => a.hp < PLAYER.maxHp)
    .sort((a, b) => a.hp - b.hp || threats(b).length - threats(a).length || distance(p, a) - distance(p, b));
  const nearest = vulnerable.reduce((best, e) => !best || distance(p, e) < distance(p, best) ? e : best, null);
  return { enemies, allies, target, nearest, threats, wounded, retreating: retreating(p, nearest ?? target, t) };
}

function cast(g, p, slot, t, target = null) {
  if (target && target.id !== p.id) {
    if (g.isEnemy(p, target)) p.dioraPreferredEnemyId = target.id;
    else p.dioraPreferredAllyId = target.id;
  }
  const id = ABILITIES[p.team][slot].id;
  const before = p.stats.abilityUses[id] ?? 0;
  g.action(p, slot, null, [p.id], target?.id === p.id);
  const used = (p.stats.abilityUses[id] ?? 0) > before;
  if (used) {
    p.nextBotAbilityAt = t + g.botAbilityDelay();
    if (p.channel?.id === 'sunFire') {
      const enemy = g.players.get(p.botTargetId);
      const cfg = ABILITY_TUNING.sunFire;
      // Release sooner to finish a weak target or when melee pressure rises.
      // Even a weak distant target needs enough charge for the ball to reach.
      const damage = enemy ? (enemy.hp - cfg.damageMin + cfg.damageSpread) / (cfg.damageMax - cfg.damageMin) : 1;
      const range = enemy ? (Math.abs(enemy.x - p.x) - cfg.maxRangeMin) / (cfg.maxRangeMax - cfg.maxRangeMin) : 1;
      p.botChannelReleaseAt = t + clamp(Math.max(damage, range) * cfg.channelMaxMs,
        PERFORMANCE_TEST.sunFireChargeMinMs, PERFORMANCE_TEST.sunFireChargeMaxMs);
    }
  }
  return used;
}

function incomingHealing(g, target) {
  const cfg = ABILITY_TUNING.diora;
  let amount = g.dioraPanaceaImpacts.filter(i => !i.hostile && i.targetId === target.id && i.targetLife === target.life).length * cfg.panaceaHeal;
  for (const source of g.players.values()) {
    const channel = source.dioraChannel;
    if (!source.dead && channel && !channel.hostile && channel.targetId === target.id) {
      amount += (cfg.panaceaOrbTimes.length - channel.nextOrb) * cfg.panaceaHeal;
    }
  }
  return amount;
}

const needsHealing = (g, p) => critical(p) || PLAYER.maxHp - p.hp - incomingHealing(g, p) >= 20;

function supportChoices(g, p, t, s) {
  const cfg = ABILITY_TUNING.diora;
  const choices = [];
  const add = (slot, score, target) => choices.push({ slot, score, target });
  const reachable = s.allies.filter(a => distance(p, a) <= cfg.allyLinkRange);
  const injured = s.wounded.filter(a => reachable.includes(a));
  // HP is the primary triage order, including Diora herself. A distant
  // casualty is still the movement goal while reachable allies get help.
  const patient = injured.find(a => needsHealing(g, a));
  if (patient) {
    const missing = PLAYER.maxHp - patient.hp;
    if (critical(patient) || missing - incomingHealing(g, patient) >= 20) add('a1', 140 + missing / 10, patient);
    if (missing - incomingHealing(g, patient) >= cfg.panaceaHeal * 2
      && !s.threats(p).some(e => distance(e, p) < 110)) add('a5', 95 + missing / 10, patient);
  }
  const endangered = reachable.filter(a => s.threats(a).length
    && (!shielded(a, t) || critical(a) && a.dioraShieldHp < cfg.barrierHp / 2))
    .sort((a, b) => a.hp - b.hp || s.threats(b).length - s.threats(a).length)[0];
  if (endangered) {
    add('a2', critical(endangered) ? 135 : 80, endangered);
    if (s.enemies.some(e => t >= e.invulnUntil && distance(endangered, e) <= cfg.ampouleRadius)) {
      add('a4', critical(endangered) ? 125 : 75, endangered);
    }
  }
  const attackers = reachable.filter(a => a.dioraBuffUntil <= t && a.team !== 'diora'
    && s.enemies.some(e => t >= e.invulnUntil && distance(a, e) <= (a.corvin ? 800 : 450)))
    .sort((a, b) => (b.corvin ? 1 : 0) - (a.corvin ? 1 : 0) || b.hp - a.hp);
  if (attackers[0]) add('a3', 60, attackers[0]);
  // With no ally to link, Diora can defend herself and fight in FFA/solo.
  if (s.allies.length === 1 && s.target && t >= s.target.invulnUntil && distance(p, s.target) <= cfg.linkRange) {
    if (distance(p, s.target) <= cfg.ampouleRadius) add('a4', 55, s.target);
    if (!patient && !s.threats(p).some(e => distance(e, p) < 110)) add('a5', 40, s.target);
    if (p.dioraBuffUntil <= t) add('a3', 45, p);
  }
  return choices;
}

function attackChoices(g, p, t, s) {
  const e = s.target;
  if (!e) return [];
  const dx = Math.abs(e.x - p.x), dy = Math.abs(e.y - p.y), d = distance(p, e);
  const choices = [];
  const add = (id, score, condition) => {
    const entry = Object.entries(ABILITIES[p.team] ?? {}).find(([, a]) => a.id === id);
    if (entry && condition) choices.push({ slot: entry[0], score });
  };
  const aligned = dy < PLAYER.h * 0.7;
  const attacking = s.threats(p).some(enemy => enemy.swing || enemy.channel || enemy.chargeUntil > t || enemy.corvin?.cast);
  add('powerShield', 120, !p.shieldCharges && (d < 350 || attacking));
  const projectile = incomingProjectile(g, p);
  add('deflect', 130, attacking && d < ABILITY_TUNING.kaida.deflect.counterRange || !!projectile);
  if (projectile && p.team === 'kaida') choices.at(-1).facing = -Math.sign(projectile.vx);
  if (s.retreating) {
    const threat = s.nearest ?? e;
    const direction = -Math.sign(threat.x - p.x || p.facing);
    const close = distance(p, threat) < skirmishStyles[p.team].retreatDistance;
    add('blink', 125, close && safeTravel(g, p, direction, ABILITY_TUNING.blink.distance));
    add('windStep', 120, close && safeTravel(g, p, direction, ABILITY_TUNING.kaida.windStep.range));
    for (const choice of choices) if (['blink', 'windStep'].includes(ABILITIES[p.team][choice.slot].id)) choice.facing = direction;
    return choices;
  }
  if (t < e.invulnUntil) return choices;
  add('chargedUppercut', 100, aligned && dx < ABILITY_TUNING.chargedUppercut.reach + PLAYER.w / 2);
  add('sandBlast', 95, dx <= ABILITY_TUNING.sandBlast.range && dy < 45 && e.stunnedUntil <= t);
  add('axeThrow', 85, aligned && dx <= ABILITY_TUNING.axeThrow.maxRange);
  add('lasso', 90, aligned && dx > 100 && dx <= ABILITY_TUNING.lasso.maxRange && e.pulledUntil <= t && e.stunnedUntil <= t);
  add('shieldCharge', 80, aligned && dx > 75 && dx <= ABILITY_TUNING.shieldCharge.range && p.onGround && safeTravel(g, p, Math.sign(e.x - p.x), dx));
  add('mushrooms', 110, d < 380 && p.hp > PLAYER.maxHp * 0.55 && p.berserkUntil <= t);
  const ice = ABILITY_TUNING.iceSpikes;
  add('iceSpikes', 88, p.onGround && e.y >= p.y - ice.hitHeight && e.y <= p.y + ice.groundTolerance
    && dx <= ice.range && iceSpikeGroundCount(g, p.x + PLAYER.w / 2, p.y + PLAYER.h, p.facing, ice) * ice.range / ice.count >= dx);
  add('sunFire', 65, aligned && dx > 110 && dx <= ABILITY_TUNING.sunFire.maxRangeMax);
  add('crescentCut', 85, aligned && dx <= ABILITY_TUNING.kaida.crescentCut.maxRange);
  add('windStep', 80, aligned && dx > 65 && dx <= ABILITY_TUNING.kaida.windStep.range && safeTravel(g, p, p.facing, ABILITY_TUNING.kaida.windStep.range));
  add('fallingStar', 82, e.y >= p.y - 20 && e.y - p.y < 300 && dx < 145 && (!p.onGround || dx > 65));
  add('silentHorizon', 75, aligned && dx > 150 && dx <= ABILITY_TUNING.kaida.silentHorizon.range && !attacking
    && safeTravel(g, p, p.facing, ABILITY_TUNING.kaida.silentHorizon.range));
  const escape = critical(p) && s.threats(p).some(enemy => distance(enemy, p) < 100);
  const direction = escape ? -Math.sign(e.x - p.x || p.facing) : Math.sign(e.x - p.x || p.facing);
  add('blink', escape ? 125 : 50, (escape || aligned && dx > 340 && dx < 700)
    && safeTravel(g, p, direction, ABILITY_TUNING.blink.distance));
  if (escape) for (const choice of choices) if (ABILITIES[p.team][choice.slot].id === 'blink') choice.facing = direction;
  return choices;
}

export function useBotAbility(g, p, t, s = scene(g, p, t)) {
  if (p.dead || p.channel || p.dioraChannel || p.kaida || t < p.chargeUntil || t < p.dashUntil) return false;
  if (p.corvin) return Corvin.useBotAbility(g, p, t);
  const choices = p.team === 'diora' ? supportChoices(g, p, t, s) : attackChoices(g, p, t, s);
  for (const choice of choices.sort((a, b) => b.score - a.score)) {
    if (t < p.cd[choice.slot]) continue;
    if (choice.facing) p.facing = choice.facing;
    if (cast(g, p, choice.slot, t, choice.target)) return true;
  }
  p.nextBotAbilityAt = t + 150;
  return false;
}

function incomingProjectile(g, p) {
  return g.projectiles.find(pr => {
    if (!g.canHit(pr.ownerId, pr.team, p) || Math.abs(pr.y - p.y - PLAYER.h / 2) > PLAYER.h) return false;
    const dx = p.x + PLAYER.w / 2 - pr.x;
    return dx * pr.vx > 0 && Math.abs(dx) < Math.abs(pr.vx) * 12;
  });
}

function safeTravel(g, p, direction, length) {
  const x = p.x + direction * length;
  if (x < 15 || x + PLAYER.w > g.world.w - 15) return false;
  const feet = p.y + PLAYER.h;
  return g.layout.platforms.some(pl => x + PLAYER.w > pl.x && x < pl.x + pl.w
    && platformSurfaceY(pl, x + PLAYER.w / 2) >= feet - 20
    && platformSurfaceY(pl, x + PLAYER.w / 2) < feet + 220);
}

// Cache platform routes per layout; no path search for every bot on every tick.
function platformRoute(g, start, end) {
  let cache = routes.get(g.layout);
  if (!cache) { cache = new Map(); routes.set(g.layout, cache); }
  const platforms = g.layout.platforms;
  const key = `${platforms.indexOf(start)}:${platforms.indexOf(end)}`;
  if (cache.has(key)) return cache.get(key);
  const queue = [[start]], visited = new Set([start]);
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i], from = path.at(-1);
    if (from === end) { cache.set(key, path[1] ?? end); return path[1] ?? end; }
    for (const to of platforms) {
      if (visited.has(to)) continue;
      const x = clamp(to.x + to.w / 2 - PLAYER.w / 2, from.x + 12, from.x + from.w - PLAYER.w - 12);
      const tx = clamp(x, to.x + 12, to.x + to.w - PLAYER.w - 12);
      const dy = platformSurfaceY(to, tx + PLAYER.w / 2) - platformSurfaceY(from, x + PLAYER.w / 2);
      const discriminant = PLAYER.jumpVel ** 2 + 2 * PLAYER.gravity * dy;
      if (discriminant < 25) continue;
      const ticks = (-PLAYER.jumpVel + Math.sqrt(discriminant)) / PLAYER.gravity;
      if (Math.abs(tx - x) > ticks * PLAYER.maxSpeed - 40) continue;
      visited.add(to); queue.push([...path, to]);
    }
  }
  cache.set(key, null);
  return null;
}

function navigate(g, p, goal, desiredDistance, t) {
  if (!goal) { stop(p); return; }
  const flight = navigation.get(p);
  if (flight && flight.life === p.life && !p.onGround) {
    // Keep aiming for the stepping stone during the whole jump, rather than
    // reverting to the final target and flying past an intermediate ledge.
    const dx = flight.x - p.x;
    const braking = p.vx ** 2 / (2 * PLAYER.airAccel * PLAYER.reverseAccelMul);
    const dir = Math.abs(dx) < 8 || Math.sign(dx) === Math.sign(p.vx) && Math.abs(dx) < braking + 8
      ? Math.abs(p.vx) > 0.4 ? -Math.sign(p.vx) : 0 : Math.sign(dx);
    move(p, dir);
    return;
  }
  navigation.delete(p);
  let dx = goal.x - p.x;
  let dir = Math.abs(dx) > desiredDistance ? Math.sign(dx) : 0;
  const from = g.platformAtFeet(p), to = g.platformAtFeet(goal);
  const next = from && to && from !== to && platformRoute(g, from, to);
  if (next) {
    // Land near the approaching edge. Aiming at the far end of a broad
    // platform can put the takeoff point beyond the current ledge.
    const landingX = clamp(p.x, next.x + 12, next.x + next.w - PLAYER.w - 12);
    dx = landingX - p.x;
    dir = Math.abs(dx) > 12 ? Math.sign(dx) : 0;
    const dy = platformSurfaceY(next, landingX + PLAYER.w / 2) - (p.y + PLAYER.h);
    const disc = PLAYER.jumpVel ** 2 + 2 * PLAYER.gravity * dy;
    const reach = disc > 0 ? PLAYER.maxSpeed * (-PLAYER.jumpVel + Math.sqrt(disc)) / PLAYER.gravity - 40 : 0;
    if (p.onGround && dy > 1 && Math.abs(dx) < 12) {
      g.action(p, 'drop');
      if (!p.onGround) navigation.set(p, { x: landingX, life: p.life });
    } else if (p.onGround && Math.abs(dx) < reach) {
      if (t < p.nextJumpAt) dir = Math.abs(p.vx) > 0.4 ? -Math.sign(p.vx) : 0;
      else {
        g.action(p, 'jump');
        if (!p.onGround) navigation.set(p, { x: landingX, life: p.life });
      }
    }
  } else if (goal.y < p.y - PLAYER.h) {
    if (from !== to && p.onGround && Math.abs(dx) < 140) g.action(p, 'jump');
  } else if (goal.y > p.y + PLAYER.h && p.onGround && Math.abs(dx) < 140) {
    g.action(p, 'drop');
  }
  // Stop before a fatal ledge. Jump towards a supported landing when chasing.
  if (dir && p.onGround && !safeTravel(g, p, dir, 55)) {
    if (safeTravel(g, p, dir, 180)) g.action(p, 'jump');
    else dir = 0;
  }
  move(p, dir);
}

function positionSupport(g, p, t, s) {
  const patient = s.wounded.find(a => a.id !== p.id && needsHealing(g, a));
  const engagement = a => (s.enemies.length ? Math.min(...s.enemies.map(e => distance(a, e))) : 0) + distance(p, a) * 0.25;
  const companion = patient ?? s.allies.filter(a => a.id !== p.id)
    .sort((a, b) => engagement(a) - engagement(b))[0];
  if (s.nearest && distance(p, s.nearest) < 190 && (!patient || distance(p, patient) <= ABILITY_TUNING.diora.allyLinkRange)) {
    // Keep an injured ally in link range even when the safe direction points
    // away from them. Healing takes priority over reaching perfect spacing.
    backAway(g, p, s.nearest, patient, ABILITY_TUNING.diora.allyLinkRange - 10);
  } else navigate(g, p, companion ?? s.nearest, companion ? 190 : 220, t);
}

function backAway(g, p, threat, patient = null, maxDistance = Infinity) {
  const dir = -Math.sign(threat.x - p.x || p.facing);
  const destination = { x: p.x + dir * 65, y: p.y };
  const withinLink = !patient || distance(destination, patient) <= maxDistance;
  move(p, withinLink && safeTravel(g, p, dir, 65) ? dir : 0);
}

function positionAttacker(g, p, t, s) {
  // Finish an airborne route before trying to make room on a platform.
  const flight = navigation.get(p);
  if (flight && flight.life === p.life && !p.onGround) {
    navigate(g, p, s.target, 0, t);
  } else if (s.retreating) {
    if (s.nearest && distance(p, s.nearest) < skirmishStyles[p.team].retreatDistance) backAway(g, p, s.nearest);
    else stop(p);
  } else if (p.corvin && s.nearest && Math.abs(p.y - s.nearest.y) < PLAYER.h && distance(p, s.nearest) < 300) {
    backAway(g, p, s.nearest);
  } else {
    navigate(g, p, s.target, p.corvin ? 420 : PERFORMANCE_TEST.engageDistance, t);
  }
}

export function driveCombatBot(g, p, t) {
  if (p.dead) { stop(p); return; }
  const s = scene(g, p, t);
  p.botTargetId = s.target?.id ?? 0;
  if (t < p.stunnedUntil || t < p.pulledUntil || t < p.uppercutLaunchUntil) {
    stop(p);
    // Use the existing stun-breaking abilities instead of wasting the escape.
    if (t < p.stunnedUntil && t >= p.pulledUntil && t >= p.uppercutLaunchUntil && s.target) {
      const slot = p.team === 'cleo' ? 'a2' : p.team === 'viking' ? 'a2' : null;
      if (slot && t >= p.cd[slot]) {
        const dir = p.team === 'cleo' ? -Math.sign(s.target.x - p.x || p.facing) : Math.sign(s.target.x - p.x || p.facing);
        if (safeTravel(g, p, dir, p.team === 'cleo' ? ABILITY_TUNING.blink.distance : ABILITY_TUNING.shieldCharge.range)) {
          p.facing = dir; cast(g, p, slot, t);
        }
      }
    }
    return;
  }
  if (p.dioraChannel || p.kaida || t < p.chargeUntil || t < p.dashUntil || p.corvin && Corvin.actionsLocked(p, t)) { stop(p); return; }
  if (p.team === 'diora') positionSupport(g, p, t, s);
  else positionAttacker(g, p, t, s);
  if (s.target) p.facing = Math.sign(s.target.x - p.x) || p.facing;
  if (p.channel?.id === 'sunFire') {
    if (!s.target || t >= p.botChannelReleaseAt || distance(p, s.target) < 100 || incomingProjectile(g, p)) g.releaseAction(p, p.channel.slot);
    return;
  }
  const urgent = p.team === 'diora' && s.wounded.some(a => critical(a) && distance(p, a) <= ABILITY_TUNING.diora.allyLinkRange);
  if (urgent || t >= p.nextBotAbilityAt) useBotAbility(g, p, t, s);
  if (p.kaida || p.corvin && Corvin.actionsLocked(p, t)) { stop(p); return; }
  const target = s.target;
  if (!target || t < target.invulnUntil || p.channel || p.dioraChannel || p.kaida || t < p.nextBotActionAt) return;
  if (p.corvin && Corvin.canBotBasicShot(g, p, target, t)) {
    g.action(p, 'm1'); p.nextBotActionAt = t + g.botAttackDelay();
  } else if (!s.retreating && Math.abs(target.x - p.x) < MELEE.reach + PLAYER.w / 2 - 3 && Math.abs(target.y - p.y) < MELEE.height * 0.8) {
    const combo = g.comboProgress(p, t);
    let slot = combo ? COMBO.list[combo.index].seq[combo.steps] : critical(p) ? 'm2' : 'm1';
    if (p.corvin && !p.corvin.bolts.some(b => b.state === 'loaded')) slot = 'm2';
    g.action(p, slot); p.nextBotActionAt = t + g.botAttackDelay();
  }
}
