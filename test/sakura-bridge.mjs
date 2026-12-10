import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { FIGHTER_IDS, PLAYER, SAKURA_BRIDGE_MAP, TICK_MS, platformSurfaceY } from '../shared/constants.js';

const bridge = SAKURA_BRIDGE_MAP.platforms.find(p => p.bridge);
const surface = p => platformSurfaceY(bridge, p.x + PLAYER.w / 2);
let cases = 0;

function scenario(fighter, x) {
  let now = 100_000;
  const game = new Game({ clock: () => now, rng: () => 1, layout: SAKURA_BRIDGE_MAP });
  const player = game.addPlayer('Bridge tester', fighter, { battleTeam: 'cleo' });
  Object.assign(player, { x, vx: 0, vy: 0, onGround: true, invulnUntil: 0 });
  player.y = surface(player) - PLAYER.h;
  return { game, player, step() { now += TICK_MS; game.update(); } };
}

const failures = [];
function check(label, run) {
  cases++;
  try { run(); } catch (error) { failures.push(`${label}: ${error.message}`); }
}

for (const fighter of FIGHTER_IDS) for (const direction of [-1, 1]) {
  const x = direction === 1 ? 1380 : 1780;
  const label = `${fighter}, direction ${direction}`;

  check(`horizontal knockback: ${label}`, () => {
    const { game, player, step } = scenario(fighter, x);
    const attacker = game.addPlayer('Attacker', 'viking', { battleTeam: 'viking' });
    attacker.x = 2800;
    // A real hit clears onGround even when its knockback has no upward force.
    game.damage(player, attacker, 1, direction * 12, 0, game.now(), { knockbackMs: 180 });
    assert.equal(player.onGround, false);
    for (let frame = 0; frame < 60; frame++) {
      step();
      assert.ok(player.y + PLAYER.h <= surface(player) + 0.001,
        `fell through at x=${player.x}, feet=${player.y + PLAYER.h}, surface=${surface(player)}`);
    }
    assert.ok(player.onGround && !player.dead);
  });

  for (const offset of [-20, -10, -5, 0, 30, 80]) for (const speed of [6, 12, 16]) {
    for (const lift of [-7, -3, -1.2, -0.8, 0, 1]) check(`bridge-entry knockback offset ${offset}, speed ${speed}, lift ${lift}: ${label}`, () => {
      const start = bridge.x + offset;
      const { game, player, step } = scenario(fighter, direction === 1 ? start :
        SAKURA_BRIDGE_MAP.world.w - PLAYER.w - start);
      // The bank can still support the fighter while its body overlaps the
      // bridge artwork. A hit must carry that contact into the rising arch.
      if (offset < 0) player.y = bridge.y - PLAYER.h;
      const attacker = game.addPlayer('Entry attacker', 'cleo', { battleTeam: 'viking' });
      attacker.x = 2800;
      game.damage(player, attacker, 1, direction * speed, lift, game.now(), { knockbackMs: 180 });
      for (let frame = 0; frame < 110; frame++) {
        step();
        if (player.x >= bridge.x && player.x + PLAYER.w <= bridge.x + bridge.w) {
          assert.ok(player.y + PLAYER.h <= surface(player) + 0.001,
            `fell through on frame ${frame}, x=${player.x}, feet=${player.y + PLAYER.h}, top=${surface(player)}, vy=${player.vy}`);
        }
        assert.equal(player.dead, false);
      }
      assert.ok(player.onGround, 'must land safely after the shove');
    });
  }

  check(`real Quick bolt hit at bank attachment: ${label}`, () => {
    const start = bridge.x - 10;
    const { game, player, step } = scenario(fighter, direction === 1 ? start :
      SAKURA_BRIDGE_MAP.world.w - PLAYER.w - start);
    player.y = bridge.y - PLAYER.h;
    const attacker = game.addPlayer('Corvin attacker', 'corvin', { battleTeam: 'viking' });
    Object.assign(attacker, { x: player.x - direction * 300, y: bridge.y - PLAYER.h,
      vx: 0, vy: 0, onGround: true, facing: direction });
    const hpBefore = player.hp;
    game.action(attacker, 'a1');
    for (let frame = 0; frame < 110; frame++) {
      step();
      if (player.x >= bridge.x && player.x + PLAYER.w <= bridge.x + bridge.w) {
        assert.ok(player.y + PLAYER.h <= surface(player) + 0.001,
          `Quick bolt pushed the victim under the bridge at x=${player.x}`);
      }
    }
    assert.ok(player.hp < hpBefore, 'the real projectile must hit the victim');
    assert.ok(player.stats.damageTaken > 0);
    assert.ok(!player.dead && player.onGround);
    assert.ok(direction === 1 ? player.x > bridge.x : player.x + PLAYER.w < bridge.x + bridge.w,
      'the projectile must push the victim off the bank onto the bridge');
  });

  check(`airborne uphill landing: ${label}`, () => {
    const { player, step } = scenario(fighter, x);
    player.y -= 0.2;
    player.onGround = false;
    player.vx = direction * PLAYER.maxSpeed;
    player.input[direction === 1 ? 'right' : 'left'] = true;
    step();
    assert.ok(player.onGround, 'must catch the rising deck on the first landing tick');
    assert.ok(Math.abs(player.y + PLAYER.h - surface(player)) < 0.001);
  });

  check(`walk across both bank seams: ${label}`, () => {
    const { player, step } = scenario(fighter, direction === 1 ? 1280 : 1890);
    player.input[direction === 1 ? 'right' : 'left'] = true;
    for (let frame = 0; frame < 150; frame++) {
      step();
      assert.ok(player.onGround && !player.dead);
      assert.ok(player.y + PLAYER.h <= surface(player) + 3);
    }
    assert.ok(direction === 1 ? player.x > 1900 : player.x < 1290);
  });

  check(`below deck stays below: ${label}`, () => {
    const { player, step } = scenario(fighter, x);
    player.y = surface(player) + bridge.h + 2;
    player.onGround = false;
    player.vx = direction * PLAYER.maxSpeed;
    player.input[direction === 1 ? 'right' : 'left'] = true;
    step();
    assert.equal(player.onGround, false, 'must not snap up through the underside');
    assert.ok(player.y + PLAYER.h > surface(player) + bridge.h);
  });

  for (const centerX of [1385, 1600, 1815]) check(`thick curved underside at ${centerX}: ${label}`, () => {
    const { player, step } = scenario(fighter, centerX - PLAYER.w / 2);
    const underside = surface(player) + 100;
    player.y = underside + 20;
    player.onGround = false;
    player.vy = -60;
    step();
    assert.equal(player.y, underside, 'upward motion must stop at the local curved underside');
    assert.equal(player.vy, 0);
    assert.equal(player.onGround, false);
  });
}

assert.deepEqual(failures, [], failures.join('\n'));
console.log(`SAKURA BRIDGE OK: ${cases} checks across all fighters, both directions, knockback, landings, seams and underside`);
