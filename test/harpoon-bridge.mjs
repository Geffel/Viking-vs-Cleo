import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { PLAYER, SAKURA_BRIDGE_MAP, TICK_MS, platformSurfaceY } from '../shared/constants.js';

const bridge = SAKURA_BRIDGE_MAP.platforms.find((platform) => platform.bridge);

function runPull(pullerX, targetX) {
  let now = 100_000;
  const game = new Game({ clock: () => now, rng: () => 1, layout: SAKURA_BRIDGE_MAP, mapId: 'sakura_bridge' });
  const viking = game.addPlayer('Viking', 'viking');
  const target = game.addPlayer('Target', 'cleo');
  for (const [player, x] of [[viking, pullerX], [target, targetX]]) {
    player.x = x;
    player.y = platformSurfaceY(bridge, x + PLAYER.w / 2) - PLAYER.h;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.invulnUntil = 0;
    player.history.length = 0;
  }
  viking.facing = Math.sign(targetX - pullerX);
  game.action(viking, 'a4');
  let hooked = false;
  let groundedAtHit = false;
  let belowBridge = false;
  let firstBelow;
  for (let frame = 0; frame < 180; frame++) {
    now += TICK_MS;
    game.update();
    if (!hooked && target.pulledBy === viking.id) {
      hooked = true;
      groundedAtHit = target.onGround;
    }
    if (target.x + PLAYER.w > bridge.x && target.x < bridge.x + bridge.w) {
      const surfaceY = platformSurfaceY(bridge, target.x + PLAYER.w / 2);
      if (target.y + PLAYER.h > surfaceY + 2 && !firstBelow) {
        belowBridge = true;
        firstBelow = { frame, x: target.x, feet: target.y + PLAYER.h, surfaceY, vy: target.vy, onGround: target.onGround, pulledUntil: target.pulledUntil };
      }
    }
    if (hooked && !target.pulledUntil) break;
  }
  assert.ok(hooked, `harpoon should hit from ${pullerX} to ${targetX}`);
  assert.ok(groundedAtHit, `harpoon hit lifted grounded target from ${targetX}`);
  assert.equal(belowBridge, false, `target went under bridge from ${targetX} toward ${pullerX}: ${JSON.stringify(firstBelow)}`);
  assert.equal(target.dead, false, `target died after pull from ${targetX} toward ${pullerX}`);
}

for (const [pullerX, targetX] of [[1300, 1700], [1900, 1500], [1380, 1810], [1820, 1380]]) {
  runPull(pullerX, targetX);
}

console.log('HARPOON BRIDGE OK: hooked players stay on Sakura Bridge from both sides');
