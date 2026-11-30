// Season 2 rules. Keep raw counters so later seasons can use different weights.
export const CONTRIBUTION_RULES_BY_SEASON = Object.freeze({
  2: Object.freeze({ kill: 25, assist: 13, hpPerPoint: 10 }),
});
export const CONTRIBUTION_FIELDS = Object.freeze([
  'kills', 'deaths', 'assists', 'damage', 'healing', 'protection', 'buffDamage',
  'matches', 'wins', 'playMs', 'powerups', 'kebabs',
]);

export function freshContribution() {
  return {
    kills: 0, deaths: 0, assists: 0, damage: 0, healing: 0,
    protection: 0, buffDamage: 0, matches: 0, wins: 0,
    playMs: 0, powerups: 0, kebabs: 0,
  };
}

export function sanitizeContribution(raw) {
  const result = freshContribution();
  for (const field of CONTRIBUTION_FIELDS) result[field] = Math.max(0, Math.floor(Number(raw?.[field]) || 0));
  return result;
}

export function addContribution(target, event) {
  if (!target || !event) return false;
  const amount = Math.max(0, Math.floor(Number(event.amount ?? event.actualDamage) || 0));
  switch (event.k) {
    case 'kill': if (!event.credited) return false; target.kills++; break;
    case 'assist': target.assists++; break;
    case 'hit': if (!amount) return false; target.damage += amount; break;
    case 'heal': if (!amount || event.self) return false; target.healing += amount; break;
    case 'absorb': if (!amount || event.self) return false; target.protection += amount; break;
    case 'buff_damage': if (!amount || event.self) return false; target.buffDamage += amount; break;
    default: return false;
  }
  return true;
}

export function contributionPoints(raw, seasonId = '2') {
  const c = sanitizeContribution(raw);
  const applicable = Object.keys(CONTRIBUTION_RULES_BY_SEASON)
    .map(Number).filter((id) => id <= Number(seasonId)).sort((a, b) => b - a)[0] ?? 2;
  const rules = CONTRIBUTION_RULES_BY_SEASON[applicable];
  return c.kills * rules.kill + c.assists * rules.assist
    + Math.floor(c.damage / rules.hpPerPoint)
    + Math.floor(c.healing / rules.hpPerPoint)
    + Math.floor(c.protection / rules.hpPerPoint)
    + Math.floor(c.buffDamage / rules.hpPerPoint);
}

export function lifetimePoints(legacyKills, seasons) {
  const historical = Math.max(0, Math.floor(Number(legacyKills) || 0)) * CONTRIBUTION_RULES_BY_SEASON[2].kill;
  return historical + Object.entries(seasons ?? {})
    .reduce((total, [id, counters]) => total + contributionPoints(counters, id), 0);
}

// Quarterly Swedish calendar boundaries: Dec, Mar, Jun, Sep at local midnight.
function boundaryUtc(year, month) {
  const offsetHours = month === 6 || month === 9 ? 2 : 1;
  return Date.UTC(year, month - 1, 1, -offsetHours);
}

export function seasonAt(timestamp) {
  const time = Number(timestamp);
  if (!Number.isFinite(time) || time < boundaryUtc(2026, 12)) return null;
  let year = new Date(time).getUTCFullYear();
  for (let y = year - 1; y <= year + 1; y++) {
    for (const month of [3, 6, 9, 12]) {
      const start = boundaryUtc(y, month);
      const nextYear = month === 12 ? y + 1 : y;
      const nextMonth = month === 12 ? 3 : month + 3;
      const end = boundaryUtc(nextYear, nextMonth);
      if (time >= start && time < end) {
        const index = (y - 2026) * 4 + [3, 6, 9, 12].indexOf(month) - 3;
        return { id: String(index + 2), startsAt: start, endsAt: end };
      }
    }
  }
  return null;
}
