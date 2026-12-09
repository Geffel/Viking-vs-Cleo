import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { seasonAt } from '../shared/seasons.js';
import { seasonAchievements, visibleAchievements, achievementProgress, achievementUnlockStats, publicAchievements } from '../shared/achievements.js';
import { ProfileStatistics, sanitizeProfileAchievements, sanitizeProfileStats } from '../server/profile-statistics.js';

const start2 = Date.parse('2026-11-30T23:00:00Z');
const start3 = Date.parse('2027-02-28T23:00:00Z');
const start4 = Date.parse('2027-05-31T22:00:00Z');
const seasonal = (now) => visibleAchievements(now).filter((def) => def.seasonId);
assert.equal(seasonal(start2 - 1).length, 0);
assert.deepEqual([...new Set(seasonal(start2).map((def) => def.seasonId))], ['2']);
assert.equal(seasonal(start3 - 1).length, 8);
assert.equal(seasonal(start3).length, 16, 'next set appears exactly at Swedish midnight');
assert.equal(seasonal(start4 - 1).length, 16);
assert.equal(seasonal(start4).length, 24, 'summer boundary uses Swedish summer time');
for (const now of [start3, start4, Date.parse('2035-09-01T12:00:00Z')]) {
  const active = Number(seasonAt(now).id);
  const definitions = visibleAchievements(now);
  assert.equal(new Set(definitions.map((def) => def.id)).size, definitions.length, 'all IDs are unique');
  assert.equal(definitions.filter((def) => def.seasonId).length, (active - 1) * 8);
  assert.ok(definitions.some((def) => def.id === 'season_two_debut'), 'older seasons remain visible');
  assert.ok(!definitions.some((def) => Number(def.seasonId) > active));
}
const profile = { stats: sanitizeProfileStats({ seasons: {
  2: { matches: 25, wins: 10, kills: 50, healing: 500 },
  3: { matches: 25, wins: 10, kills: 50, protection: 500 },
}, seasonPlacements: { 2: 1, 3: 2 } }) };
const nextDefinitions = seasonAchievements('3');
assert.equal(nextDefinitions.length, 8);
for (const def of nextDefinitions) {
  assert.equal(achievementProgress(def, profile).unlocked, !['season_3_champion', 'season_3_bronze'].includes(def.id));
}
assert.equal(achievementProgress(nextDefinitions.find((def) => def.id === 'season_3_winner'),
  { stats: { seasons: { 2: { wins: 100 } } } }).unlocked, false, 'other seasons cannot contribute');
let now = start3 - 1;
const statistics = new ProfileStatistics({ now: () => now, getProfileById: () => null });
statistics.unlockAchievements(new Set([profile]));
assert.ok(profile.achievements.unlocked.season_two_debut, 'legacy unlock IDs are preserved');
assert.ok(!profile.achievements.unlocked.season_3_debut, 'future stats cannot unlock future achievements');
now = start3;
statistics.unlockAchievements(new Set([profile]));
assert.equal(profile.achievements.unlocked.season_3_runner_up, start3);
assert.equal(sanitizeProfileAchievements(JSON.parse(JSON.stringify(profile.achievements))).unlocked.season_3_runner_up, start3,
  'generated IDs survive save/load validation');
const percentages = achievementUnlockStats([profile], visibleAchievements(start3 - 1));
assert.equal(percentages.pcts.season_3_debut, undefined, 'future achievements are absent from rarity data');
assert.ok(publicAchievements(visibleAchievements(start3)).some((def) => def.seasonId === '3'));

// Exercise the actual UI item/summary code using the server-supplied clock.
// DOM surfaces are absent, since this check concerns visibility and totals.
const originalDocument = globalThis.document;
globalThis.document = { getElementById: () => null };
try {
  const source = (await readFile(new URL('../public/js/achievements.js', import.meta.url), 'utf8'))
    .replace("'/shared/achievements.js'", JSON.stringify(new URL('../shared/achievements.js', import.meta.url).href));
  const { AchievementsUi } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  now = start3 - 1;
  const ui = new AchievementsUi({ now: () => now });
  ui.setProfile(profile);
  assert.ok(!ui.items().some((def) => def.seasonId === '3'), 'future cards stay hidden even with a stored unlock');
  const oldItems = ui.items();
  ui.unlock([publicAchievements(nextDefinitions)[0]]);
  assert.equal(ui.matchEarned.length, 0, 'future unlocks cannot leak into summaries or toasts');
  now = start3;
  const newItems = ui.items();
  assert.equal(newItems.length - oldItems.length, 8);
  assert.equal(newItems.reduce((sum, item) => sum + item.pts, 0) - oldItems.reduce((sum, item) => sum + item.pts, 0),
    nextDefinitions.reduce((sum, item) => sum + item.pts, 0), 'glory totals include exactly the visible seasons');
  assert.ok(newItems.some((def) => def.seasonId === '2'));
  ui.unlock([publicAchievements(nextDefinitions)[0]]);
  assert.equal(ui.matchEarned.length, 1);
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
}
console.log('SEASON ACHIEVEMENTS OK: recurring sets, Swedish boundaries, visibility, unlocks, glory and summaries');
