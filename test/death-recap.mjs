import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { FIGHTER_IDS, GAME_MODES, PLAYER, ABILITIES } from '../shared/constants.js';

function arena(fighter = 'viking', gameMode = GAME_MODES.teamBattle) {
  let time = 100000;
  const game = new Game({ clock: () => time, rng: () => 1, gameMode });
  const attacker = game.addPlayer('Killer <Björn>', fighter, { battleTeam: 'viking' });
  const victim = game.addPlayer('Victim', fighter, { battleTeam: 'cleo' });
  const other = game.addPlayer('Other attacker', 'corvin', { battleTeam: 'viking' });
  for (const [player, x] of [[attacker, 400], [victim, 440], [other, 380]]) {
    Object.assign(player, { invulnUntil: 0, x, y: 700, facing: -1 });
  }
  const state = () => game.snapshot().players.find(p => p.i === victim.id);
  const hit = (source = attacker, amount = 10, meta = { cause: 'melee', meleeSlot: 'm1' }) => game.damage(victim, source, amount, 0, 0, time, meta);
  const advance = ms => { time += ms; game.update(); };
  return { game, attacker, victim, other, state, hit, advance };
}

for (const mode of Object.values(GAME_MODES)) for (const fighter of FIGHTER_IDS) {
  const { game, attacker, victim, other, state, hit, advance } = arena(fighter, mode);
  for (let n = 1; n <= 6; n++) hit(n % 2 ? attacker : other, n);
  assert.equal(state().recap, undefined, 'live players do not broadcast damage history');
  victim.hp = 10;
  game.rng = () => 0;
  hit(attacker, 20, { cause: 'melee', meleeSlot: 'm2', comboId: 'crusher' });
  const snapshot = state();
  assert.equal(snapshot.d, 1);
  assert.equal(snapshot.rs, 8000);
  assert.equal(snapshot.recap.killer.name, attacker.name);
  assert.equal(snapshot.recap.killer.fighter, fighter);
  assert.deepEqual(snapshot.recap.attacks.map(h => h.damage), [3, 4, 5, 6, 30]);
  assert.equal(snapshot.recap.attacks.at(-1).comboId, 'crusher');
  assert.equal(snapshot.recap.attacks.at(-1).meleeSlot, 'm2');
  assert.deepEqual(snapshot.recap.attacks.map(h => h.crit), [false, false, false, false, true]);
  assert.equal(snapshot.recap.attacks[1].attacker.name, other.name, 'keep contributions from other attackers');
  game.removePlayer(attacker.id);
  advance(1000);
  assert.deepEqual(state().recap, snapshot.recap, 'recap remains frozen across snapshots and attacker disconnect');
  advance(7000);
  assert.equal(victim.dead, false);
  assert.equal(state().recap, undefined);
  assert.deepEqual(victim.recentDamage, [], 'respawn starts a new damage history');
  game.kill(victim, 0);
  assert.deepEqual(state().recap.attacks, [], 'a new death never inherits attacks from the former life');
  assert.equal(state().recap.killer, null);
}

{
  const { game, attacker, victim, hit, state } = arena('cleo');
  victim.invulnUntil = game.now() + 100;
  hit();
  victim.invulnUntil = 0;
  victim.shieldCharges = 1;
  victim.shieldUntil = game.now() + 100;
  hit();
  victim.dioraShieldHp = 100;
  victim.dioraShieldUntil = game.now() + 100;
  hit();
  assert.equal(victim.recentDamage.length, 0, 'protected, blocked and fully absorbed hits are not damage');
  victim.dioraShieldHp = 5;
  hit(attacker, 15, { cause: 'sunFire', abilityId: 'sunFire' });
  assert.equal(victim.recentDamage[0].damage, 10, 'show only damage after shield absorption');
  game.kill(victim, attacker.id, { cause: 'sunFire' });
  assert.equal(state().recap.attacks[0].abilityId, ABILITIES.cleo.a4.id);
}

{
  const { game, attacker, victim, hit, state } = arena();
  game.removePlayer(attacker.id);
  victim.hp = 3;
  hit(attacker, 5, { cause: 'burn', isBurnTick: true, noDamageModifiers: true });
  assert.equal(state().recap.killer.name, attacker.name, 'a lingering hit retains its disconnected owner');
  assert.equal(state().recap.attacks[0].cause, 'burn');
  assert.equal(state().recap.attacks[0].crit, false);
}

{
  const { game, victim, state } = arena();
  victim.hp = 10;
  victim.x = 400; victim.y = 700;
  game.lightning = [{ at: game.now(), x: 415, y: 744, warned: true }];
  game.updateLightning(game.now());
  assert.equal(state().recap.cause, 'lightning');
  assert.equal(state().recap.killer, null);
  assert.equal(state().recap.attacks[0].damage, 10);
  assert.equal(state().recap.attacks[0].attacker, null);
  assert.equal(state().recap.attacks[0].crit, false);
  game.reset();
  assert.deepEqual(game.snapshot().players, []);
}

console.log('DEATH RECAP OK: five bounded hits, mixed attackers, all fighters and modes, crits, shields, disconnect, environment and respawn reset');
