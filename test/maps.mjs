// Kartdata: alla kartor ska ha spelbar layout, spawnpunkter och powerup-spawns.

import { MAPS, PLAYER, TEAM_IDS, WORLD, mapLayoutFor, platformSurfaceY } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fails = [];

const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'OK  ' : 'FEL '} ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) fails.push(label);
};

const ids = MAPS.map((map) => map.id);
check('alla kartor har unika id', new Set(ids).size === ids.length, ids.join(', '));

for (const map of MAPS) {
  const layout = mapLayoutFor(map.id);
  const world = layout.world ?? WORLD;
  const ground = layout.platforms.find((pl) => pl.ground);
  const invalidPlatforms = layout.platforms.filter((pl) => !(pl.w > 0 && pl.h > 0 && pl.x >= 0 && pl.x + pl.w <= world.w && pl.y >= 0 && pl.y + pl.h <= world.h));
  const invalidSpawns = TEAM_IDS.flatMap((team) =>
    (layout.spawns[team] ?? [])
      .filter((spawn) => !(spawn.x >= 0 && spawn.x + 30 <= world.w && spawn.y >= 0 && spawn.y + 44 <= world.h))
      .map((spawn) => ({ team, ...spawn })),
  );
  const invalidPowerups = (layout.powerupSpawns ?? []).filter((spawn) => !(spawn.x >= 0 && spawn.x <= world.w && spawn.y >= 0 && spawn.y <= world.h));

  check(`${map.name} har plattformar`, layout.platforms.length > 0);
  check(`${map.name} har mark`, !!ground);
  check(
    `${map.name} har spawnpunkter for bada lagen`,
    TEAM_IDS.every((team) => Array.isArray(layout.spawns[team]) && layout.spawns[team].length > 0),
  );
  check(
    `${map.name} har powerup-spawns`,
    Array.isArray(layout.powerupSpawns) && layout.powerupSpawns.length >= 3,
    `${layout.powerupSpawns?.length ?? 0} st`,
  );
  check(`${map.name}: alla plattformar ligger i varlden`, invalidPlatforms.length === 0, invalidPlatforms.length ? JSON.stringify(invalidPlatforms) : '');
  check(`${map.name}: alla spel-spawns ligger i varlden`, invalidSpawns.length === 0, invalidSpawns.length ? JSON.stringify(invalidSpawns) : '');
  check(`${map.name}: alla powerup-spawns ligger i varlden`, invalidPowerups.length === 0, invalidPowerups.length ? JSON.stringify(invalidPowerups) : '');

  if (map.id === 'sakura_bridge') {
    const bridge = layout.platforms.find((pl) => pl.bridge);
    check('Sakura Bridge: bron ar enda plattformen over ravinen', !!bridge && layout.platforms.every((pl) => pl === bridge || pl.x + pl.w <= bridge.x || pl.x >= bridge.x + bridge.w));
    check('Sakura Bridge: lagen spawnar pa varsin sida', !!bridge && layout.spawns.cleo.every((p) => p.x < bridge.x) && layout.spawns.viking.every((p) => p.x > bridge.x + bridge.w));
    check('Sakura Bridge: alla kollisionsytor tacks av bild', layout.platforms.every((pl) => {
      const intervals = layout.terrain.filter(piece => piece.surfaceId === pl.id)
        .map(piece => [piece.x, piece.x + piece.w]).sort((a,b) => a[0] - b[0]);
      let coveredTo = pl.x;
      for (const [left, right] of intervals) {
        if (left > coveredTo + 1) return false;
        coveredTo = Math.max(coveredTo, right);
      }
      return coveredTo >= pl.x + pl.w;
    }));
    check('Sakura Bridge: marken gar utanfor kartkanten', layout.terrain.some((piece) => piece.x < 0) && layout.terrain.some((piece) => piece.x + piece.w > world.w));
    check('Sakura Bridge: marken tacker brons infastningar', layout.terrain.some((piece) => piece.surfaceId === 'west-bank' && piece.x < bridge.x && piece.x + piece.w > bridge.x + 20) && layout.terrain.some((piece) => piece.surfaceId === 'east-bank' && piece.x < bridge.x + bridge.w - 20 && piece.x + piece.w > bridge.x + bridge.w));
    check('Sakura Bridge: alla terrangbilder finns', layout.terrain.every((piece) => existsSync(fileURLToPath(new URL(`../public${piece.asset}`, import.meta.url)))));
    for (const [direction, start, target] of [['hoger', 1280, 1900], ['vanster', 1890, 1290]]) {
      let now = 100000;
      const game = new Game({ clock: () => now, rng: () => 1, layout });
      const player = game.addPlayer('Bridge walker', 'cleo');
      player.x = start;
      player.y = bridge.y - PLAYER.h;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.input[direction === 'hoger' ? 'right' : 'left'] = true;
      let stayedOnBridge = true;
      let maxHeightError = 0;
      for (let frame = 0; frame < 145; frame++) {
        now += 1000 / 60;
        game.movePlayer(player, now);
        if (player.x >= bridge.x && player.x <= bridge.x + bridge.w) {
          stayedOnBridge &&= player.onGround;
          maxHeightError = Math.max(maxHeightError, Math.abs(player.y + PLAYER.h - platformSurfaceY(bridge, player.x + PLAYER.w / 2)));
        }
      }
      check(`Sakura Bridge: gar over bron at ${direction}`, stayedOnBridge && maxHeightError < 1 && (direction === 'hoger' ? player.x >= target : player.x <= target));
    }
    for (const [direction, start, facing] of [['hoger', 1250, 1], ['vanster', 1900, -1]]) {
      let now = 100000;
      const game = new Game({ clock: () => now, rng: () => 1, layout });
      const player = game.addPlayer('Bridge blinker', 'cleo');
      player.x = start;
      player.y = bridge.y - PLAYER.h;
      player.vx = 0;
      player.vy = 0;
      player.facing = facing;
      player.onGround = true;
      game.action(player, 'a2');
      const landingY = platformSurfaceY(bridge, player.x + PLAYER.w / 2);
      const landedOnBridge = Math.abs(player.y + PLAYER.h - landingY) < 1;
      let stayedOnBridge = true;
      for (let frame = 0; frame < 30; frame++) {
        now += 1000 / 60;
        game.movePlayer(player, now);
        stayedOnBridge &&= player.onGround && Math.abs(player.y + PLAYER.h - landingY) < 1;
      }
      check(`Sakura Bridge: blink over bron at ${direction}`, landedOnBridge && stayedOnBridge,
        `x ${player.x}, feet ${player.y + PLAYER.h}, surface ${landingY}`);
    }
  }
}

check('okand karta faller tillbaka till forsta kartans layout', mapLayoutFor('finns_inte') === mapLayoutFor(MAPS[0].id));

console.log('');
console.log(fails.length ? `${fails.length} TEST MISSLYCKADES: ${fails.join(', ')}` : 'ALLA KART-TESTER OK');
process.exit(fails.length ? 1 : 0);
