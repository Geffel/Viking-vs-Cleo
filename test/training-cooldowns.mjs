import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { ABILITIES, ABILITY_TUNING, GAME_MODES, PLAYER, TICK_MS, TRAINING } from '../shared/constants.js';

const cap = TRAINING.abilityCooldownMs;

for (const [team, abilities] of Object.entries(ABILITIES)) {
  for (const [slot, ability] of Object.entries(abilities)) {
    let now = 100_000;
    const game = new Game({
      clock: () => now, rng: () => 0.5, gameMode: GAME_MODES.freeForAll, abilityCooldownCap: cap,
      ...(team === 'corvin' ? { layout: {
        platforms: [{ x: 0, y: 700, w: 1600, h: 200, ground: true }],
        spawns: { cleo: [{ x: 400, y: 700 - PLAYER.h }], viking: [{ x: 800, y: 700 - PLAYER.h }] },
        powerupSpawns: [],
      } } : {}),
    });
    const player = game.addPlayer('Training tester', team);
    player.invulnUntil = 0;
    if (team === 'corvin') {
      Object.assign(player, { x: 400, y: 700 - PLAYER.h, onGround: true, facing: 1 });
      if (['runeRecall', 'boltstep'].includes(ability.id)) {
        const target = game.addPlayer('Bolt carrier', 'viking');
        Object.assign(target, { x: 500, y: player.y, onGround: true, invulnUntil: 0 });
        game.action(player, 'a1');
        const setupTicks = Math.ceil((ABILITY_TUNING.corvin.quickBolt.windupMs + 200) / TICK_MS);
        for (let tick = 0; tick < setupTicks; tick++) { now += TICK_MS; game.update(); }
      }
    }
    game.action(player, slot);
    if (ability.id === 'sunFire') game.releaseAction(player, slot);
    if (team === 'corvin' && ABILITY_TUNING.corvin[ability.id].windupMs) {
      now += ABILITY_TUNING.corvin[ability.id].windupMs + 0.001;
      game.update();
    }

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
