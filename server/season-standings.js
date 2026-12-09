import { contributionPoints, sanitizeContribution, seasonAt } from './contribution-points.js';

// Used by both live standings and the final podium. Profile IDs are the last,
// stable fallback when every recorded statistic is identical.
export function compareSeasonRows(a, b) {
  const left = sanitizeContribution(a.contribution);
  const right = sanitizeContribution(b.contribution);
  return b.pts - a.pts
    || right.wins - left.wins
    || right.kills - left.kills
    || right.assists - left.assists
    || right.damage - left.damage
    || right.healing - left.healing
    || right.protection - left.protection
    || right.buffDamage - left.buffDamage
    || left.deaths - right.deaths
    || right.matches - left.matches
    || right.playMs - left.playMs
    || right.powerups - left.powerups
    || right.kebabs - left.kebabs
    || a.id - b.id;
}

// Results are frozen once. A season may still have matches in progress after
// its calendar boundary because matches keep the season in which they started.
export function finalizeSeasons({ profiles, results, now, pendingSeasonIds = new Set() }) {
  const current = seasonAt(now);
  const changed = new Set();
  const finalized = [];
  if (!current) return { changed, finalized };
  const list = [...profiles];
  const ids = new Set(list.flatMap((p) => Object.keys(p.stats?.seasons ?? {})));
  for (const id of ids) {
    if (!/^\d+$/.test(id) || Number(id) < 2 || Number(id) >= Number(current.id)
      || Object.hasOwn(results, id) || pendingSeasonIds.has(id)) continue;
    const rows = list.flatMap((profile) => {
      const contribution = sanitizeContribution(profile.stats?.seasons?.[id]);
      // Accounts without any activity in this season cannot win a medal.
      if (!Object.values(contribution).some((value) => value > 0)) return [];
      return [{ id: profile.profileId, pts: contributionPoints(contribution, id), contribution, profile }];
    }).sort(compareSeasonRows);
    results[id] = {
      finalizedAt: now,
      podium: rows.slice(0, 3).map((row, index) => ({
        profileId: row.id, place: index + 1, points: row.pts, contribution: row.contribution,
      })),
    };
    for (const [index, row] of rows.slice(0, 3).entries()) {
      row.profile.stats.seasonPlacements ??= {};
      row.profile.stats.seasonPlacements[id] = index + 1;
      changed.add(row.profile);
    }
    finalized.push(id);
  }
  return { changed, finalized };
}
