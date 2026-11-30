import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { Game } from '../server/game.js';
import { useDiora } from '../server/diora.js';
import { ProfileStatistics, freshProfileStats, sanitizeProfileStats } from '../server/profile-statistics.js';
import { buildRoundResult } from '../server/round-results.js';
import { contributionPoints, lifetimePoints, seasonAt } from '../server/contribution-points.js';
import { SqliteProfileDatabase } from '../server/sqlite-profile-database.js';
import { advanceOpenArenaSeason } from '../server/season-rollover.js';

const start = Date.parse('2026-11-30T23:00:00Z');
const end = Date.parse('2027-02-28T23:00:00Z');
assert.equal(seasonAt(start - 1), null);
assert.deepEqual(seasonAt(start), { id: '2', startsAt: start, endsAt: end });
assert.equal(seasonAt(end - 1)?.id, '2');
assert.equal(seasonAt(end)?.id, '3');
assert.equal(seasonAt(Date.parse('2027-05-31T22:00:00Z'))?.id, '4');
assert.equal(seasonAt(Date.parse('2028-11-30T23:00:00Z'))?.id, '10');
assert.equal(sanitizeProfileStats({ seasons: { 10: { kills: 3 } } }).seasons['10'].kills, 3,
  'double-digit season IDs survive profile loading');
assert.equal(sanitizeProfileStats({ combat: { kills: 7 } }).combat.kills, 7, 'older statistics load without season fields');
const legacyGame = new Game({ clock: () => start - 1 });
const legacyKiller = legacyGame.addPlayer('Legacy', 'cleo');
const legacyVictim = legacyGame.addPlayer('Victim', 'viking');
legacyGame.kill(legacyVictim, legacyKiller.id);
assert.equal(legacyKiller.legacyKills, 1);
assert.equal(legacyGame.snapshot().players.find((player) => player.i === legacyKiller.id).cp, undefined,
  'contribution HUD data stays disabled before season 2');

let now = start + 1000;
const game = new Game({ clock: () => now, rng: () => 1 });
const support = game.addPlayer('Support', 'diora', { profileId: 1, battleTeam: 'cleo' });
const ally = game.addPlayer('Ally', 'cleo', { profileId: 2, battleTeam: 'cleo' });
const enemy = game.addPlayer('Enemy', 'viking', { profileId: 3, battleTeam: 'viking' });
for (const player of [support, ally, enemy]) player.invulnUntil = 0;
support.x = 100;
ally.x = 110;
enemy.x = 150;
ally.hp = 200;

useDiora(game, support, 'lifeSerum', now);
assert.equal(support.stats.contribution.healing, 50);
useDiora(game, support, 'barrierBlend', now);
assert.equal(support.stats.contribution.protection, 0, 'casting an unused barrier earns nothing');
game.damage(ally, enemy, 20, 0, 0, now, { noDamageModifiers: true });
assert.equal(support.stats.contribution.protection, 20);
useDiora(game, support, 'battleTonic', now);
game.damage(enemy, ally, 100, 0, 0, now, { noKnockback: true });
assert.ok(support.stats.contribution.buffDamage > 0);
game.kill(enemy, ally.id);
assert.equal(support.stats.contribution.assists, 1);
assert.equal(ally.stats.contribution.kills, 1);
assert.equal(ally.legacyKills, 0, 'season kills do not increase frozen historical points');
assert.equal(contributionPoints({ damage: 4 }), 0, 'raw HP counters round only at display');
assert.equal(contributionPoints({ kills: 1 }), 25, 'a credited kill is worth 25 contribution points');
assert.equal(contributionPoints({ assists: 1 }), 13, 'an assist is worth 13 contribution points');
assert.equal(contributionPoints({ damage: 9 }), 0, 'HP contribution rounds down below 10 HP');
assert.equal(contributionPoints({ damage: 10, healing: 10, protection: 10, buffDamage: 10 }), 4,
  'each supported HP category earns one point per 10 HP');

const profiles = new Map([1, 2, 3].map((profileId) => [profileId, { profileId, stats: freshProfileStats() }]));
const statistics = new ProfileStatistics({ getProfileById: (id) => profiles.get(id) });
statistics.applyEvents(game.events);
assert.equal(lifetimePoints(17, profiles.get(1).stats.seasons), 17 * 25 + contributionPoints(support.stats.contribution));
for (const player of [support, ally, enemy]) {
  const stored = profiles.get(player.profileId).stats.seasons['2'];
  assert.equal(contributionPoints(stored), contributionPoints(player.stats.contribution));
}
const round = buildRoundResult(game, { cleo: 1, viking: 0 });
assert.equal(round.mvp?.name, 'Ally');
assert.ok(round.podium.some((player) => player.name === 'Support' && player.points > 0));
assert.equal(profiles.get(3).stats.seasons['2'].deaths, 1, 'season deaths follow the victim');
statistics.applyMatchResult({ finalScore: { cleo: 1, viking: 0 } }, game);
assert.equal(profiles.get(1).stats.seasons['2'].matches, 1);
assert.equal(profiles.get(1).stats.seasons['2'].wins, 1);
assert.equal(profiles.get(3).stats.seasons['2'].wins, 0);
assert.deepEqual(sanitizeProfileStats(profiles.get(1).stats).seasons['2'], profiles.get(1).stats.seasons['2']);

let boundaryNow = end - 1000;
const boundaryGame = new Game({ clock: () => boundaryNow });
const boundaryKiller = boundaryGame.addPlayer('Boundary', 'cleo', { profileId: 1 });
const boundaryVictim = boundaryGame.addPlayer('Next season', 'viking', { profileId: 2 });
boundaryNow = end + 1000;
boundaryGame.kill(boundaryVictim, boundaryKiller.id);
assert.equal(boundaryGame.events.at(-1).seasonId, '2', 'a match keeps the season in which it started');
assert.equal(boundaryKiller.legacyKills, 0, 'a season match cannot turn into a legacy match at a boundary');
const boundaryProfiles = new Map([1, 2].map((profileId) => [profileId, { profileId, stats: freshProfileStats() }]));
const boundaryStats = new ProfileStatistics({ getProfileById: (id) => boundaryProfiles.get(id) });
boundaryStats.applyEvents(boundaryGame.events);
boundaryStats.applyMatchResult({ finalScore: { cleo: 1, viking: 0 } }, boundaryGame);
assert.equal(boundaryProfiles.get(1).stats.seasons['2'].kills, 1);
assert.equal(boundaryProfiles.get(1).stats.seasons['2'].matches, 1);
assert.equal(boundaryProfiles.get(1).stats.seasons['3'], undefined,
  'events and match result do not split across seasons');

// The persistent direct-join arena advances independently of locked matches.
for (const boundary of [start, end]) {
  let arenaNow = boundary - 1000;
  const arena = new Game({ clock: () => arenaNow });
  const killer = arena.addPlayer('Arena killer', 'cleo', { profileId: 1 });
  const victim = arena.addPlayer('Arena victim', 'viking', { profileId: 2 });
  arena.kill(victim, killer.id);
  const oldSeason = arena.season?.id ?? null;
  killer.recentSupport.set(123, arenaNow);
  victim.recentContributors.set(killer.id, arenaNow);
  const stored = new Map([1, 2].map((profileId) => [profileId, { profileId, stats: freshProfileStats() }]));
  const stats = new ProfileStatistics({ getProfileById: (id) => stored.get(id) });
  let flushes = 0;
  const flush = () => {
    flushes++;
    assert.equal(arena.season?.id ?? null, oldSeason, 'old season is still active while flushing');
    stats.applyEvents(arena.events);
    arena.events = [];
  };
  assert.equal(advanceOpenArenaSeason(arena, flush), false);
  arenaNow = boundary + 1000;
  assert.equal(advanceOpenArenaSeason(arena, flush), true);
  assert.equal(flushes, 1);
  const nextSeason = seasonAt(arenaNow).id;
  assert.equal(killer.seasonId, nextSeason);
  assert.equal(killer.stats.contribution.kills, 0, 'HUD starts with fresh season counters');
  assert.equal(killer.recentSupport.size, 0, 'support assists cannot cross the boundary');
  assert.equal(victim.recentContributors.size, 0, 'damage assists cannot cross the boundary');
  const lateJoiner = arena.addPlayer('Late direct join', 'viking', { profileId: 2 });
  assert.equal(lateJoiner.seasonId, nextSeason, 'new direct joins receive the current season');
  const frozenLegacyKills = killer.legacyKills;
  arena.kill(lateJoiner, killer.id);
  stats.applyEvents(arena.events);
  assert.equal(killer.legacyKills, frozenLegacyKills, 'historical kills do not grow in a season');
  assert.equal(stored.get(1).stats.seasons[nextSeason].kills, 1);
  if (oldSeason) assert.equal(stored.get(1).stats.seasons[oldSeason].kills, 1, 'old events were flushed to their own season');
  assert.equal(advanceOpenArenaSeason(arena, flush), false, 'repeated ticks do not reset the current season');
  assert.equal(killer.stats.contribution.kills, 1);
}

const tempPath = await mkdtemp(join(tmpdir(), 'vvc-season-'));
try {
  const file = join(tempPath, 'profiles.sqlite');
  const database = new SqliteProfileDatabase(file);
  database.replaceSnapshot({ nextProfileId: 4, profiles: [{
    profileId: 1, name: 'Support', points: 17, stats: profiles.get(1).stats,
    killsAgainst: {}, deathsBy: {}, teamPlayMs: {},
  }] });
  database.close();
  const reopened = new SqliteProfileDatabase(file);
  const storedProfile = reopened.load().profiles[0];
  assert.equal(storedProfile.points, 17, 'legacy points remain untouched');
  assert.equal(contributionPoints(storedProfile.stats.seasons['2']), contributionPoints(support.stats.contribution));
  reopened.close();
} finally {
  assert.ok(resolve(tempPath).startsWith(resolve(tmpdir()) + sep));
  await rm(tempPath, { recursive: true, force: true });
}

console.log('CONTRIBUTION POINTS OK: season boundaries, effective support, assists, results and stored counters');
