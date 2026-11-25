import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ABILITIES, GAME_MODES, TRAINING } from '../shared/constants.js';

const cap = TRAINING.abilityCooldownMs;

for (const [team, abilities] of Object.entries(ABILITIES)) {
  for (const [slot, ability] of Object.entries(abilities)) {
    let now = 100_000;
    const game = new Game({ clock: () => now, rng: () => 0.5, gameMode: GAME_MODES.freeForAll, abilityCooldownCap: cap });
    const player = game.addPlayer('Training tester', team);
    player.invulnUntil = 0;
    game.action(player, slot);
    if (ability.id === 'sunFire') game.releaseAction(player, slot);

    const expected = Math.min(ability.cooldown, cap);
    const remaining = game.snapshot().players.find((entry) => entry.i === player.id).cd[slot];
    assert.equal(remaining, expected, `${team} ${ability.name} should use the training cooldown`);

    if (ability.id === 'windStep') {
      assert.equal(player.windStepRecharges[0], now + cap, 'Wind step charge should recharge after the training cooldown');
      now += cap;
      game.update();
      assert.equal(game.snapshot().players.find((entry) => entry.i === player.id).wc, ability.charges);
    }
  }
}

{
  let now = 100_000;
  const game = new Game({ clock: () => now, gameMode: GAME_MODES.freeForAll, abilityCooldownCap: cap });
  const player = game.addPlayer('Interrupted Kaida', 'kaida');
  const enemy = game.addPlayer('Opponent', 'viking');
  game.action(player, 'a5');
  now += 100;
  game.stun(player, 500, now, { source: enemy, cause: 'test' });
  game.update();
  assert.ok(game.snapshot().players.find((entry) => entry.i === player.id).cd.a5 <= cap,
    'Interrupted Silent horizon must stay within the training cooldown');
}

console.log('TRAINING COOLDOWNS OK: every ability, Wind step charge, and interrupted Silent horizon use the training cap');
