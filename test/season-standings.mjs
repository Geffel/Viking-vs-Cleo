import assert from 'node:assert/strict';
import { compareSeasonRows, finalizeSeasons } from '../server/season-standings.js';
import { contributionPoints } from '../server/contribution-points.js';
import { ProfileStatistics, sanitizeProfileStats, sanitizeProfileAchievements } from '../server/profile-statistics.js';
import { SqliteProfileDatabase } from '../server/sqlite-profile-database.js';
import { startTestServer } from './test-server.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const end = Date.parse('2027-02-28T23:00:00Z');
const medals = ['season_champion', 'season_runner_up', 'season_bronze'];
const row = (id, contribution = {}, pts = 100) => ({ id, contribution, pts });
const tieFields = ['wins', 'kills', 'assists', 'damage', 'healing', 'protection', 'buffDamage',
  'deaths', 'matches', 'playMs', 'powerups', 'kebabs'];
assert.ok(compareSeasonRows(row(2, {}, 101), row(1)) < 0, 'score has priority');
for (const [index, field] of tieFields.entries()) {
  const better = Object.fromEntries(tieFields.slice(index + 1).map((key) => [key, key === 'deaths' ? 100 : 0]));
  const worse = Object.fromEntries(tieFields.slice(index + 1).map((key) => [key, key === 'deaths' ? 0 : 100]));
  better[field] = field === 'deaths' ? 0 : 2;
  worse[field] = 1;
  assert.ok(compareSeasonRows(row(99, better), row(1, worse)) < 0, `${field} precedes every later fallback`);
}
assert.ok(compareSeasonRows(row(1), row(2)) < 0, 'identical stats use stable profile ID');

const profiles = [1, 2, 3, 4, 5].map((profileId) => ({ profileId, name: `Player ${profileId}`,
  stats: sanitizeProfileStats({ seasons: profileId === 5 ? {} : { 2: { kills: 4, wins: 5 - profileId } } }),
}));
const results = {};
const finalize = (now, pendingSeasonIds) => finalizeSeasons({ profiles, results, now, pendingSeasonIds });
assert.equal(finalize(end - 1).finalized.length, 0, 'no early medals');
assert.equal(finalize(end, new Set(['2'])).finalized.length, 0, 'wait for matches crossing the boundary');
// The final match moves player 4 from fourth to first before finalization.
profiles[3].stats.seasons['2'].kills++;
const completed = finalize(end);
assert.deepEqual(results['2'].podium.map((entry) => entry.profileId), [4, 1, 2]);
assert.equal(results['2'].podium[0].points, contributionPoints(profiles[3].stats.seasons['2'], '2'));
assert.equal(completed.changed.size, 3);
const statistics = new ProfileStatistics({ getProfileById: () => null, now: () => end });
statistics.unlockAchievements(completed.changed);
for (const [index, id] of [4, 1, 2].entries()) {
  assert.equal(profiles[id - 1].achievements.unlocked[medals[index]], end);
  assert.equal(profiles[id - 1].stats.seasonPlacements['2'], index + 1);
}
assert.equal(profiles[2].achievements, undefined, 'fourth place receives no medal');
assert.equal(profiles[4].achievements, undefined, 'inactive accounts receive no medal');
profiles[2].stats.seasons['2'].kills = 1000;
assert.equal(finalize(end).changed.size, 0, 'final results are immutable and idempotent');
for (const p of profiles) {
  p.stats = sanitizeProfileStats(JSON.parse(JSON.stringify(p.stats)));
  p.achievements = sanitizeProfileAchievements(p.achievements);
}
assert.equal(profiles[3].stats.seasonPlacements['2'], 1, 'placement survives profile loading');
assert.equal(profiles[3].achievements.unlocked.season_champion, end);
const smallSeason = [{ profileId: 7, stats: sanitizeProfileStats({ seasons: { 2: { matches: 1 } } }) }];
const smallResults = {};
finalizeSeasons({ profiles: smallSeason, results: smallResults, now: end });
assert.equal(smallResults['2'].podium.length, 1, 'never invent missing podium participants');

// Exercise the actual server timer, achievement notifications path, SQLite save
// and restart. This directory is owned by this test, never production data.
const dataDir = await mkdtemp(path.join(tmpdir(), 'vvc-podium-'));
let server;
try {
  server = await startTestServer({ dataDir, env: { VVC_TEST_NOW: String(end) },
    authenticatedProfiles: [
      { name: 'Silver', stats: { seasons: { 2: { kills: 2, wins: 1 }, 3: { kills: 500, wins: 1, playMs: 90000 } } } },
      { name: 'Gold', stats: { seasons: { 2: { kills: 2, wins: 2 }, 3: { kills: 500, wins: 2 } } } },
      { name: 'Bronze', stats: { seasons: { 2: { kills: 1 } } } },
      { name: 'Inactive' },
    ],
  });
  const live = await liveStandings(server);
  assert.deepEqual(live.lb.slice(0, 2).map((entry) => entry.n), ['Gold', 'Silver'],
    'live leaderboard uses wins before playtime when total scores are tied');
  const first = await waitForPodium(dataDir);
  assert.deepEqual(first.globalStats.seasonResults['2'].podium.map((entry) => entry.profileId), [2, 1, 3]);
  assert.equal(first.globalStats.seasonResults['3'], undefined, 'current season stays open');
  for (const [index, id] of [2, 1, 3].entries()) assert.ok(first.profiles.find((p) => p.profileId === id).achievements.unlocked[medals[index]]);
  await server.stop();
  server = await startTestServer({ dataDir, env: { VVC_TEST_NOW: String(end) } });
  const second = await waitForPodium(dataDir);
  assert.deepEqual(second.globalStats.seasonResults, first.globalStats.seasonResults);
  assert.deepEqual(second.profiles.map((p) => p.stats.seasonPlacements), first.profiles.map((p) => p.stats.seasonPlacements));
} finally {
  if (server) await server.stop();
  assert.equal(path.dirname(path.resolve(dataDir)), path.resolve(tmpdir()));
  assert.ok(path.basename(dataDir).startsWith('vvc-podium-'));
  await rm(dataDir, { recursive: true, force: true });
}
console.log('SEASON STANDINGS OK: fallback chain, boundary, pending matches, medals, persistence and restart');

async function waitForPodium(directory) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const database = new SqliteProfileDatabase(path.join(directory, 'profiles.sqlite'), { readOnly: true });
    const snapshot = database.load();
    database.close();
    if (snapshot?.globalStats?.seasonResults?.['2']) return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Server did not finalize the season');
}

function liveStandings(server) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url}/ws/leaderboard`, { headers: { Origin: server.origin } });
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('No live standings')); }, 4000);
    ws.on('error', (error) => { clearTimeout(timer); reject(error); });
    ws.on('message', (raw) => {
      const message = JSON.parse(raw);
      if (message.t !== 'leaderboard') return;
      clearTimeout(timer);
      ws.close();
      resolve(message);
    });
  });
}
