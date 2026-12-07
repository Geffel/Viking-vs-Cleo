import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { FIGHTER_IMPLEMENTATIONS } from '../server/fighters.js';
import { ABILITIES, ABILITY_TUNING, FIGHTER_IDS, PLAYER, TICK_MS } from '../shared/constants.js';

assert.deepEqual(Object.keys(FIGHTER_IMPLEMENTATIONS).sort(), [...FIGHTER_IDS].sort(), 'every registered fighter needs a server implementation');

function scenario(fighter = 'kaida') {
  let elapsed = 0;
  const g = new Game({
    clock: () => 100000 + elapsed, rng: () => 0.5,
    layout: {
      platforms: [{ x: 0, y: 700, w: 1600, h: 200, ground: true }],
      spawns: { cleo: [{ x: 400, y: 656 }], viking: [{ x: 800, y: 656 }] },
      powerupSpawns: [],
    },
  });
  const actor = g.addPlayer('Actor', fighter, { battleTeam: 'cleo' });
  const enemy = g.addPlayer('Enemy', fighter, { battleTeam: 'viking' });
  Object.assign(actor, { x: 400, y: 656, facing: 1, onGround: true, invulnUntil: 0 });
  Object.assign(enemy, { x: 450, y: 656, facing: -1, onGround: true, invulnUntil: 0 });
  return {
    g, actor, enemy,
    advance(ms) {
      const start = elapsed;
      for (let tick = 1; tick <= Math.ceil(ms / TICK_MS); tick++) {
        elapsed = start + Math.min(ms, tick * TICK_MS);
        g.update();
      }
    },
  };
}

function withTuning(id, changes, run) {
  const cfg = ABILITY_TUNING.kaida[id];
  const previous = { ...cfg };
  try { Object.assign(cfg, changes); run(); }
  finally { Object.assign(cfg, previous); }
}

for (const fighter of FIGHTER_IDS) {
  const { g, actor } = scenario(fighter);
  assert.equal(g.useAbility(actor, 'missing-ability', g.now()), false);
  assert.equal(actor.stats.damageDealt, 0);
}

// Change tuning in memory and observe combat, not just projectile properties:
// this fails if a future edit puts the numbers back into implementation code.
withTuning('crescentCut', { damageMin: 37, damageMax: 37 }, () => {
  const { g, actor, enemy, advance } = scenario();
  assert.match(ABILITIES.kaida.a1.desc, /44–44 damage/);
  g.action(actor, 'a1'); advance(200);
  assert.equal(enemy.hp, PLAYER.maxHp - 44);
});

withTuning('windStep', { range: 60, speed: 5, damageMin: 23, damageMax: 23 }, () => {
  const { g, actor, enemy, advance } = scenario();
  assert.match(ABILITIES.kaida.a3.desc, /28–28 damage/);
  g.action(actor, 'a3'); advance(500);
  assert.equal(actor.x, 460, 'dash distance follows tuning');
  assert.equal(enemy.hp, PLAYER.maxHp - 28);
});

withTuning('deflect', { counterRange: 60, stunMs: 360, damageMin: 17, damageMax: 17 }, () => {
  const { g, actor, enemy, advance } = scenario();
  g.action(actor, 'a2'); g.action(enemy, 'm1'); advance(100);
  assert.equal(actor.hp, PLAYER.maxHp);
  assert.equal(enemy.hp, PLAYER.maxHp - 20);
  assert.ok(enemy.stunnedUntil > g.now() + 300, 'counter stun duration follows tuning');
});

withTuning('silentHorizon', { prepareMs: 200, range: 80, speed: 10, damageMin: 33, damageMax: 33, interruptedCooldownMs: 3000 }, () => {
  const { g, actor, enemy, advance } = scenario();
  g.action(actor, 'a5'); advance(100);
  assert.equal(actor.x, 400, 'preparation holds position');
  advance(150);
  assert.equal(g.snapshot().players.find(p => p.i === actor.id).ka.preparing, false, 'network pose uses the same preparation time');
  advance(500);
  assert.equal(actor.x, 480);
  assert.equal(enemy.hp, PLAYER.maxHp - 40);

  const interrupted = scenario();
  interrupted.g.action(interrupted.actor, 'a5'); interrupted.advance(100);
  interrupted.g.stun(interrupted.actor, 1000, interrupted.g.now()); interrupted.advance(TICK_MS);
  assert.equal(interrupted.actor.cd.a5, interrupted.g.now() + 3000, 'interruption cap follows tuning');
});

console.log('FIGHTER MODULES OK: roster coverage, rejected unknown abilities, tuning controls actual damage, movement, parry and interruption/network timing');
