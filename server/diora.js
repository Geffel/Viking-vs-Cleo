import { ABILITY_TUNING, GAME_MODES, PLAYER } from '../shared/constants.js';

const cfg = ABILITY_TUNING.diora;

const center = (p) => ({ x: p.x + PLAYER.w / 2, y: p.y + PLAYER.h / 2 });
const panaceaStaffTip = (p) => ({
  x: p.x + PLAYER.w / 2 + p.facing * cfg.panaceaStaffTipForward,
  y: p.y + PLAYER.h - cfg.panaceaStaffTipAboveFeet,
});
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function isAlly(g, source, target) {
  return source.id !== target.id
    && g.gameMode !== GAME_MODES.freeForAll
    && source.battleTeam === target.battleTeam;
}

function selectLinkTarget(g, p, hostile, preferredId, cycle) {
  const range = hostile ? cfg.linkRange : cfg.allyLinkRange;
  let nearest = null;
  let preferred = null;
  let best = range;
  const candidates = cycle ? [] : null;
  for (const target of g.players.values()) {
    if (target.dead || !(hostile ? g.isEnemy(p, target) : isAlly(g, p, target))) continue;
    const d = distance(p, target);
    if (d > range) continue;
    if (d <= best) {
      best = d;
      nearest = target;
    }
    if (target.id === preferredId) preferred = target;
    candidates?.push(target);
  }
  const current = preferred ?? nearest;
  if (!cycle || !current) return current;
  return candidates[(candidates.indexOf(current) + 1) % candidates.length];
}

export function updateDioraLink(g, p, cycle = false) {
  const ally = selectLinkTarget(g, p, false, p.dioraPreferredAllyId, cycle);
  // Keep the enemy selection current while an ally has priority.
  const enemy = !ally || p.dioraPreferredEnemyId
    ? selectLinkTarget(g, p, true, p.dioraPreferredEnemyId, cycle && !ally)
    : null;
  if (cycle || p.dioraPreferredAllyId) p.dioraPreferredAllyId = ally?.id ?? 0;
  if ((cycle && !ally) || p.dioraPreferredEnemyId) p.dioraPreferredEnemyId = enemy?.id ?? 0;
  const target = ally ?? enemy;
  const hostile = !ally && !!enemy;
  p.dioraTargetId = target?.id ?? 0;
  p.dioraLink = ally ? 'green' : hostile ? 'red' : 'none';
  return { target: target ?? p, hostile, link: p.dioraLink };
}

function heal(g, source, target, amount, abilityId) {
  if (!target || target.dead) return 0;
  const before = target.hp;
  target.hp = Math.min(PLAYER.maxHp, target.hp + amount);
  const actual = Math.max(0, Math.round(target.hp - before));
  if (actual && source.id !== target.id && isAlly(g, source, target)) {
    g.stat('heal', { player: g.playerRef(source), target: g.playerRef(target), amount: actual, abilityId, self: false });
    target.recentSupport.set(source.id, g.now());
  }
  const at = center(target);
  g.fx.push({ k: 'diora_heal', id: target.id, by: source.id, x: at.x, y: at.y, amount: actual, abilityId, team: source.team });
  return actual;
}

function barrier(g, source, target, amount, t, durationMs = cfg.barrierMs, abilityId = 'barrierBlend') {
  const current = t < target.dioraShieldUntil ? target.dioraShieldHp : 0;
  if (amount >= current) target.dioraShieldOwnerId = source.id;
  target.dioraShieldHp = Math.max(current, amount);
  target.dioraShieldUntil = t + durationMs;
  const at = center(target);
  g.fx.push({ k: 'diora_barrier', id: target.id, by: source.id, x: at.x, y: at.y, amount: target.dioraShieldHp, abilityId, team: source.team });
}

function shockAmpoule(g, p, target, hostile, t) {
  const anchor = target ?? p;
  const from = center(p);
  const at = center(anchor);
  const cloud = {
    source: p,
    x: at.x,
    y: at.y,
    expiresAt: t + cfg.ampouleDurationMs,
    nextTickAt: t + cfg.ampouleTickMs,
  };
  g.dioraAmpouleClouds.push(cloud);
  g.fx.push({ k: 'diora_ampoule', id: anchor.id, by: p.id, sx: from.x, sy: from.y, x: at.x, y: at.y, r: cfg.ampouleRadius, durationMs: cfg.ampouleDurationMs, hostile, team: p.team });
  return { targetId: anchor.id, hostile, durationMs: cfg.ampouleDurationMs };
}

export function updateDioraAmpouleClouds(g, t) {
  for (let i = g.dioraAmpouleClouds.length - 1; i >= 0; i--) {
    const cloud = g.dioraAmpouleClouds[i];
    while (cloud.nextTickAt <= t && cloud.nextTickAt <= cloud.expiresAt) {
      const tickAt = cloud.nextTickAt;
      cloud.nextTickAt += cfg.ampouleTickMs;
      for (const target of g.players.values()) {
        if (target.dead || distance({ x: target.x + PLAYER.w / 2, y: target.y + PLAYER.h / 2 }, cloud) > cfg.ampouleRadius) continue;
        if (g.isEnemy(cloud.source, target)) {
          g.damage(target, cloud.source, cfg.ampouleTickAmount, 0, 0, tickAt, { cause: 'shockAmpoule', abilityId: 'shockAmpoule', noKnockback: true });
        } else {
          heal(g, cloud.source, target, cfg.ampouleTickAmount, 'shockAmpoule');
        }
      }
    }
    if (t >= cloud.expiresAt) g.dioraAmpouleClouds.splice(i, 1);
  }
}

function startPanacea(g, p, target, hostile, t) {
  p.dioraChannel = {
    targetId: target.id,
    hostile,
    started: t,
    until: t + cfg.panaceaDurationMs,
    nextOrb: 0,
  };
  p.vx = 0;
  const from = center(p);
  const to = center(target);
  g.fx.push({ k: 'diora_panacea_start', id: p.id, target: target.id, x: from.x, y: from.y, tx: to.x, ty: to.y, hostile, team: p.team });
  return { targetId: target.id, hostile, durationMs: cfg.panaceaDurationMs };
}

export function useDiora(g, p, id, t, selfCast = false) {
  const link = updateDioraLink(g, p);
  const target = selfCast ? p : link.target;
  const hostile = !selfCast && link.hostile;
  const supportTarget = hostile ? p : target;
  switch (id) {
    case 'lifeSerum':
      return { targetId: supportTarget.id, healed: heal(g, p, supportTarget, cfg.lifeSerumHeal, id) };
    case 'barrierBlend':
      barrier(g, p, supportTarget, cfg.barrierHp, t);
      return { targetId: supportTarget.id, shield: cfg.barrierHp };
    case 'battleTonic': {
      supportTarget.dioraBuffUntil = t + cfg.tonicMs;
      supportTarget.dioraBuffOwnerId = p.id;
      const storedPowerup = p.dioraStoredPowerup;
      if (storedPowerup && g.deliverDioraPowerup(p, supportTarget, storedPowerup, t)) p.dioraStoredPowerup = '';
      const at = center(supportTarget);
      g.fx.push({ k: 'diora_tonic', id: supportTarget.id, by: p.id, x: at.x, y: at.y, durationMs: cfg.tonicMs, team: p.team });
      return { targetId: supportTarget.id, durationMs: cfg.tonicMs, ...(storedPowerup ? { powerup: storedPowerup } : {}) };
    }
    case 'shockAmpoule':
      return shockAmpoule(g, p, target, hostile, t);
    case 'panacea':
      return startPanacea(g, p, target, hostile, t);
    default:
      return false;
  }
}

export function updateDiora(g, p, t) {
  if (p.dioraShieldHp > 0 && t >= p.dioraShieldUntil) {
    p.dioraShieldHp = 0;
    p.dioraShieldUntil = 0;
  }
  if (p.team !== 'diora' || p.dead) return;

  updateDioraLink(g, p);
  const channel = p.dioraChannel;
  if (!channel) return;
  if (t < p.stunnedUntil || t < p.pulledUntil || t < p.uppercutLaunchUntil) {
    p.dioraChannel = null;
    g.fx.push({ k: 'diora_panacea_end', id: p.id, x: center(p).x, y: center(p).y, interrupted: true, team: p.team });
    return;
  }

  p.vx = 0;
  const channelTarget = g.players.get(channel.targetId);
  if (!channelTarget || channelTarget.dead) {
    p.dioraChannel = null;
    const at = center(p);
    g.fx.push({ k: 'diora_panacea_end', id: p.id, x: at.x, y: at.y, interrupted: true, team: p.team });
    return;
  }

  while (channel.nextOrb < cfg.panaceaOrbTimes.length && t - channel.started >= cfg.panaceaOrbTimes[channel.nextOrb]) {
    const from = panaceaStaffTip(p);
    const to = center(channelTarget);
    g.fx.push({ k: 'diora_panacea_orb', id: p.id, target: channelTarget.id, x: from.x, y: from.y, tx: to.x, ty: to.y, hostile: channel.hostile, team: p.team });
    g.dioraPanaceaImpacts.push({
      at: t + cfg.panaceaOrbTravelMs,
      sourceId: p.id,
      targetId: channelTarget.id,
      targetLife: channelTarget.life,
      hostile: channel.hostile,
    });
    channel.nextOrb++;
    if (channelTarget.dead) break;
  }

  if (t >= channel.until) {
    p.dioraChannel = null;
    const at = center(p);
    g.fx.push({ k: 'diora_panacea_end', id: p.id, x: at.x, y: at.y, interrupted: false, team: p.team });
  }
}

/** Delar ut Panaceas effekt nar klotets klientanimation faktiskt nar fram. */
export function updateDioraImpacts(g, t) {
  for (let i = g.dioraPanaceaImpacts.length - 1; i >= 0; i--) {
    const impact = g.dioraPanaceaImpacts[i];
    if (t < impact.at) continue;
    g.dioraPanaceaImpacts.splice(i, 1);

    const source = g.players.get(impact.sourceId);
    const target = g.players.get(impact.targetId);
    if (!source || !target || target.dead || target.life !== impact.targetLife) continue;
    if (impact.hostile) {
      if (g.isEnemy(source, target)) g.damage(target, source, cfg.panaceaDamage, 0, 0, t, { cause: 'panacea', abilityId: 'panacea', noKnockback: true });
    } else heal(g, source, target, cfg.panaceaHeal, 'panacea');
  }
}
