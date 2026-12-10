const MAX_HITS = 5;

const attackerIdentity = (source) => source
  ? { id: source.id, name: source.name, fighter: source.team }
  : null;

// Presentation-only, bounded history for the current life. Damage matches the
// post-shield floating combat number, including overkill on the final hit.
export function recordRecapHit(target, source, damage, meta = {}, crit = false) {
  if (target.dead || !(damage > 0)) return;
  target.recentDamage.push({
    attacker: attackerIdentity(source),
    cause: meta.cause ?? 'unknown',
    abilityId: meta.abilityId ?? null,
    meleeSlot: meta.meleeSlot ?? null,
    comboId: meta.comboId ?? null,
    damage: Math.round(damage),
    crit: !!crit,
  });
  if (target.recentDamage.length > MAX_HITS) target.recentDamage.shift();
}

export function buildDeathRecap(victim, killerId, killer, cause) {
  // Keep the identity even if a projectile/burn owner has disconnected.
  const recordedKiller = victim.recentDamage.findLast(hit => hit.attacker?.id === killerId)?.attacker;
  return {
    killer: attackerIdentity(killer) ?? recordedKiller ?? null,
    cause: cause ?? 'fall',
    attacks: victim.recentDamage.map(hit => ({ ...hit })),
  };
}
