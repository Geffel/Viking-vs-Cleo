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

const start = Date.parse('2026-11-30T23:00:00Z');
const end = Date.parse('2027-02-28T23:00:00Z');
assert.equal(seasonAt(start - 1), null);
assert.deepEqual(seasonAt(start), { id: '2', startsAt: start, endsAt: end });
assert.equal(seasonAt(end - 1)?.id, '2');
assert.equal(seasonAt(end)?.id, '3');
assert.equal(seasonAt(Date.parse('2027-05-31T22:00:00Z'))?.id, '4');
assert.equal(sanitizeProfileStats({ combat: { kills: 7 } }).combat.kills, 7, 'older statistics load without season fields');
const legacyGame = new Game({ clock: () => start - 1 });
const legacyKiller = legacyGame.addPlayer('Legacy', 'cleo');
const legacyVictim = legacyGame.addPlayer('Victim', 'viking');
legacyGame.kill(legacyVictim, legacyKiller.id);
assert.equal(legacyKiller.legacyKills, 1);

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

const profiles = new Map([1, 2, 3].map((profileId) => [profileId, { profileId, stats: freshProfileStats() }]));
const statistics = new ProfileStatistics({ getProfileById: (id) => profiles.get(id) });
statistics.applyEvents(game.events);
assert.equal(lifetimePoints(17, profiles.get(1).stats.seasons), 17 * 50 + contributionPoints(support.stats.contribution));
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
