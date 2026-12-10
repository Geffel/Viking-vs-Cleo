import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Game } from '../server/game.js';
import { FROZEN_FJORD_MAP as layout, PLAYER, POWERUP, TICK_MS, mapConfigFor, mapLayoutFor } from '../shared/constants.js';

assert.equal(mapLayoutFor('fjord'), layout);
assert.match(mapConfigFor('fjord').asset, /frozen_fjord_background_wide_v1/);
assert.deepEqual(layout.world, { w: 3200, h: 1100 });
assert.equal(layout.camera, true);
const ground = layout.platforms.find(p => p.ground);
const roof = layout.platforms.find(p => p.roof);
const summit = layout.platforms.find(p => p.id === 'fortress-summit');
const onSurface = (p, surface) => p.onGround && Math.abs(p.y + PLAYER.h - surface.y) < 0.01;
for (const spawns of Object.values(layout.spawns)) {
  for (const spawn of spawns) assert.ok(layout.platforms.some(p =>
    spawn.x >= p.x && spawn.x + PLAYER.w <= p.x + p.w && spawn.y + PLAYER.h === p.y), 'spawns must stand on a real surface');
}
for (const point of layout.powerupSpawns) assert.ok(layout.platforms.some(p =>
  point.x >= p.x && point.x <= p.x + p.w && point.y + POWERUP.hover === p.y), 'powerups must hover above a real surface');

let now = 100000;
const game = new Game({ clock: () => now, rng: () => 1, layout, mapId: 'fjord' });
const player = game.addPlayer('Fortress walker', 'cleo');
function tick() { now += TICK_MS; game.movePlayer(player, now); }
function stand(surface, x) {
  Object.assign(player, { x, y: surface.y - PLAYER.h, vx: 0, vy: 0, onGround: true, nextJumpAt: 0, dropThroughUntil: 0, dropThroughPlatform: null });
  player.input.left = player.input.right = false;
}
function moveToward(center) {
  const dx = center - (player.x + PLAYER.w / 2);
  player.input.left = dx < -8;
  player.input.right = dx > 8;
}
function walkOn(surface, center) {
  for (let frame = 0; frame < 250; frame++) {
    moveToward(center);
    tick();
    assert.ok(onSurface(player, surface), `walking to the next takeoff must stay on ${surface.id}`);
    if (Math.abs(player.x + PLAYER.w / 2 - center) < 8) {
      // Brake with ordinary input: no position/velocity resets between jumps.
      while (Math.abs(player.vx) > 0.3) {
        player.input.left = player.vx > 0;
        player.input.right = player.vx < 0;
        tick();
        assert.ok(onSurface(player, surface));
      }
      player.input.left = player.input.right = false;
      for (let i = 0; i < 8; i++) tick();
      return;
    }
  }
  assert.fail(`walking on ${surface.id} timed out`);
}
for (const direction of [1, -1]) {
  stand(ground, direction === 1 ? 30 : layout.world.w - PLAYER.w - 30);
  player.input.right = direction === 1;
  player.input.left = direction === -1;
  for (let frame = 0; frame < 700; frame++) {
    tick();
    assert.ok(onSurface(player, ground), 'the courtyard must be continuously walkable, including in front of the house');
  }
  assert.ok(direction === 1 ? player.x > 3100 : player.x < 100);
}
for (const side of ['west', 'east']) {
  const low = layout.platforms.find(p => p.id === `${side}-low`);
  const high = layout.platforms.find(p => p.id === `house-${side}-high`);
  const upper = layout.platforms.find(p => p.id === `roof-${side}-upper`);
  const mirror = x => side === 'west' ? x : layout.world.w - x;
  stand(ground, layout.spawns[side === 'west' ? 'cleo' : 'viking'][0].x);
  const route = [
    [ground, low, 425, 540], [low, high, 790, 920],
    [high, roof, 1100, 1260], [roof, upper, 1225, 1340],
    [upper, summit, 1445, 1550],
  ];
  for (const [from, target, takeoff, landing] of route) {
    walkOn(from, mirror(takeoff));
    game.action(player, 'jump');
    let landed = false;
    let cleared = false;
    for (let frame = 0; frame < 100; frame++) {
      // Rise beside the solid underside before moving over the deck.
      cleared ||= player.y + PLAYER.h <= target.y;
      if (cleared) moveToward(mirror(landing));
      tick();
      if (onSurface(player, target)) {
        landed = true;
        break;
      }
      if (player.onGround) break;
    }
    assert.ok(landed, `${side}: normal jumps must reach ${target.id}; landed at ${player.x}, ${player.y + PLAYER.h}`);
    assert.ok(player.x >= target.x && player.x + PLAYER.w <= target.x + target.w, 'the whole fighter must fit on landing');
  }
}
stand(roof, 1600 - PLAYER.w / 2);
game.action(player, 'drop');
for (let frame = 0; frame < 100; frame++) tick();
assert.ok(onSurface(player, ground), 'dropping through the roof must reach the courtyard');

const supports = layout.terrain.filter(piece => piece.supportFor);
assert.equal(supports.length, 10);
for (const p of layout.platforms.filter(p => p.kind === 'walkway')) {
  assert.equal(supports.filter(piece => piece.supportFor === p.id).length, 2, `${p.id}: two separate supports`);
}
for (const post of supports) {
  const top = layout.platforms.find(p => p.id === post.supportFor);
  const base = layout.platforms.find(p => p.id === post.restsOn);
  const deck = layout.terrain.find(piece => piece.surfaceId === top.id);
  assert.ok(post.y > top.y && post.y <= deck.y + deck.h, 'post must meet the deck artwork');
  assert.equal(post.y + post.h, base.y, 'post must end at a real supporting surface');
  assert.ok(post.x >= base.x && post.x + post.w <= base.x + base.w, 'post must sit inside its supporting span');
  assert.ok(post.x >= top.x && post.x + post.w <= top.x + top.w, 'post must sit under its deck');
  assert.ok(!layout.platforms.includes(post), 'decorative posts must not create collision walls');
}
const { data: postPixels, info: postInfo } = await sharp(fileURLToPath(new URL(`../public${supports[0].asset}`, import.meta.url))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
assert.equal(postPixels[3], 0, 'support corners stay transparent');
for (let y = 0; y < postInfo.height; y++) {
  assert.ok(postPixels[(y * postInfo.width + Math.floor(postInfo.width / 2)) * 4 + 3] >= 128, 'support must remain visibly continuous');
}
assert.equal(layout.spawns.cleo.length, 4);
assert.equal(layout.spawns.viking.length, 4);
assert.ok(Object.values(layout.spawns).flat().every(p => p.y + PLAYER.h === ground.y), 'spawns stay in the open ground forecourts');
assert.equal(layout.powerupSpawns.length, 6);
assert.ok(layout.powerupSpawns.every(p => p.y + POWERUP.hover !== summit.y), 'the crown must not also reward camping with pickups');

const manifest = JSON.parse(await fs.readFile(new URL('../public/assets/fjord/v1/manifest.json', import.meta.url), 'utf8'));
for (const [name, sprite] of Object.entries(manifest.sprites)) {
  const image = new URL(`../public/assets/fjord/v1/${name}.png`, import.meta.url);
  const metadata = await sharp(fileURLToPath(image)).metadata();
  assert.equal(metadata.width, sprite.width);
  assert.equal(metadata.height, sprite.height);
  assert.ok(metadata.hasAlpha, `${name}: preserve alpha`);
  const { data, info } = await sharp(fileURLToPath(image)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(data[3], 0, `${name}: transparent corner must stay transparent`);
  const line = sprite.roof ?? { x: 0, y: sprite.walkY, w: sprite.width };
  for (const fraction of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const x = Math.round(line.x + line.w * fraction);
    let visible = false;
    for (let y = Math.max(0, line.y - 5); y <= Math.min(info.height - 1, line.y + 5); y++) {
      visible ||= data[(y * info.width + x) * 4 + 3] >= 128;
    }
    assert.ok(visible, `${name}: the painted walking edge must coincide with the collision anchor`);
  }
}
const house = layout.terrain.find(piece => piece.asset.endsWith('/longhouse.png'));
assert.equal(house.y + manifest.sprites.longhouse.roof.y, roof.y);
assert.equal(house.x + manifest.sprites.longhouse.roof.x, roof.x);
assert.equal(house.y + house.h, ground.y);
assert.equal(manifest.sprites.longhouse.roof.w, roof.w);
console.log('FROZEN FJORD OK: continuous courtyard, both complete normal-jump routes, drop-through, grounded timber supports, forecourt spawns, six pickup candidates and sprite anchors');
