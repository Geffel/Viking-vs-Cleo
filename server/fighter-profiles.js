import { FIGHTERS, FIGHTER_IDS } from '../shared/constants.js';

// Keep the historical snapshot property name teamPlayMs, but key it by fighter.
// Preserve unknown IDs too: retiring a fighter must not erase their history.
export function fighterPlayTimes(raw) {
  const times = Object.fromEntries(FIGHTER_IDS.map((id) => [id, 0]));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return times;
  for (const [id, value] of Object.entries(raw)) {
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(id) || ['constructor', 'prototype', '__proto__'].includes(id)) continue;
    const ms = Number(value);
    times[id] = Number.isFinite(ms) ? Math.max(0, Math.floor(ms)) : 0;
  }
  return times;
}

export function favoriteCharacter(raw, fallback = 'None yet') {
  const times = fighterPlayTimes(raw);
  const best = Math.max(...FIGHTER_IDS.map((id) => times[id]));
  if (best <= 0) return fallback;
  const leaders = FIGHTER_IDS.filter((id) => times[id] === best);
  if (leaders.length === FIGHTER_IDS.length) return 'All fighters';
  return leaders.map((id) => FIGHTERS[id].name).join(' and ');
}
