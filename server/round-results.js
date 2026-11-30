import { FIGHTER_IDS, GAME_MODES } from '../shared/constants.js';
import { contributionPoints, freshContribution, seasonAt } from './contribution-points.js';

const FIGHTERS = new Set(FIGHTER_IDS);

/**
 * Build the durable summary used by the result screen before the live Game is
 * reset. Players who left during the round remain in roundPlayers, while a
 * reconnect with the same profile/team is folded into the same performance.
 */
export function buildRoundResult(game, finalScore = game?.score) {
  const score = cleanScore(finalScore);
  const freeForAll = game?.gameMode === GAME_MODES.freeForAll;
  const winner = freeForAll ? null : score.cleo === score.viking ? null : score.cleo > score.viking ? 'cleo' : 'viking';
  const participants = aggregateParticipants(game);
  const eligible = winner ? participants.filter((player) => player.battleTeam === winner) : participants;
  const performed = eligible.filter((player) => player.points > 0);
  performed.sort(comparePerformance);
  const mvp = performed[0] ?? null;
  const ranked = [...participants].sort(comparePerformance);
  const topKills = Math.max(0, ...participants.map((player) => player.kills));
  const winnerPlayer = freeForAll && topKills > 0 && participants.filter((player) => player.kills === topKills).length === 1
    ? participants.find((player) => player.kills === topKills)
    : null;
  const podium = mvp
    ? [mvp, ...ranked.filter((player) => player !== mvp)]
        .slice(0, 3)
        .map((player, index) => ({ ...player, rank: index + 1 }))
    : [];

  return {
    winner,
    winnerPlayer,
    mvp,
    podium,
  };
}

function aggregateParticipants(game) {
  const source = Array.isArray(game?.roundPlayers) ? game.roundPlayers : [...(game?.players?.values?.() ?? [])];
  const rows = new Map();
  const season = Object.hasOwn(game ?? {}, 'season') ? game.season : seasonAt(game?.startedAt);

  for (const player of source) {
    if (!player || player.bot || !FIGHTERS.has(player.team)) continue;
    const profileId = nonNegativeInt(player.profileId);
    const key = profileId ? `profile:${profileId}:${player.team}:${player.battleTeam ?? ''}` : `player:${nonNegativeInt(player.id)}`;
    const current = rows.get(key) ?? {
      name: cleanName(player.name),
      team: player.team,
      battleTeam: player.battleTeam ?? (player.team === 'cleo' || player.team === 'viking' ? player.team : null),
      profileId,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      contribution: freshContribution(),
    };
    current.kills += nonNegativeInt(player.stats?.kills ?? player.kills);
    current.deaths += nonNegativeInt(player.stats?.deaths ?? player.deaths);
    current.damageDealt += nonNegativeInt(player.stats?.damageDealt);
    const recorded = player.stats?.contribution;
    const contribution = contributionPoints(recorded) > 0
      ? recorded : { kills: player.stats?.kills ?? player.kills, damage: player.stats?.damageDealt };
    for (const field of Object.keys(current.contribution)) current.contribution[field] += nonNegativeInt(contribution[field]);
    current.points = season ? contributionPoints(current.contribution, season.id) : current.kills;
    rows.set(key, current);
  }

  return [...rows.values()];
}

function comparePerformance(a, b) {
  return b.points - a.points
    || b.kills - a.kills
    || b.damageDealt - a.damageDealt
    || a.deaths - b.deaths
    || compareText(a.name, b.name)
    || a.profileId - b.profileId;
}

function compareText(a, b) {
  const left = String(a).normalize('NFKC').toLocaleLowerCase('en-US');
  const right = String(b).normalize('NFKC').toLocaleLowerCase('en-US');
  return left < right ? -1 : left > right ? 1 : 0;
}

function cleanScore(score) {
  return {
    cleo: nonNegativeInt(score?.cleo),
    viking: nonNegativeInt(score?.viking),
  };
}

function cleanName(name) {
  const value = String(name ?? '').trim();
  return value || 'Unknown fighter';
}

function nonNegativeInt(value) {
  return Math.max(0, Math.round(Number(value) || 0));
}
