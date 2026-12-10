import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ABILITIES, ABILITY_TUNING, COMBO, FIGHTER_IDS, GAME_MODES, MAPS, mapLayoutFor, PLAYER, TICK_MS, platformSurfaceY } from '../shared/constants.js';

const floor = { x: 0, y: 700, w: 1600, h: 200, ground: true };
let cases = 0;
const failures = [];
function check(name, run) {
  try { run(); cases++; console.log(`OK ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}\n${error.stack}`); }
}
function arena({ fighter = 'diora', mode = GAME_MODES.teamBattle, platforms = [floor] } = {}) {
  let time = 100000;
  const game = new Game({ clock: () => time, rng: () => 0.5, gameMode: mode,
    layout: { platforms, powerupSpawns: [], spawns: { cleo: [{ x: 400, y: 656 }], viking: [{ x: 900, y: 656 }] } } });
  const place = (p, x) => Object.assign(p, { x, y: 656, invulnUntil: 0, onGround: true, facing: 1, nextBotAbilityAt: 0, nextBotActionAt: 0 });
  const bot = place(game.addBot(fighter, { combat: true, battleTeam: 'cleo' }), 400);
  const add = (name, fighter, x, hp = PLAYER.maxHp, battleTeam = 'cleo') => Object.assign(place(game.addPlayer(name, fighter, { battleTeam }), x), { hp });
  const enemy = (x = 900, hp = PLAYER.maxHp, fighter = 'viking') => add('Enemy', fighter, x, hp, 'viking');
  const act = () => game.driveCombatBot(bot, time);
  const advance = ms => {
    const end = time + ms;
    while (time < end) { time = Math.min(end, time + TICK_MS); game.update(); }
  };
  return { game, bot, add, enemy, act, advance, now: () => time };
}
const reserve = (bot, ...available) => {
  for (const slot of Object.keys(ABILITIES[bot.team])) bot.cd[slot] = available.includes(slot) ? 0 : Infinity;
};

check('Support heals the lowest HP ally instead of the nearest ally or herself', () => {
  const { bot, add, enemy, act, game } = arena();
  const nearest = add('Nearest', 'viking', 420, 230);
  const lowest = add('Lowest', 'kaida', 620, 35);
  bot.hp = 150; enemy(1100); act();
  assert.equal(lowest.hp, 85);
  assert.equal(nearest.hp, 230); assert.equal(bot.hp, 150);
  assert.equal(bot.dioraTargetId, lowest.id);
  assert.equal(game.events.find(e => e.k === 'heal').target.playerId, lowest.id);
  assert.equal(bot.stats.abilityUses.battleTonic, undefined);
});

check('Critical ally rescue bypasses the routine decision delay', () => {
  const { bot, add, act, now } = arena();
  const ally = add('Critical', 'corvin', 500, 20);
  bot.nextBotAbilityAt = now() + 400; act();
  assert.equal(ally.hp, 70);
});

check('Support switches the healing link when another ally becomes more wounded', () => {
  const { bot, add, act, game, now } = arena();
  const first = add('First', 'viking', 480, 80);
  const second = add('Second', 'kaida', 550, 170);
  act(); second.hp = 15; bot.cd.a1 = 0;
  game.driveCombatBot(bot, now());
  assert.equal(first.hp, 130); assert.equal(second.hp, 65);
  assert.equal(bot.dioraPreferredAllyId, second.id);
});

check('Support can self-heal while linked to a healthy ally', () => {
  const { bot, add, act } = arena();
  const ally = add('Healthy', 'viking', 430);
  bot.hp = 40; act();
  assert.equal(bot.hp, 90); assert.equal(ally.hp, PLAYER.maxHp);
});

check('Support shields a critical ally when serum is on cooldown', () => {
  const { bot, add, enemy, act, now } = arena();
  const ally = add('Critical', 'viking', 500, 35);
  enemy(560); bot.cd.a1 = now() + 7000; act();
  assert.equal(ally.dioraShieldHp, ABILITY_TUNING.diora.barrierHp);
  assert.equal(ally.dioraShieldOwnerId, bot.id);
});

check('Support places a healing and damaging Shock ampoule cloud around a threatened ally', () => {
  const { bot, add, enemy, act, game, advance } = arena();
  const ally = add('Critical', 'kaida', 510, 30);
  const foe = enemy(550);
  foe.facing = -1; // Face the caster so the tick has no backstab multiplier.
  reserve(bot, 'a4'); act();
  assert.equal(ally.dioraShieldHp, 0, 'Shock Ampoule does not grant a barrier');
  assert.equal(foe.hp, PLAYER.maxHp, 'cloud damage is delayed until the first tick');
  assert.equal(game.dioraAmpouleClouds.length, 1);
  assert.equal(game.dioraAmpouleClouds[0].x, ally.x + PLAYER.w / 2);
  // Hold the already chosen cast in place while observing its first tick.
  bot.bot = false;
  advance(999);
  assert.equal(ally.hp, 30);
  assert.equal(foe.hp, PLAYER.maxHp);
  advance(1);
  assert.equal(ally.hp, 35, 'the bot cloud heals the threatened ally');
  assert.equal(foe.hp, PLAYER.maxHp - 5, 'the same cloud damages nearby enemies');
});

check('Support replaces a nearly depleted barrier to save a critical ally', () => {
  const { bot, add, enemy, act, now } = arena();
  const ally = add('Critical', 'kaida', 500, 35);
  Object.assign(ally, { dioraShieldHp: 1, dioraShieldUntil: now() + 4000 });
  enemy(560); reserve(bot, 'a2'); act();
  assert.equal(ally.dioraShieldHp, ABILITY_TUNING.diora.barrierHp);
});

check('Support buffs an engaged damage dealer instead of a nearby support', () => {
  const { bot, add, enemy, act, now } = arena();
  const healer = add('Other support', 'diora', 420);
  const dps = add('Damage', 'corvin', 600);
  enemy(1080); act();
  assert.ok(dps.dioraBuffUntil > now());
  assert.equal(healer.dioraBuffUntil, 0); assert.equal(bot.dioraBuffUntil, 0);
});

check('Support preserves healing, barriers and buffs when everyone is safe and healthy', () => {
  const { bot, add, act } = arena();
  add('Healthy', 'kaida', 510); act();
  assert.deepEqual(bot.stats.abilityUses, {});
});

check('Support does not refresh an active shield or tonic on an ally', () => {
  const { bot, add, enemy, act, now } = arena();
  const ally = add('Buffed', 'kaida', 590);
  Object.assign(ally, { dioraShieldHp: 30, dioraShieldUntil: now() + 4000, dioraBuffUntil: now() + 4000 });
  enemy(760); reserve(bot, 'a2', 'a3'); act();
  assert.deepEqual(bot.stats.abilityUses, {});
});

check('Support approaches an out-of-range critical ally and heals once in range', () => {
  const { bot, add, enemy, act, advance } = arena();
  const ally = add('Distant critical', 'viking', 1100, 20);
  enemy(100); act(); assert.equal(bot.input.right, true);
  advance(2200);
  assert.ok(ally.hp >= 70, `ally HP ${ally.hp}, support x ${bot.x}`);
});

check('An unreachable casualty does not prevent healing reachable wounded allies', () => {
  const { add, act } = arena();
  const far = add('Far', 'viking', 1200, 10);
  const near = add('Near', 'kaida', 520, 80);
  act(); assert.equal(far.hp, 10); assert.equal(near.hp, 130);
});

check('Support ignores dead allies and can heal without any living enemies', () => {
  const { add, act } = arena();
  const dead = add('Dead', 'diora', 420, 0); dead.dead = true;
  const living = add('Living', 'kaida', 550, 65);
  act(); assert.equal(living.hp, 115); assert.equal(dead.hp, 0);
});

check('Panacea heals a wounded ally rather than damaging an enemy', () => {
  const { bot, add, enemy, act, advance } = arena();
  const ally = add('Patient', 'viking', 580, 110);
  const foe = enemy(1000); reserve(bot, 'a5'); act();
  assert.equal(bot.dioraChannel.targetId, ally.id);
  assert.equal(bot.dioraChannel.hostile, false);
  advance(ABILITY_TUNING.diora.panaceaDurationMs + ABILITY_TUNING.diora.panaceaOrbTravelMs);
  assert.equal(ally.hp, 260, 'all five Panacea orbs heal the chosen ally');
  assert.equal(foe.hp, PLAYER.maxHp);
});

check('Multiple supports account for healing already on its way', () => {
  const { bot, add, act, game, now } = arena();
  const first = add('Covered patient', 'kaida', 500, 210);
  const second = add('Needs serum', 'viking', 540, 230);
  const healer = add('Channeling support', 'diora', 600);
  healer.dioraChannel = { targetId: first.id, hostile: false, started: now(), until: now() + ABILITY_TUNING.diora.panaceaDurationMs, nextOrb: 0 };
  act(); assert.equal(first.hp, 210); assert.equal(second.hp, 280);
  bot.cd.a1 = Infinity; bot.nextBotAbilityAt = 0;
  game.driveCombatBot(bot, now()); assert.equal(bot.stats.abilityUses.panacea, undefined);
});

check('Support stays back from melee enemies while remaining in link range', () => {
  const { bot, add, enemy, act } = arena();
  add('Ally', 'viking', 500); enemy(470); reserve(bot); act();
  assert.equal(bot.input.left, true); assert.equal(bot.input.right, false);
});

check('Support backs away and heals the weakest reachable ally in the same decision', () => {
  const { bot, add, enemy, act } = arena();
  const nearest = add('Nearby', 'viking', 420, 160);
  const patient = add('Weakest', 'kaida', 570, 25);
  enemy(560); act();
  assert.equal(patient.hp, 75); assert.equal(nearest.hp, 160);
  assert.equal(bot.input.left, true); assert.equal(bot.dioraTargetId, patient.id);
});

check('Support holds healing range when backing away would abandon her patient', () => {
  const { bot, add, enemy, act } = arena();
  const patient = add('At link edge', 'viking', bot.x + ABILITY_TUNING.diora.allyLinkRange - 30, 25);
  enemy(540); act();
  assert.equal(patient.hp, 75);
  assert.equal(bot.input.left, false); assert.equal(bot.input.right, false);
});

check('Support can back away when her patient stays within the expanded ally range', () => {
  const { bot, add, enemy, act } = arena();
  const patient = add('Inside expanded link', 'viking', bot.x + 250, 25);
  enemy(540); act();
  assert.equal(patient.hp, 75);
  assert.equal(bot.input.left, true); assert.equal(bot.input.right, false);
});

check('FFA never heals or buffs another player, including the same fighter', () => {
  const { bot, add, act } = arena({ mode: GAME_MODES.freeForAll });
  const other = add('Same character and side', 'diora', 500, 10);
  bot.hp = 70; act();
  assert.equal(bot.hp, 120); assert.equal(other.hp, 10);
  assert.equal(other.dioraBuffUntil, 0);
});

check('DPS prioritizes a nearby weak enemy and keeps a stable target', () => {
  const { bot, enemy, act } = arena({ fighter: 'viking' });
  const healthy = enemy(500), weak = enemy(560, 20);
  reserve(bot); act(); assert.equal(bot.botTargetId, weak.id);
  healthy.x = 475; act(); assert.equal(bot.botTargetId, weak.id);
});

check('DPS helps an ally focus an enemy', () => {
  const { bot, add, enemy, act } = arena({ fighter: 'kaida' });
  enemy(600); const focused = enemy(630);
  add('Ally', 'viking', 800).botTargetId = focused.id;
  reserve(bot); act(); assert.equal(bot.botTargetId, focused.id);
});

check('DPS ignores spawn-protected targets when a vulnerable enemy is available', () => {
  const { bot, enemy, act, now } = arena({ fighter: 'viking' });
  const protectedEnemy = enemy(440, 1); protectedEnemy.invulnUntil = now() + 1500;
  const vulnerable = enemy(650); reserve(bot); act();
  assert.equal(bot.botTargetId, vulnerable.id);
});

check('DPS saves offensive cooldowns while opponents are invulnerable or out of range', () => {
  for (const fighter of ['viking', 'kaida', 'cleo']) {
    const { bot, enemy, act, now } = arena({ fighter });
    const foe = enemy(1400); act(); assert.deepEqual(bot.stats.abilityUses, {});
    foe.x = 440; foe.invulnUntil = now() + 1500; act();
    assert.equal(bot.swing, null);
    assert.ok(Object.keys(bot.stats.abilityUses).every(id => id === 'powerShield'));
  }
});

check('DPS closes to actual melee range and attacks repeatedly using combos', () => {
  const { game, bot, enemy, advance, now } = arena({ fighter: 'viking' });
  const foe = enemy(500); reserve(bot); advance(2100);
  const swings = game.fx.filter(f => f.k === 'swing' && f.id === bot.id);
  assert.ok(swings.length >= 4, `swings ${swings.length}`);
  assert.ok(foe.hp < PLAYER.maxHp);
  bot.comboSeq = ['m1', 'm1']; bot.comboAt = now(); bot.nextBotActionAt = 0;
  bot.cd.m1 = bot.cd.m2 = 0; foe.x = bot.x + 40; foe.y = bot.y;
  game.driveCombatBot(bot, now()); assert.equal(bot.swing.slot, COMBO.list[0].seq[2]);
});

check('Viking keeps pressing even after taking damage at low health', () => {
  const { bot, enemy, act, advance } = arena({ fighter: 'viking' });
  const foe = enemy(440); reserve(bot); act(); advance(100);
  assert.ok(foe.hp < PLAYER.maxHp);
  advance(1500); bot.hp = 50; foe.x = bot.x + 150; foe.y = bot.y; act();
  assert.equal(bot.input.right, true); assert.equal(bot.input.left, false);
});

check('Cleo and Kaida close in, deal damage, withdraw, then reengage', () => {
  for (const fighter of ['cleo', 'kaida']) for (const direction of [-1, 1]) {
    const { game, bot, enemy, act, advance, now } = arena({ fighter });
    const foe = enemy(bot.x + direction * 170); reserve(bot); act();
    assert.equal(bot.input.right, direction > 0);
    assert.equal(bot.input.left, direction < 0);
    foe.x = bot.x + direction * 40; act(); advance(100);
    assert.ok(foe.hp < PLAYER.maxHp, `${fighter} must land a real hit`);
    // Keep the exchange close while the burst runs; movement itself is tested
    // below. These are ordinary swings and collisions, with no synthetic hits.
    for (let step = 0; step < 15; step++) {
      Object.assign(bot, { x: 400, y: 656, vx: 0, vy: 0, onGround: true });
      Object.assign(foe, { x: 400 + direction * 40, y: 656, vx: 0, vy: 0, onGround: true });
      advance(100);
    }
    foe.x = bot.x + direction * 100; foe.y = bot.y; act();
    assert.equal(bot.input.left, direction > 0, `${fighter} retreats`);
    assert.equal(bot.input.right, direction < 0);
    const before = Math.abs(foe.x - bot.x);
    bot.nextBotActionAt = Infinity; advance(150);
    assert.ok(Math.abs(foe.x - bot.x) > before, `${fighter} creates actual distance`);
    foe.x = bot.x + direction * 400; foe.y = bot.y; act();
    assert.equal(bot.input.left, false); assert.equal(bot.input.right, false);
    advance(1800); foe.x = bot.x + direction * 160; foe.y = bot.y;
    game.driveCombatBot(bot, now());
    assert.equal(bot.input.right, direction > 0, `${fighter} returns to combat`);
    assert.equal(bot.input.left, direction < 0);
  }
});

check('Missed attacks do not cause Cleo or Kaida to disengage', () => {
  for (const fighter of ['cleo', 'kaida']) {
    const { bot, enemy, act, advance } = arena({ fighter });
    const foe = enemy(440); reserve(bot); act();
    bot.nextBotActionAt = Infinity; foe.x = 900; advance(1800);
    foe.x = bot.x + 160; foe.y = bot.y; act();
    assert.equal(bot.stats.damageDealt, 0); assert.equal(bot.input.right, true);
  }
});

check('Cleo and Kaida use mobility away from danger and save offensive cooldowns while retreating', () => {
  for (const fighter of ['cleo', 'kaida']) for (const direction of [-1, 1]) {
    const { bot, enemy, act, advance } = arena({ fighter });
    enemy(bot.x + direction * 100); bot.hp = 50; act();
    const id = fighter === 'cleo' ? 'blink' : 'windStep';
    assert.equal(bot.stats.abilityUses[id], 1);
    assert.equal(bot.stats.abilityUses.chargedUppercut, undefined);
    assert.equal(bot.stats.abilityUses.fallingStar, undefined);
    if (fighter === 'cleo') assert.equal(bot.x, 400 - direction * ABILITY_TUNING.blink.distance);
    else {
      assert.equal(bot.kaida.facing, -direction);
      advance(350); assert.ok(direction * (bot.x - 400) < 0);
    }
  }
});

check('Retreats stop before fatal ledges and reset after respawn', () => {
  for (const fighter of ['cleo', 'kaida']) {
    const cliff = { ...floor, x: 380, w: 600 };
    const { game, bot, enemy, act } = arena({ fighter, platforms: [cliff] });
    const foe = enemy(500); bot.hp = 50; act();
    assert.equal(bot.input.left, false);
    assert.ok(Object.keys(bot.stats.abilityUses).every(id => id === 'powerShield'));
    game.resetPlayerAt(bot, { x: 500, y: 656 });
    Object.assign(bot, { invulnUntil: 0, onGround: true }); foe.x = 680; act();
    assert.equal(bot.input.right, true); assert.equal(bot.input.left, false);
  }
});

check('Corvin maintains ranged distance and fires instead of charging into melee', () => {
  const { bot, enemy, act, game } = arena({ fighter: 'corvin' });
  enemy(800); bot.nextBotAbilityAt = Infinity; act();
  assert.equal(bot.input.left, false); assert.equal(bot.input.right, false);
  assert.ok(bot.cd.m1 > game.now());
});

check('Corvin backs away from approaching enemies while firing and closes only to shooting distance', () => {
  for (const direction of [-1, 1]) {
    const { bot, enemy, act, advance } = arena({ fighter: 'corvin' });
    const foe = enemy(bot.x + direction * 240); bot.nextBotAbilityAt = Infinity; act();
    assert.equal(bot.input.left, direction > 0); assert.equal(bot.input.right, direction < 0);
    advance(150); assert.ok(foe.hp < PLAYER.maxHp);
    foe.x = bot.x + direction * 600; foe.y = bot.y; act();
    assert.equal(bot.input.right, direction > 0); assert.equal(bot.input.left, direction < 0);
    foe.x = bot.x + direction * 400; act();
    assert.equal(bot.input.left, false); assert.equal(bot.input.right, false);
  }
});

check('Corvin respects ledges and aims at the enemy when casting during a retreat', () => {
  const { bot, enemy, act, advance } = arena({ fighter: 'corvin' });
  const foe = enemy(640); reserve(bot, 'a1'); act();
  assert.ok(bot.corvin.bolts.some(b => b.state === 'flying' && b.shot === 'quickBolt'));
  advance(ABILITY_TUNING.corvin.quickBolt.windupMs + 200);
  assert.ok(foe.hp < PLAYER.maxHp, 'retreat input must not turn the shot away');
  const edge = arena({ fighter: 'corvin', platforms: [{ ...floor, x: 380, w: 600 }] });
  edge.enemy(640); reserve(edge.bot); edge.act();
  assert.equal(edge.bot.input.left, false);
});

check('Corvin climbs into a firing lane instead of kiting an enemy on a higher platform', () => {
  const low = { x: 450, y: 555, w: 200, h: 16 };
  const high = { x: 610, y: 410, w: 210, h: 16 };
  const { bot, enemy, advance } = arena({ fighter: 'corvin', platforms: [high, low, floor] });
  const foe = enemy(700); foe.y = high.y - PLAYER.h;
  reserve(bot); advance(8000);
  assert.ok(foe.hp < PLAYER.maxHp, `Corvin at ${bot.x}, ${bot.y} must reach a usable shooting height`);
});

check('Ranged fighters react to the closest threat even while focusing a weaker distant enemy', () => {
  for (const fighter of ['corvin', 'diora']) {
    const { bot, enemy, act } = arena({ fighter });
    enemy(250); const weak = enemy(600, 5); reserve(bot); act();
    assert.equal(bot.botTargetId, weak.id);
    assert.equal(bot.input.right, true); assert.equal(bot.input.left, false);
  }
});

check('Corvin uses his melee hook when the chamber is empty', () => {
  const { bot, enemy, act } = arena({ fighter: 'corvin' });
  enemy(440); reserve(bot);
  for (const bolt of bot.corvin.bolts) bolt.state = 'returning';
  act(); assert.equal(bot.swing?.slot, 'm2');
});

check('Cleo and Viking use their existing escapes when stunned', () => {
  for (const fighter of ['cleo', 'viking']) {
    const { bot, enemy, act, now } = arena({ fighter });
    enemy(500); bot.stunnedUntil = now() + 2000; act();
    assert.equal(bot.stunnedUntil, 0);
    assert.equal(bot.stats.abilityUses[fighter === 'cleo' ? 'blink' : 'shieldCharge'], 1);
  }
});

check('Pulled or launched bots do not attempt actions or escapes', () => {
  for (const status of ['pulledUntil', 'uppercutLaunchUntil']) {
    const { bot, enemy, act, now } = arena({ fighter: 'cleo' });
    enemy(440); bot[status] = now() + 2000; act();
    assert.deepEqual(bot.stats.abilityUses, {}); assert.equal(bot.input.right, false);
  }
});

check('Kaida deflects an incoming projectile before the attacker swings again', () => {
  const { bot, enemy, act, game, now } = arena({ fighter: 'kaida' });
  const foe = enemy(650);
  game.projectiles.push({ ownerId: foe.id, team: foe.battleTeam, x: 500, y: bot.y + PLAYER.h / 2, vx: -18, vy: 0 });
  act(); assert.equal(bot.kaida?.id, 'deflect'); assert.ok(bot.cd.a2 > now());
});

check('Kaida turns to deflect a projectile arriving from behind her current target', () => {
  const { bot, enemy, act, game } = arena({ fighter: 'kaida' });
  enemy(650);
  const shooter = enemy(200);
  game.projectiles.push({ ownerId: shooter.id, team: shooter.battleTeam, x: 300, y: bot.y + PLAYER.h / 2, vx: 18, vy: 0 });
  act(); assert.equal(bot.kaida?.id, 'deflect'); assert.equal(bot.kaida.facing, -1);
});

check('Sun fire releases early when an enemy closes into melee', () => {
  const { bot, enemy, act, game, now } = arena({ fighter: 'cleo' });
  const foe = enemy(700); reserve(bot, 'a4'); act();
  assert.equal(bot.channel?.id, 'sunFire');
  foe.x = bot.x + 50; game.driveCombatBot(bot, now());
  assert.equal(bot.channel, null); assert.equal(game.projectiles.length, 1);
});

check('Sun fire charges far enough to hit a distant weak opponent', () => {
  const { bot, enemy, act, game, advance, now } = arena({ fighter: 'cleo' });
  const foe = enemy(1180, 15); reserve(bot, 'a4'); act();
  // Hold position to exercise projectile reach independently of chasing.
  bot.bot = false; game.setMove(bot, false, false);
  advance(bot.botChannelReleaseAt - now()); act();
  game.setMove(bot, false, false); advance(900);
  assert.equal(foe.dead, true);
});

check('Bots drop through a platform to reach enemies below', () => {
  const ledge = { x: 300, y: 500, w: 400, h: 16 };
  const { bot, enemy, act } = arena({ fighter: 'viking', platforms: [ledge, floor] });
  bot.y = ledge.y - PLAYER.h; reserve(bot); enemy(450); act();
  assert.equal(bot.dropThroughPlatform, ledge); assert.equal(bot.onGround, false);
});

check('Bots climb via a stepping platform to reach higher enemies', () => {
  const low = { x: 450, y: 555, w: 200, h: 16 };
  const high = { x: 610, y: 410, w: 210, h: 16 };
  const { bot, enemy, advance } = arena({ fighter: 'viking', platforms: [high, low, floor] });
  const foe = enemy(700); foe.y = high.y - PLAYER.h;
  reserve(bot); bot.nextBotActionAt = Infinity; advance(4200);
  assert.equal(bot.y, high.y - PLAYER.h, `bot at ${bot.x}, ${bot.y}`);
});

check('Bots stop before fatal ledges and never blink beyond a safe landing', () => {
  const cliff = { ...floor, w: 450 };
  const { bot, enemy, act, advance } = arena({ fighter: 'cleo', platforms: [cliff] });
  bot.x = 410; enemy(900); act(); assert.equal(bot.input.right, false);
  assert.equal(bot.stats.abilityUses.blink, undefined);
  advance(2000); assert.equal(bot.deaths, 0); assert.ok(bot.x + PLAYER.w <= cliff.w);
});

check('Planning a route under a solid ceiling leaves match effects and statistics unchanged', () => {
  const overhead = { x: 300, y: 560, w: 400, h: 18 };
  const { game, bot, enemy, act } = arena({ fighter: 'viking', platforms: [overhead, floor] });
  const foe = enemy(450); foe.y = overhead.y - PLAYER.h;
  reserve(bot); bot.nextBotActionAt = Infinity;
  const effects = structuredClone({ fx: game.fx, feed: game.feed, events: game.events, score: game.score });
  const stats = [...game.players.values()].map(p => structuredClone(p.stats));
  const targetPosition = { x: foe.x, y: foe.y };
  act();
  assert.equal(game.players.size, 2);
  assert.deepEqual({ fx: game.fx, feed: game.feed, events: game.events, score: game.score }, effects,
    'route probes cannot emit match effects, kills, events or points');
  assert.deepEqual([...game.players.values()].map(p => p.stats), stats, 'route probes cannot record statistics');
  assert.deepEqual({ x: foe.x, y: foe.y }, targetPosition);
  assert.equal(bot.onGround, true, 'walk out from under the ceiling before jumping');
  assert.equal(bot.input.left, true);
});

check('Bots reach every raised platform on every arena from both sides', () => {
  for (const map of MAPS) {
    const layout = mapLayoutFor(map.id);
    for (const platform of layout.platforms.filter(pl => !pl.ground)) for (const fromRight of [false, true]) {
      let t = 100000;
      const game = new Game({ clock: () => t, rng: () => 0.5, layout });
      const bot = game.addBot('viking', { combat: true, battleTeam: 'cleo' });
      const target = game.addPlayer('Destination', 'kaida', { battleTeam: 'viking' });
      Object.assign(bot, { x: fromRight ? game.world.w - 170 : 140,
        y: layout.platforms.find(pl => pl.ground).y - PLAYER.h, invulnUntil: 0, nextBotActionAt: Infinity });
      reserve(bot);
      Object.assign(target, { x: platform.x + platform.w / 2,
        y: platformSurfaceY(platform, platform.x + platform.w / 2 + PLAYER.w / 2) - PLAYER.h, invulnUntil: 0 });
      let reached = false;
      for (let tick = 0; tick < 1500 && !reached; tick++) {
        t += TICK_MS; game.update();
        reached = bot.onGround && game.platformAtFeet(bot) === platform && Math.abs(bot.x - target.x) < 85;
      }
      assert.ok(reached, `${map.id}: ${platform.id} from ${fromRight ? 'right' : 'left'}; bot ${bot.x}, ${bot.y}`);
    }
  }
});

check('Training patrol and stationary dummies remain passive', () => {
  const { game, enemy, now } = arena(); enemy(440);
  for (const stationary of [false, true]) {
    const dummy = game.addBot('viking', { stationary });
    game.driveBot(dummy, now()); assert.deepEqual(dummy.stats.abilityUses, {}); assert.equal(dummy.swing, null);
    if (stationary) assert.deepEqual(dummy.input, { left: false, right: false });
  }
});

check('Respawn clears tactical target and channel decisions', () => {
  const { game, bot, enemy, act } = arena({ fighter: 'cleo' });
  const foe = enemy(700); reserve(bot, 'a4'); act(); assert.equal(bot.botTargetId, foe.id);
  game.resetPlayerAt(bot, { x: 200, y: 656 });
  assert.equal(bot.botTargetId, 0); assert.equal(bot.botChannelReleaseAt, 0); assert.equal(bot.channel, null);
});

check('Every registered fighter participates in sustained Team Battle and FFA simulations', () => {
  for (const gameMode of Object.values(GAME_MODES)) {
    let t = 100000;
    const game = new Game({ clock: () => t, rng: () => 0.5, gameMode, abilityCooldownCap: 4000,
      layout: { platforms: [floor], powerupSpawns: [], spawns: { cleo: [{ x: 300, y: 656 }], viking: [{ x: 1000, y: 656 }] } } });
    const bots = FIGHTER_IDS.flatMap((fighter, index) => ['cleo', 'viking'].map((battleTeam, side) => {
      const bot = game.addBot(fighter, { combat: true, battleTeam, index });
      Object.assign(bot, { x: 400 + side * 400 + index * 30, y: 656, invulnUntil: 0 }); return bot;
    }));
    for (let tick = 0; tick < 60 * 20; tick++) { t += TICK_MS; game.update(); }
    for (const bot of bots) {
      assert.ok(Number.isFinite(bot.x) && Number.isFinite(bot.y) && Number.isFinite(bot.hp));
      assert.ok(Object.keys(bot.stats.abilityUses).length, `${gameMode}: ${bot.team} used no abilities`);
    }
    assert.ok(bots.reduce((sum, bot) => sum + bot.stats.damageDealt, 0) > 500);
    if (gameMode === GAME_MODES.teamBattle) assert.ok(game.events.some(e => e.k === 'heal' && e.self === false));
    else assert.equal(game.events.some(e => e.k === 'heal' && e.self === false), false);
  }
});

assert.deepEqual(failures, []);
console.log(`BOT AI OK: ${cases} tactical support, damage, movement and lifecycle scenarios`);
