import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ABILITIES, ABILITY_TUNING, COMBO, GAME_MODES, MELEE, PLAYER, platformSurfaceY } from '../shared/constants.js';

const cfg = ABILITY_TUNING.corvin;
const hp = PLAYER.maxHp;
const floor = { x: 0, y: 700, w: 1600, h: 200, ground: true };
const wall = { x: 490, y: 620, w: 25, h: 80 };
const allLoaded = Array(5).fill('loaded');
const tick = 10;

function arena({ platforms = [floor], world, mode = GAME_MODES.teamBattle, rng = () => 0.5 } = {}) {
  let t = 100000;
  const game = new Game({
    clock: () => t, rng, gameMode: mode,
    layout: { world, platforms, powerupSpawns: [], spawns: {
      cleo: [{ x: 200, y: 656 }], viking: [{ x: 1200, y: 656 }],
    } },
  });
  function add(name, fighter, x, side = 'viking') {
    const p = game.addPlayer(name, fighter, { battleTeam: side, profileId: game.players.size + 1 });
    Object.assign(p, { x, y: 656, facing: side === 'cleo' ? 1 : -1, onGround: true, invulnUntil: 0 });
    return p;
  }
  const actor = add('Marksman', 'corvin', 200, 'cleo');
  function advance(ms) {
    const end = t + ms;
    while (t < end) { t = Math.min(end, t + tick); game.update(); }
  }
  const cast = (slot, ms = 0) => { game.action(actor, slot); advance(ms); };
  const cv = () => game.snapshot().players.find(p => p.i === actor.id).cv;
  const bolts = () => game.snapshot().bolts ?? [];
  return { game, actor, add, advance, cast, cv, bolts };
}

function tuned(object, changes, fn) {
  const original = { ...object };
  try { Object.assign(object, changes); fn(); }
  finally { Object.assign(object, original); }
}

const cases = [];
function check(name, run) {
  try { run(); }
  catch (error) { throw new Error(name, { cause: error }); }
  cases.push(name);
}

check('Five physical bolts, timed flight, ground lodging and harmless auto-returns', () => {
  const { game, actor, add, cast, advance, cv, bolts } = arena();
  assert.deepEqual(cv().chamber, allLoaded);
  cast('a3'); cast('a4');
  assert.equal(actor.cd.a3 + actor.cd.a4, 0);
  cast('a1');
  assert.deepEqual(cv().chamber, ['flying', ...allLoaded.slice(1)], 'ammo is committed immediately');
  const first = bolts()[0];
  assert.equal(first.state, 'flying');
  advance(220);
  assert.ok(bolts()[0].x > first.x && bolts()[0].x < first.x + cfg.quickBolt.range);
  advance(cfg.quickBolt.travelMs - 220);
  assert.equal(bolts()[0].x, first.x + cfg.quickBolt.range);
  assert.equal(bolts()[0].state, 'lodged');
  assert.equal(bolts()[0].y, floor.y, 'a missed shot lands on the ground');
  for (let i = 0; i < 4; i++) cast('m1', MELEE.cooldown);
  advance(cfg.basicBolt.travelMs);
  assert.deepEqual(cv().chamber, Array(5).fill('lodged'));
  const before = actor.cd.m1;
  cast('m1');
  assert.equal(actor.cd.m1, before, 'attempted sixth shot starts no cooldown');
  assert.equal(actor.stats.abilityUses.quickBolt, 1);
  const target = add('Crossing enemy', 'corvin', 450);
  advance(actor.corvin.bolts[0].autoAt - game.now() + tick);
  assert.equal(bolts().find(b => b.id === first.id).returnKind, 'auto');
  advance(900);
  assert.equal(cv().chamber[0], 'loaded');
  advance(2000);
  assert.deepEqual(cv().chamber, allLoaded);
  assert.equal(target.hp, hp);
  assert.equal(game.snapshot().bolts, undefined);
});

check('Q is a ranged basic shot and only close shots affect combos', () => {
  const { game, actor, add, cast, advance, cv } = arena();
  const target = add('Target', 'viking', 600);
  cast('m1', MELEE.cooldown);
  assert.ok(target.hp < hp, 'Q reaches a distant target');
  assert.deepEqual(actor.comboSeq, [], 'a distant Q hit is not a melee combo step');
  assert.equal(target.viperSlows?.size ?? 0, 0, 'basic Q does not apply Viper slow');
  assert.equal(cv().chamber.filter(state => state === 'loaded').length, 4);
  Object.assign(target, { x: 235, y: 656, vx: 0, vy: 0, onGround: true });
  target.history.length = 0;
  cast('m1', MELEE.cooldown);
  assert.deepEqual(actor.comboSeq, ['m1']);
  Object.assign(target, { x: 235, y: 656, vx: 0, vy: 0, onGround: true });
  target.history.length = 0;
  cast('m2', MELEE.cooldown);
  assert.deepEqual(actor.comboSeq, ['m1', 'm2']);
  Object.assign(target, { x: 600, y: 656, vx: 0, vy: 0, onGround: true });
  target.history.length = 0;
  cast('m1', MELEE.cooldown);
  advance(300);
  assert.deepEqual(actor.comboSeq, ['m1', 'm2'], 'a distant Q hit does not change the close-range chain');
  assert.equal(actor.stats.abilityUses.basicBolt, undefined, 'Q is a basic attack, not a sixth ability');
  assert.equal(game.events.filter(event => event.k === 'hit' && event.cause === 'basicBolt').length, 2);
});

check('A blocked close Q shot resets the combo and lodges on the ground', () => {
  const { game, actor, add, cast, bolts } = arena();
  const target = add('Shielded target', 'cleo', 235);
  cast('m2', MELEE.cooldown);
  assert.deepEqual(actor.comboSeq, ['m2']);
  Object.assign(target, { x: 235, y: 656, vx: 0, vy: 0, onGround: true });
  game.action(target, 'a3');
  const charges = target.shieldCharges;
  cast('m1', MELEE.cooldown);
  assert.equal(target.shieldCharges, charges - 1);
  assert.deepEqual(actor.comboSeq, []);
  assert.equal(bolts()[0].y, floor.y);
  assert.equal(bolts()[0].carrierId, 0);
});

check('Missed bolts stick to the nearest ground and Recall has no distance cap', () => {
  const ledge = { x: 1600, y: 690, w: 400, h: 20 };
  const { game, actor, cast, advance, bolts } = arena({
    platforms: [{ ...floor, w: 2400 }, ledge], world: { w: 2400, h: 900 },
  });
  actor.x = 1000;
  cast('m1', cfg.basicBolt.travelMs + 10);
  assert.equal(bolts()[0].y, ledge.y);
  actor.x = 20;
  assert.ok(bolts()[0].x - actor.x > cfg.boltstep.range);
  cast('a3', cfg.runeRecall.windupMs);
  assert.equal(bolts()[0].returnKind, 'runeRecall');
  advance(2000);
  assert.deepEqual(bolts(), []);
});

for (const mode of [GAME_MODES.teamBattle, GAME_MODES.freeForAll]) {
  check('Team/FFA ownership, carrier tracking, slowdown and reset ' + mode, () => {
    const { game, actor, add, cast, advance, bolts, cv } = arena({ mode });
    const ally = add('Other fighter', 'cleo', 300, 'cleo');
    const foe = add('Mirror fighter', 'corvin', 450);
    cast('a1', 300);
    const carrier = mode === GAME_MODES.teamBattle ? foe : ally;
    assert.equal(bolts()[0].carrierId, carrier.id);
    assert.equal(bolts()[0].ownerId, actor.id);
    assert.ok(carrier.hp < hp);
    assert.equal((mode === GAME_MODES.teamBattle ? ally : foe).hp, hp);
    assert.equal(game.snapshot().players.find(p => p.i === carrier.id).viperSlowMs > 4500, true);
    game.setMove(carrier, false, true); advance(300);
    assert.equal(carrier.vx, PLAYER.maxSpeed * cfg.quickBolt.speedMul);
    assert.ok(Math.abs(bolts()[0].x - (carrier.x + PLAYER.w / 2)) < 0.1);
    game.setMove(carrier, false, false);
    if (carrier === foe) {
      game.action(foe, 'a3'); game.action(foe, 'a4');
      assert.equal(foe.cd.a3 + foe.cd.a4, 0, 'another Corvin cannot recall or step to this bolt');
    }
    game.kill(carrier, 0); const deathX = carrier.x + PLAYER.w / 2;
    assert.equal(bolts()[0].carrierId, 0);
    assert.ok(Math.abs(bolts()[0].x - deathX) < 0.1);
    advance(PLAYER.respawnMs + 50);
    assert.deepEqual(bolts(), [], 'the detached bolt auto-returns during the eight-second respawn');
    assert.deepEqual(cv().chamber, allLoaded);
    assert.equal(carrier.dead, false);
    assert.equal(game.snapshot().players.find(p => p.i === carrier.id).viperSlowMs, undefined);
  });
}

check('Viper refresh, movement, independent owners and a stronger existing ice slow', () => {
  const { game, actor, add, cast, advance } = arena();
  const target = add('Target', 'viking', 350), second = add('Second owner', 'corvin', 170, 'cleo');
  cast('a1', 1400); cast('a1', 1300);
  game.action(second, 'a1'); advance(1300);
  assert.equal(target.viperSlows.size, 2);
  game.setMove(target, false, true); advance(300);
  assert.equal(target.vx, PLAYER.maxSpeed * cfg.quickBolt.speedMul);
  target.iceSlowUntil = game.now() + 300;
  advance(50);
  assert.equal(target.vx, PLAYER.maxSpeed * Math.min(cfg.quickBolt.speedMul, ABILITY_TUNING.iceSpikes.slowMul));
  game.removePlayer(actor.id);
  assert.equal(target.viperSlows.size, 1, 'disconnect clears only that owner’s slow');
  game.setMove(target, false, false);
  advance(5000);
  game.setMove(target, false, true); advance(100);
  assert.equal(target.vx, PLAYER.maxSpeed);
});

check('Directional terrain sweep, geometry before an enemy, bridge arch', () => {
  for (const facing of [-1, 1]) {
    const { actor, add, cast, bolts } = arena({ platforms: [floor, wall] });
    actor.x = facing === 1 ? 250 : 700; actor.facing = facing;
    const behind = add('Behind terrain', 'diora', facing === 1 ? 650 : 320);
    cast('a1', 1300); cast('a2', 1500);
    assert.equal(bolts().length, 2);
    for (const b of bolts()) {
      assert.equal(b.state, 'lodged');
      assert.equal(b.x, facing === 1 ? wall.x : wall.x + wall.w);
      assert.equal(b.y, floor.y);
      assert.equal(b.carrierId, 0);
    }
    assert.equal(behind.hp, hp);
  }
  const { cast, bolts } = arena({ platforms: [floor, { x: 350, y: 700, w: 300, h: 20, archRise: 30 }] });
  cast('a1', 1700);
  assert.ok(bolts()[0].x > 350 && bolts()[0].x < 500, 'shot intersects rising arch before its midpoint');
});

check('Threading Shot sweeps two distinct enemies and stops against a third shield', () => {
  const { game, add, cast, bolts } = arena();
  const c = add('Third', 'cleo', 550), b = add('Second', 'kaida', 420), a = add('First', 'corvin', 360);
  game.action(c, 'a3');
  cast('a2', 1500);
  assert.deepEqual([a.hp,b.hp,c.hp], [hp-13,hp-13,hp]);
  assert.equal(c.shieldCharges, ABILITY_TUNING.powerShield.charges - 1);
  const hits = game.events.filter(e => e.k === 'hit' && e.abilityId === 'threadingShot');
  assert.deepEqual(hits.map(e => e.target.playerId), [a.id, b.id]);
  assert.equal(bolts()[0].x, c.x);
  assert.equal(bolts()[0].carrierId, 0);
  assert.equal(a.vx, 0); assert.equal(b.vy, 0);
  assert.equal(game.players.values().next().value.stats.hits, 2);
});

check('Spawn protection, Deflect and Diora barrier follow the normal damage path', () => {
  for (const protection of ['spawn', 'parry', 'barrier']) {
    const { game, actor, add, cast, advance, bolts } = arena();
    const target = add('Defender', protection === 'barrier' ? 'diora' : 'kaida', 370);
    if (protection === 'spawn') target.invulnUntil = game.now() + 2000;
    cast('a1');
    if (protection !== 'spawn') game.action(target, 'a2');
    advance(380);
    assert.equal(target.hp, hp);
    const reflectedHit = game.events.find(e => e.k === 'hit' && e.abilityId === 'deflect' && e.player.playerId === target.id);
    const bolt = bolts()[0];
    assert.equal(bolt.ownerId, actor.id);
    if (protection === 'barrier') {
      assert.ok(target.dioraShieldHp < ABILITY_TUNING.diora.barrierHp);
      assert.equal(bolt.carrierId, target.id);
    } else if (protection === 'parry') {
      assert.equal(bolt.carrierId, actor.id, 'the reflected Viper bolt embeds in its shooter');
      assert.ok(actor.hp < hp);
      assert.ok(actor.viperSlows.has(target.id), 'the reflected Viper slow belongs to Kaida');
      assert.equal(target.viperSlows?.size ?? 0, 0);
      assert.ok(reflectedHit);
    } else {
      assert.equal(bolt.carrierId, 0); assert.equal(bolt.x, target.x);
      assert.equal(target.viperSlows?.size ?? 0, 0);
    }
  }
});

check('Deflect returns all three outgoing shots in Team Battle and FFA without duplicating ammunition', () => {
  for (const mode of [GAME_MODES.teamBattle, GAME_MODES.freeForAll]) for (const facing of [-1, 1]) {
    for (const [slot, id] of [['m1', 'basicBolt'], ['a1', 'quickBolt'], ['a2', 'threadingShot']]) {
      const { game, actor, add, cast, advance, bolts, cv } = arena({ mode });
      actor.x = facing === 1 ? 200 : 700; actor.facing = facing;
      const defender = add('Kaida', 'kaida', actor.x + facing * 170);
      defender.facing = -facing;
      cast(slot, Math.max(0, (cfg[id].windupMs || 0) - 20));
      game.action(defender, 'a2');
      for (let ticks = 0; !actor.corvin.bolts.some(b => b.reflected) && ticks < 50; ticks++) advance(10);
      const bolt = bolts()[0];
      assert.equal(bolt.returnKind, 'deflect');
      assert.equal(bolt.ownerId, actor.id, 'Corvin retains the ammunition resource');
      assert.equal(bolt.deflectedById, defender.id, 'snapshots identify the new damage owner');
      assert.equal(bolt.f, -facing);
      advance(450);
      assert.equal(defender.hp, hp);
      assert.ok(actor.hp < hp, `${id}/${mode}/${facing} damages its shooter`);
      assert.equal(actor.lastHitBy, defender.id);
      assert.ok(game.events.some(e => e.k === 'hit' && e.abilityId === 'deflect' && e.player.playerId === defender.id));
      assert.equal(actor.corvin.bolts.length, cfg.physicalBolts);
      assert.equal(actor.corvin.bolts.filter(b => b.id === bolt.id).length, 1);
      assert.equal(!!actor.viperSlows?.has(defender.id), id === 'quickBolt');
      advance(10000);
      assert.deepEqual(cv().chamber, allLoaded, 'reflected ammunition still returns and reloads');
    }
  }
});

check('Reflected bolts stop at shields and survive a disconnected reflector without losing ammunition', () => {
  for (const disconnect of [false, true]) {
    const { game, actor, add, cast, advance, cv } = arena();
    const defender = add('Kaida', 'kaida', 600);
    cast('a1'); game.action(defender, 'a2');
    for (let ticks = 0; !actor.corvin.bolts.some(b => b.reflected) && ticks < 50; ticks++) advance(10);
    assert.ok(actor.corvin.bolts.some(b => b.reflected));
    if (disconnect) game.removePlayer(defender.id);
    else { actor.shieldCharges = 1; actor.shieldUntil = game.now() + 2000; }
    advance(900);
    assert.equal(actor.hp, hp);
    if (!disconnect) assert.equal(actor.shieldCharges, 0);
    advance(10000);
    assert.deepEqual(cv().chamber, allLoaded);
  }
});

check('Deflect also returns Recall detachment, Boltstep detachment and Constellation Break', () => {
  for (const id of ['runeRecall', 'boltstep', 'constellationBreak']) {
    const { game, actor, add, cast, advance } = arena();
    if (id === 'constellationBreak') cast('a5', cfg.constellationBreak.activationMs);
    const defender = add('Carrier', 'kaida', 400);
    cast('a1', 1400);
    const before = defender.hp;
    defender.facing = 1;
    const slot = id === 'runeRecall' ? 'a3' : id === 'boltstep' ? 'a4' : 'a5';
    const windup = id === 'constellationBreak' ? cfg[id].warningMs : cfg[id].windupMs;
    cast(slot, windup - 10); game.action(defender, 'a2'); advance(10);
    assert.ok(actor.corvin.bolts.some(b => b.reflected), `${id} creates a return flight`);
    advance(900);
    assert.equal(defender.hp, before);
    assert.ok(game.events.some(e => e.k === 'hit' && e.cause === id && e.abilityId === 'deflect' && e.player.playerId === defender.id), `${id} damage is returned with Deflect credit`);
  }
});

check('Recall warning, separate carrier and ray damage, buffs, no crit/backstab/knockback, kill attribution', () => {
  const { game, actor, add, cast, advance, cv, bolts } = arena({ rng: () => 0 });
  const carrier = add('Carrier', 'corvin', 580);
  cast('a1', 1500);
  const hpBefore = carrier.hp;
  const crossing = add('Crossing', 'kaida', 405);
  crossing.facing = 1; crossing.hp = 5;
  actor.dmgBuffUntil = game.now() + 3000;
  cast('a3', cfg.runeRecall.windupMs - 1);
  assert.equal(bolts()[0].warning, 'runeRecall');
  assert.equal(carrier.hp, hpBefore);
  advance(1);
  assert.equal(carrier.hp, hpBefore - 6, '5 detach damage gets the kebab multiplier');
  assert.equal(bolts()[0].state, 'returning');
  actor.cd.a3 = 0; cast('a3');
  assert.equal(cv().cast, null, 'cannot recall again while a return travels');
  advance(500);
  assert.equal(carrier.hp, hpBefore - 6, 'no second ray hit on the carrier');
  assert.equal(actor.kills, 1); assert.equal(crossing.dead, true);
  const hit = game.events.find(e => e.k === 'hit' && e.target.playerId === crossing.id);
  assert.equal(hit.abilityId, 'runeRecall'); assert.equal(hit.crit, false); assert.equal(hit.backstab, false);
  assert.equal(crossing.vx, 0);
  const kill = game.events.find(e => e.k === 'kill');
  assert.equal(kill.abilityId, 'runeRecall'); assert.equal(kill.player.playerId, actor.id);
});

check('Recall goes through terrain and shield; Deflect sends its damage to the shooter', () => {
  for (const parry of [false,true]) {
    const { game, actor, add, cast, advance, bolts } = arena();
    cast('a1', 1800);
    const target = add('Defender', parry ? 'kaida' : 'cleo', 730);
    target.facing = 1; // faces the returning bolt, away from its owner
    game.layout.platforms.push(wall);
    cast('a3', 170); game.action(target, parry ? 'a2' : 'a3'); advance(900);
    assert.equal(target.hp, hp);
    const reflectedHit = game.events.find(e => e.k === 'hit' && e.abilityId === 'deflect' && e.player.playerId === target.id);
    if (parry) {
      assert.equal(bolts()[0].state, 'lodged');
      assert.ok(actor.hp < hp, 'the returned bolt damages its original shooter');
      assert.equal(bolts()[0].ownerId, actor.id);
      assert.ok(reflectedHit);
    } else {
      assert.equal(target.shieldCharges, 2);
      assert.deepEqual(bolts(), [], 'shield blocks damage and return continues through terrain');
    }
  }
});

check('Recall and Break keep their warned straight line, then catch a moving owner harmlessly', () => {
  for (const ultimate of [false, true]) {
    const { game, actor, add, cast, advance, bolts, cv } = arena();
    if (ultimate) cast('a5', cfg.constellationBreak.activationMs);
    cast('a1', 1800);
    const crossing = add('Warned line', 'corvin', 480);
    const catchupOnly = add('Safe catchup', 'viking', 1150);
    cast(ultimate ? 'a5' : 'a3', ultimate ? cfg.constellationBreak.warningMs : cfg.runeRecall.windupMs);
    const committed = bolts()[0];
    assert.equal(committed.targetX, actor.x + PLAYER.w / 2);
    assert.equal(committed.targetY, actor.y + PLAYER.h / 2);
    actor.x = 1300;
    advance(150);
    const straight = bolts()[0];
    assert.ok(straight.x < committed.x, 'the damaging return must not turn toward the new owner position');
    assert.ok(straight.y < committed.y && straight.y > committed.targetY);
    assert.equal(straight.targetX, committed.targetX);
    assert.equal(straight.f, -1);
    advance(900);
    const abilityId = ultimate ? 'constellationBreak' : 'runeRecall';
    assert.equal(game.events.filter(e => e.k === 'hit' && e.abilityId === abilityId).length, 1);
    const catching = bolts()[0];
    assert.equal(catching.returnKind, 'auto', 'only the warned segment can damage');
    assert.equal(catching.targetX, undefined, 'late snapshots identify the harmless homing segment');
    assert.equal(catching.f, 1);
    assert.equal(crossing.hp, hp - (ultimate ? 12 : 10));
    assert.equal(catchupOnly.hp, hp);
    advance(1000);
    assert.deepEqual(bolts(), []);
    assert.deepEqual(cv().chamber, allLoaded);
    assert.equal(catchupOnly.hp, hp, 'the final catch-up crosses enemies without damage');
  }
});

check('Three simultaneous returns produce identical hit order when storage is shuffled', () => {
  function replay(reverse) {
    const { game, actor, add, cast, advance } = arena();
    cast('a1', 1400); cast('a2', 1600); cast('a1', 1800);
    if (reverse) actor.corvin.bolts.reverse();
    add('A', 'corvin', 430); add('B', 'diora', 460);
    cast('a3', 150); advance(900);
    const hits = game.events.filter(e => e.k === 'hit').map(e => [e.target.name,e.t,e.amount]);
    assert.equal(hits.length, 6);
    return hits;
  }
  assert.deepEqual(replay(false), replay(true));
});

check('Returning bolts preserve motion of an airborne enemy', () => {
  const { add, cast, advance, game } = arena();
  cast('a1', 1800);
  const runner = add('Runner', 'corvin', 470);
  cast('a3', cfg.runeRecall.windupMs + 520);
  runner.vx = 2; runner.vy = -3; runner.onGround = false;
  advance(10);
  assert.ok(game.events.some(e => e.k === 'hit' && e.abilityId === 'runeRecall'));
  assert.equal(runner.vx, 2 * PLAYER.airFriction);
  assert.equal(runner.vy, -3 + PLAYER.gravity);
});

check('Lethal Deflect counter aborts remaining lines during detachment and Break', () => {
  for (const id of ['runeRecall','constellationBreak']) {
    const { game, actor, add, cast, advance, bolts } = arena();
    if (id === 'constellationBreak') cast('a5', 350);
    const target = add('Counter', 'kaida', 247);
    cast('a1', 650); cast('a2', 700);
    // Viper now shoves the target away. Re-enter counter range before testing
    // the lethal close Deflect, rather than relying on the old small impulse.
    actor.x = target.x - 47;
    assert.ok(Math.abs(actor.x - target.x) < ABILITY_TUNING.kaida.deflect.counterRange);
    actor.hp = 1;
    target.facing = 1;
    const before = target.hp;
    if (id === 'runeRecall') {
      cast('a3', 120); game.action(target, 'a2'); advance(60);
    } else {
      cast('a5', 220); game.action(target, 'a2'); advance(40);
    }
    assert.ok(actor.dead, 'caster died to the close counter');
    assert.deepEqual(bolts(), []);
    advance(1000);
    assert.equal(target.hp, before);
    assert.equal(target.kills, 1);
  }
});

check('Viper pushes 120 px in either direction despite movement input, ground friction or airborne motion', () => {
  for (const facing of [-1, 1]) for (const direction of [-1, 0, 1]) for (const airborne of [false, true]) {
    const { game, actor, add, cast, advance } = arena();
    actor.x = 700; actor.facing = facing;
    const target = add('Shoved target', 'viking', actor.x + facing * 200);
    cast('a1');
    while (target.hp === hp && game.now() < 100500) advance(10);
    assert.ok(target.hp < hp, 'the real Viper projectile hit');
    const startX = target.x;
    if (airborne) Object.assign(target, { y: 300, vy: 0, onGround: false });
    game.setMove(target, direction < 0, direction > 0);
    advance(250);
    assert.ok(Math.abs(target.x - startX - facing * 120) < 0.001, 'input and friction do not shorten the shove');
    assert.equal(target.knockback, null, 'the timed shove finishes');
    assert.equal(target.vx, 0, 'there is no extra horizontal slide');
    assert.ok(target.viperSlows.has(actor.id), 'the slow survives the shove');
    if (airborne) assert.equal(target.onGround, false);
    if (!direction) {
      advance(100);
      assert.equal(target.x, startX + facing * 120);
    } else {
      advance(100);
      assert.equal(Math.sign(target.vx), direction, 'normal movement resumes');
    }
  }
});

check('Viper shove stops at arena edges and is cleared by death, reset or Blink', () => {
  for (const facing of [-1, 1]) for (const ending of ['edge', 'death', 'reset', 'blink']) {
    const { game, actor, add, cast, advance } = arena();
    actor.x = 700; actor.facing = facing;
    const target = add('Shoved target', 'cleo', actor.x + facing * 200);
    cast('a1');
    while (target.hp === hp && game.now() < 100500) advance(10);
    assert.ok(target.knockback, 'the real Viper hit started its shove');
    if (ending === 'edge') {
      target.x = facing < 0 ? 5 : game.world.w - PLAYER.w - 5;
      advance(250);
      assert.equal(target.x, facing < 0 ? 0 : game.world.w - PLAYER.w);
      assert.equal(target.vx, 0);
    } else if (ending === 'death') game.kill(target, actor.id);
    else if (ending === 'reset') game.resetPlayerAt(target, { x: 900, y: 656 });
    else game.action(target, 'a2');
    assert.equal(target.knockback, null, ending + ' clears the timed shove');
  }
});

check('Both shots fire immediately in the current direction and turning afterwards cannot redirect them', () => {
  for (const slot of ['a1', 'a2']) for (const facing of [-1, 1]) {
    const { game, actor, add, cast, advance } = arena();
    const left = add('Left target', 'viking', 80);
    const right = add('Right target', 'viking', 400);
    actor.facing = facing;
    cast(slot);
    const id = ABILITIES.corvin[slot].id;
    assert.equal(cfg[id].windupMs, 0);
    assert.match(ABILITIES.corvin[slot].desc, /^Instantly fire/);
    assert.equal(actor.corvin.cast, null, 'no pending cast before the next game update');
    assert.equal(actor.corvin.bolts.find(b => b.state === 'flying').f, facing);
    assert.equal(actor.cd[slot], game.now() + ABILITIES.corvin[slot].cooldown);
    assert.equal(actor.stats.abilityUses[id], 1);
    assert.equal(game.events.filter(e => e.k === 'ability_use' && e.abilityId === id).length, 1);
    cast(slot);
    assert.equal(actor.stats.abilityUses[id], 1, 'cooldown rejects an immediate repeat');
    assert.equal(actor.corvin.bolts.filter(b => b.state === 'flying').length, 1);
    actor.input.left = facing === 1;
    actor.input.right = facing === -1;
    advance(10);
    actor.input.left = actor.input.right = false;
    assert.equal(actor.facing, -facing);
    assert.equal(actor.corvin.bolts.find(b => b.state === 'flying').f, facing);
    advance(180);
    assert.ok((facing === -1 ? left : right).hp < hp);
    assert.equal((facing === -1 ? right : left).hp, hp);
    assert.ok(game.fx.some(fx => fx.k === 'corvin_fire' && fx.f === facing));
  }
});

check('Instant shots require ammunition and a free actor; stun or pull after firing cannot cancel the bolt', () => {
  for (const slot of ['a1', 'a2']) for (const reason of ['empty', 'stun', 'harpoon']) {
    const { game, actor, add, cast, advance, cv, bolts } = arena();
    const target = add('Opponent', 'viking', 380);
    const before = cv().chamber;
    if (reason === 'empty') for (const b of actor.corvin.bolts) b.state = 'returning';
    else if (reason === 'stun') game.stun(actor, 1000, game.now());
    else game.grab(actor, target, game.now());
    cast(slot);
    assert.equal(actor.cd[slot], 0);
    assert.equal(actor.stats.abilityUses[ABILITIES.corvin[slot].id], undefined);
    assert.equal(actor.corvin.cast, null);
    assert.equal(bolts().some(b => b.state === 'flying'), false);
    if (reason !== 'empty') assert.deepEqual(cv().chamber, before);

    if (reason === 'empty') continue;
    const released = arena();
    const enemy = released.add('Opponent', 'viking', 380);
    released.cast(slot);
    if (reason === 'stun') released.game.stun(released.actor, 1000, released.game.now());
    else released.game.grab(released.actor, enemy, released.game.now());
    released.advance(cfg[ABILITIES.corvin[slot].id].travelMs);
    assert.ok(enemy.hp < hp, 'the released bolt still hits');
    assert.equal(released.actor.stats.abilityUses[ABILITIES.corvin[slot].id], 1);
  }
});

check('An airborne Boltstep lands safely on an uphill arch without cancelling upward momentum', () => {
  for (const rising of [false, true]) {
    const { game, actor, cast, advance, cv } = arena();
    cast('a1', 1800);
    const anchor = actor.corvin.bolts.find(b => b.state === 'lodged');
    Object.assign(anchor, { x: 320, y: 670, carrierId: 0 });
    const arch = { x: 300, y: 700, w: 500, h: 20, archRise: 25, bridge: true };
    game.layout.platforms = [arch];
    Object.assign(actor, { x: 200, y: 500, vx: 5, vy: rising ? -20 : 2, onGround: false });
    actor.input.right = true;
    cast('a4', cfg.boltstep.windupMs);
    assert.equal(cv().stepSeq, 1);
    assert.equal(actor.onGround, !rising);
    assert.equal(actor.vx, 5, 'teleport retains the horizontal impulse');
    assert.equal(actor.vy < 0, rising, 'teleport retains the vertical impulse');
    advance(10);
    if (rising) {
      assert.equal(actor.onGround, false);
      assert.ok(actor.vy < 0);
    } else {
      assert.equal(actor.onGround, true, 'the next tick follows the rising bridge instead of falling through it');
      assert.ok(Math.abs(actor.y + PLAYER.h - platformSurfaceY(arch, actor.x + PLAYER.w / 2)) < 0.001);
    }
  }
});

check('Boltstep reaches 200% farther and rejects anchors beyond 1560 px', () => {
  assert.equal(cfg.boltstep.range, 1560);
  assert.match(ABILITIES.corvin.a4.desc, /within 1560 px/);
  for (const distance of [521, 1560, 1561]) {
    const { game, actor, add, cast, cv } = arena({
      platforms: [{ ...floor, w: 2400 }], world: { w: 2400, h: 900 },
    });
    const carrier = add('Carrier', 'viking', 400);
    cast('m1', cfg.basicBolt.travelMs + tick);
    const anchor = actor.corvin.bolts.find(b => b.carrierId === carrier.id);
    assert.ok(anchor);
    Object.assign(carrier, { x: actor.x + distance, y: actor.y, vx: 0, vy: 0, onGround: true });
    const inRange = distance <= 1560;
    assert.equal(cv().anchorId, inRange ? anchor.id : 0);
    assert.equal(cv().anchorSafe, inRange);
    const fromX = actor.x;
    cast('a4', cfg.boltstep.windupMs);
    assert.equal(cv().stepSeq, inRange ? 1 : 0);
    assert.equal(anchor.state, inRange ? 'loaded' : 'lodged');
    assert.equal(actor.cd.a4 > game.now(), inRange);
    assert.equal(actor.stats.abilityUses.boltstep ?? 0, inRange ? 1 : 0);
    if (inRange) assert.ok(actor.x >= fromX + distance, 'teleport reaches the distant carrier');
    else assert.equal(actor.x, fromX);
  }
});

check('Boltstep rechecks its extended range after the windup', () => {
  const { game, actor, add, cast, advance, cv } = arena({
    platforms: [{ ...floor, w: 2400 }], world: { w: 2400, h: 900 },
  });
  const carrier = add('Carrier', 'viking', 400);
  cast('m1', cfg.basicBolt.travelMs + tick);
  const anchor = actor.corvin.bolts.find(b => b.carrierId === carrier.id);
  Object.assign(carrier, { x: actor.x + 1559, y: actor.y, vx: 0, vy: 0, onGround: true });
  cast('a4');
  assert.equal(actor.corvin.cast?.id, 'boltstep');
  carrier.x += 2;
  const fromX = actor.x;
  advance(cfg.boltstep.windupMs);
  assert.equal(actor.x, fromX);
  assert.equal(cv().stepSeq, 0);
  assert.equal(anchor.state, 'lodged');
  assert.equal(actor.cd.a4, 0);
  assert.equal(actor.stats.abilityUses.boltstep ?? 0, 0);
});

check('Boltstep picks the newest in range, revalidates the standing surface and consumes that bolt only', () => {
  const { game, actor, add, cast, advance, bolts, cv } = arena({ platforms: [floor, wall] });
  cast('a2', 1500);
  const carrier = add('Carrier', 'viking', 395);
  cast('a1', 1300);
  const anchor = bolts().find(b => b.carrierId);
  assert.equal(cv().anchorId, anchor.id); assert.equal(cv().anchorSafe, true);
  const hpBefore = carrier.hp;
  cast('a4', 100);
  const blocker = add('Blocker', 'diora', carrier.x + PLAYER.w, 'cleo');
  advance(150);
  assert.equal(actor.cd.a4, 0); assert.equal(cv().anchorSafe, false);
  assert.equal(actor.x, 200); assert.equal(carrier.hp, hpBefore);
  game.removePlayer(blocker.id);
  cast('a4', 210);
  actor.vx = 4;
  advance(10);
  assert.ok(actor.x >= carrier.x + PLAYER.w - 0.01);
  assert.ok(actor.vx > 0, 'teleport preserves an existing impulse');
  assert.equal(carrier.hp, hpBefore - cfg.boltstep.detachDamage);
  assert.equal(actor.invulnUntil, 0);
  assert.equal(cv().stepSeq, 1);
  assert.equal(bolts().length, 1); assert.equal(bolts()[0].carrierId, 0);
  assert.equal(game.playerOverlappingAt(actor, actor.x, actor.y), null);
});

check('Recall and Boltstep windups can be interrupted with 35% rounded cooldown and no ammunition use', () => {
  for (const reason of ['stun','harpoon']) for (const slot of ['a3','a4']) {
    const { game, actor, add, cast, cv } = arena();
    const target = add('Opponent', 'viking', 380);
    if (slot === 'a3' || slot === 'a4') cast('a1', 1300);
    const before = cv().chamber;
    cast(slot, 30);
    assert.equal(cv().cast, ABILITIES.corvin[slot].id);
    if (reason === 'stun') game.stun(actor, 1000, game.now());
    else { game.grab(actor, target, game.now()); game.update(); }
    const penalty = Math.round(ABILITIES.corvin[slot].cooldown * 0.35 / 50) * 50;
    assert.equal(actor.cd[slot] - game.now(), penalty);
    assert.equal(cv().cast, null); assert.deepEqual(cv().chamber, before);
    cast(slot); assert.equal(cv().cast, null);
  }
});

check('Shots and Recall continue through stun, owner death cancels them, respawn reloads, replacement resets', () => {
  const { game, actor, add, cast, advance, cv, bolts } = arena();
  cast('a1', cfg.quickBolt.windupMs);
  game.stun(actor, 800, game.now()); advance(900);
  assert.equal(bolts()[0].state, 'lodged');
  const target = add('Return target', 'viking', 560);
  cast('a3', 180); game.stun(actor, 500, game.now()); advance(600);
  assert.ok(target.hp < hp); assert.equal(bolts()[0].state, 'returning');
  game.kill(actor, target.id); assert.deepEqual(bolts(), []); assert.deepEqual(cv().chamber, []);
  advance(PLAYER.respawnMs); assert.deepEqual(cv().chamber, allLoaded);
  cast('a5'); cast('a1', 400);
  game.removePlayer(actor.id);
  const replacement = add('Reconnect', 'corvin', 210, 'cleo');
  const snap = game.snapshot();
  assert.deepEqual(snap.players.find(p => p.i === replacement.id).cv.chamber, allLoaded);
  assert.equal(snap.bolts, undefined, 'replacement cannot inherit the prior player’s bolts');
  game.reset(); assert.equal(game.snapshot().bolts, undefined);
});

check('Eight-shot ultimate, unlimited enemy hits, piercing falloff and physical reload', () => {
  const { game, actor, add, cast, advance, bolts, cv } = arena();
  cast('a1', 1700);
  cast('a5'); assert.equal(cv().chamber.length, 8);
  assert.deepEqual(bolts(), [], 'activation takes back all old bolts harmlessly');
  advance(cfg.constellationBreak.activationMs);
  for (let i = 0; i < 8; i++) cast('m1', MELEE.cooldown);
  advance(cfg.basicBolt.travelMs);
  assert.equal(bolts().length, 8);
  assert.ok(bolts().every(b => b.state === 'lodged' && b.y === floor.y));
  cast('a3'); assert.equal(actor.cd.a3, 0);
  const first = add('First', 'viking', 800);
  const second = add('Second', 'viking', 600);
  const third = add('Third', 'viking', 470);
  const ally = add('Ally', 'cleo', 700, 'cleo');
  assert.equal(cv().canBreak, true);
  cast('a5', cfg.constellationBreak.warningMs - 10);
  assert.ok(bolts().every(b => b.warning === 'constellationBreak'));
  assert.equal(first.hp, hp);
  advance(20);
  const live = game.snapshot();
  assert.equal(live.bolts.length, 8);
  assert.ok(live.bolts.every(b => b.ownerId === actor.id && b.returnKind === 'constellationBreak'));
  assert.equal(new Set(live.bolts.map(b => b.id)).size, 8);
  advance(1000);
  const hits = game.events.filter(e => e.k === 'hit' && e.abilityId === 'constellationBreak');
  assert.equal(hits.length, 24);
  assert.deepEqual([first.hp, second.hp, third.hp], [hp - 8 * 12, hp - 8 * 8, hp - 8 * 6]);
  assert.equal(ally.hp, hp);
  assert.deepEqual(cv().chamber, allLoaded); assert.deepEqual(bolts(), []);
  assert.equal(actor.stats.abilityUses.constellationBreak, 1, 'recast is part of the same ultimate');
  assert.ok(actor.cd.a5 > game.now() + 50000);
});

check('Each ultimate bolt rolls one base damage then loses 30% per passed enemy', () => {
  let rolls = 0;
  const { add, cast, advance } = arena({ rng: () => rolls++ % 2 ? 0.999 : 0 });
  cast('a5', cfg.constellationBreak.activationMs);
  cast('m1', cfg.basicBolt.travelMs + 10);
  const first = add('First', 'viking', 800);
  const second = add('Second', 'viking', 600);
  const third = add('Third', 'viking', 470);
  rolls = 0;
  cast('a5', cfg.constellationBreak.warningMs);
  advance(1000);
  assert.deepEqual([hp - first.hp, hp - second.hp, hp - third.hp], [10, 7, 5]);
});

check('Ultimate increases movement speed by 30% only during its active phase', () => {
  const { game, actor, add, cast, advance } = arena();
  add('Distant enemy', 'viking', 1350);
  game.setMove(actor, false, true);
  advance(300);
  assert.equal(actor.vx, PLAYER.maxSpeed);
  cast('a5', cfg.constellationBreak.activationMs);
  advance(300);
  assert.equal(actor.vx, PLAYER.maxSpeed * cfg.constellationBreak.speedMul);
  actor.x = 200;
  advance(actor.corvin.ultUntil - game.now() + 20);
  actor.x = 200;
  advance(100);
  assert.equal(actor.vx, PLAYER.maxSpeed);
});

check('Ultimate phase survives stun, expires automatically, and death cancels warned damage', () => {
  for (const kill of [false,true]) {
    const { game, actor, add, cast, advance, bolts } = arena();
    cast('a5', 350); cast('a2', 1900);
    const enemy = add('Crossing', 'viking', 450);
    game.stun(actor, 7500, game.now()); cast('a1');
    advance(actor.corvin.ultUntil - game.now());
    assert.equal(bolts()[0].warning, 'constellationBreak');
    if (kill) game.kill(actor, 0);
    advance(1200);
    assert.equal(enemy.hp, kill ? hp : hp-12);
    assert.equal(actor.stats.abilityUses.quickBolt, undefined);
  }
});

check('Fine tuning changes descriptions and observable combat; outgoing shots allow crit and backstab', () => {
  tuned(cfg.quickBolt, { damageMin: 20, damageMax: 20, slowMs: 2000, speedMul: 0.75, range: 450 }, () => {
    const { actor, add, cast, game } = arena({ rng: () => 0 });
    const target = add('Back exposed', 'viking', 390); target.facing = 1;
    assert.match(ABILITIES.corvin.a1.desc, /450 px.*20–20 damage.*25% for 2s/);
    cast('a1', 1300);
    const hit = game.events.find(e => e.k === 'hit');
    assert.ok(hit.crit && hit.backstab, 'outbound uses the normal damage path');
    assert.equal(hit.player.playerId, actor.id);
    assert.ok(hit.amount > 30);
    assert.ok(target.viperSlows.get(actor.id) <= game.now() + 2000);
  });
});

check('Close Q shots and Lever Hook chain into all shared combo finishers', () => {
  for (const combo of COMBO.list) {
    const { game, actor, add, advance, cv } = arena();
    const target = add('Combo target', 'viking', 235);
    for (const slot of combo.seq) {
      Object.assign(target, { x: 235, y: 656, vx: 0, vy: 0, onGround: true });
      target.history.length = 0;
      game.action(actor, slot);
      advance(MELEE.cooldown);
    }
    const hit = game.events.find(e => e.k === 'hit' && e.comboId === combo.id);
    assert.ok(hit, combo.name + ' hit is attributed');
    const tuning = combo.seq.at(-1) === 'm1' ? cfg.basicBolt : MELEE;
    const normal = Math.floor(tuning.damageMin + 0.5 * (tuning.damageMax - tuning.damageMin + 1));
    assert.equal(hit.amount, Math.round(normal * combo.finisherMul));
    assert.equal(cv().chamber.filter(state => state === 'lodged').length, combo.seq.filter(slot => slot === 'm1').length);
  }
});

check('Performance AI selects Viper, Threading, a crossing Recall, defensive Boltstep and staged Break', () => {
  const { game, actor, add, cast, advance } = arena();
  const a = add('First', 'corvin', 410);
  assert.equal(game.useNextBotAbility(actor, game.now()), true);
  assert.ok(actor.corvin.bolts.some(b => b.state === 'flying' && b.shot === 'quickBolt'));
  advance(1300);
  const b = add('Second', 'viking', 500);
  actor.cd.a3 = game.now() + 2000;
  game.useNextBotAbility(actor, game.now());
  assert.ok(actor.corvin.bolts.some(b => b.state === 'flying' && b.shot === 'threadingShot'));
  advance(1600);
  actor.cd.a3 = 0;
  game.useNextBotAbility(actor, game.now()); assert.equal(actor.corvin.cast.id, 'runeRecall');
  advance(1000);
  actor.cd.a1 = actor.cd.a2 = game.now() + 2000;
  game.useNextBotAbility(actor, game.now()); assert.ok(actor.corvin.ultUntil > game.now());
  advance(6300);
  game.useNextBotAbility(actor, game.now()); assert.ok(actor.corvin.breaking);
  advance(400);
  a.x = b.x = 1350; actor.x = 300; actor.facing = -1;
  cast('a1', 1400); a.x = 355;
  game.useNextBotAbility(actor, game.now()); assert.equal(actor.corvin.cast.id, 'boltstep');
});

check('Performance bot fires basic Q shots at visible distant enemies', () => {
  for (const blocked of [false, true]) {
    const { game, actor, add, bolts } = arena({ platforms: blocked ? [floor, wall] : [floor] });
    add('Distant target', 'viking', blocked ? 650 : 500);
    Object.assign(actor, { bot: true, botMode: 'combat', nextBotAbilityAt: Infinity, nextBotActionAt: 0 });
    game.driveCombatBot(actor, game.now());
    assert.equal(bolts().length, blocked ? 0 : 1);
    assert.equal(actor.cd.m1 > game.now(), !blocked);
  }
});

check('Performance bots reserve late auto-return, recover empty chamber and require visibility for ultimate', () => {
  {
    const { game, actor, add } = arena({ platforms: [floor, wall] });
    const enemy = add('Hidden', 'viking', 650);
    assert.equal(game.useNextBotAbility(actor, game.now()), false);
    enemy.x = 390; enemy.y -= 80;
    assert.equal(game.useNextBotAbility(actor, game.now()), true);
    assert.ok(actor.corvin.ultUntil > game.now());
  }
  for (const nearAuto of [false,true]) {
    const { game, actor, cast, add, advance } = arena();
    for (let i = 0; i < cfg.physicalBolts; i++) cast('m1', MELEE.cooldown);
    advance(cfg.basicBolt.travelMs);
    if (nearAuto) advance(4300);
    const enemy = add('Different level', 'diora', 900); enemy.y -= 180;
    actor.cd.a5 = game.now() + 500;
    const used = game.useNextBotAbility(actor, game.now());
    assert.equal(used, !nearAuto);
    assert.equal(actor.corvin.cast?.id, nearAuto ? undefined : 'runeRecall');
  }
});

console.log('CORVIN OK: ' + cases.length + ' in-memory combat, lifecycle, snapshot, tuning and bot scenarios');
