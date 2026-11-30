import { freshContribution, seasonAt } from './contribution-points.js';

// The direct-join arena has no rounds. Flush the previous season before
// switching its live counters; normal lobby matches keep their starting season.
export function advanceOpenArenaSeason(game, beforeChange) {
  const now = game.now();
  if (seasonAt(now)?.id === game.season?.id) return false;
  beforeChange();
  game.markStarted(now);
  for (const player of game.players.values()) {
    player.stats.contribution = freshContribution();
    player.recentContributors.clear();
    player.recentSupport.clear();
  }
  return true;
}
