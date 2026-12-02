import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ProfileStatistics, freshProfileStats, freshProfileAchievements, sanitizeProfileStats } from '../server/profile-statistics.js';
import { SAKURA_BRIDGE_MAP, PLAYER, platformSurfaceY } from '../shared/constants.js';
import { ACHIEVEMENTS, achievementProgress } from '../shared/achievements.js';
import { makeSakuraStorms } from '../shared/sakura-weather.js';

let now = 1_700_000_000_000;
const game = new Game({ clock: () => now, rng: () => 0.4, layout: SAKURA_BRIDGE_MAP,
  mapId: 'sakura_bridge', weatherKey: 'test-round:1' });
game.markStarted(now);
const first = game.lightning[0];
const storm = makeSakuraStorms('test-round:1')[0];
assert.ok(first.at - now > storm.start && first.at - now < storm.start + storm.hold);
assert.ok(SAKURA_BRIDGE_MAP.platforms.some((platform) => first.x >= platform.x
  && first.x <= platform.x + platform.w
  && Math.abs(first.y - platformSurfaceY(platform, first.x)) < 0.01));

const player = game.addPlayer('Lightning target', 'cleo', { profileId: 7 });
player.x = first.x - PLAYER.w / 2;
player.y = first.y - PLAYER.h;
player.invulnUntil = 0;
const other = game.addPlayer('Outside bolt', 'viking', { profileId: 8 });
other.x = 100;
other.y = 700;
other.invulnUntil = 0;

now = first.at - 1000;
game.updateLightning(now);
assert.equal(game.fx.at(-1)?.k, 'lightning_warning');
assert.equal(player.hp, PLAYER.maxHp);
now = first.at;
game.updateLightning(now);
assert.equal(player.hp, PLAYER.maxHp - 28);
assert.equal(other.hp, PLAYER.maxHp);
assert.ok(game.fx.some((fx) => fx.k === 'lightning_strike' && fx.y === first.y));
assert.equal(game.events.filter((event) => event.k === 'lightning_hit').length, 1);

const profile = { id: 7, stats: freshProfileStats(), achievements: freshProfileAchievements() };
const profiles = new Map([[7, profile]]);
const statistics = new ProfileStatistics({ getProfileById: (id) => profiles.get(id), now: () => now });
const changed = statistics.applyEvents(game.events);
assert.equal(profile.stats.combat.lightningHits, 1);
assert.equal(profile.stats.combat.damageTaken, 28);
assert.ok(statistics.unlockAchievements(changed).some(({ ids }) => ids.includes('struck_by_lightning')));
assert.equal(achievementProgress(ACHIEVEMENTS.find((item) => item.id === 'struck_by_lightning'), profile).unlocked, true);
assert.equal(sanitizeProfileStats(profile.stats).combat.lightningHits, 1);

const protectedStrike = { ...first, at: now + 2000, warned: false };
game.lightning = [protectedStrike];
player.invulnUntil = protectedStrike.at + 1;
now = protectedStrike.at;
game.updateLightning(now);
assert.equal(player.hp, PLAYER.maxHp - 28);
assert.equal(game.events.filter((event) => event.k === 'lightning_hit').length, 1);

const lethalStrike = { ...first, at: now + 2000, warned: false };
game.lightning = [lethalStrike];
player.hp = 10;
player.invulnUntil = 0;
now = lethalStrike.at;
game.updateLightning(now);
assert.equal(player.dead, true);
assert.deepEqual(game.score, { cleo: 0, viking: 0 });
assert.ok(game.events.some((event) => event.k === 'kill' && event.cause === 'lightning' && !event.credited));

console.log('Sakura lightning: ground strike, warning, damage, protection and achievement OK');
