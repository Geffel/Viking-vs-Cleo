import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Game } from '../server/game.js';
import { MAPS, PLAYER, POWERUP, TICK_MS, mapLayoutFor, platformSurfaceY } from '../shared/constants.js';
import { TERRAIN_PROFILES } from '../shared/maps/terrain-profiles.js';

const assetFile = asset => fileURLToPath(new URL(`../public${asset}`, import.meta.url));
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const selectedMaps = process.env.MAP_ID ? MAPS.filter(map => map.id === process.env.MAP_ID) : MAPS;
assert.ok(selectedMaps.length, `Unknown MAP_ID: ${process.env.MAP_ID}`);
for (const map of selectedMaps) {
  const layout = mapLayoutFor(map.id);
  assert.deepEqual(layout.world, { w: 3200, h: 1100 });
  assert.equal(layout.camera, true);
  for (const [team, points] of Object.entries(layout.spawns)) {
    for (const spawn of points) assert.ok(layout.platforms.some(p =>
      spawn.x >= p.x && spawn.x + PLAYER.w <= p.x + p.w &&
      Math.abs(spawn.y + PLAYER.h - platformSurfaceY(p, spawn.x + PLAYER.w / 2)) < 0.01), `${map.id}: ${team} spawn must stand on a real surface`);
  }
  for (const point of layout.powerupSpawns) assert.ok(layout.platforms.some(p =>
    point.x >= p.x && point.x <= p.x + p.w &&
    Math.abs(point.y + POWERUP.hover - platformSurfaceY(p, point.x)) < 0.01), `${map.id}: powerup must hover over a real surface`);
  const raised = layout.platforms.filter(p => !p.ground);
  if (map.id === 'fjord') {
    assert.equal(raised.length, 8, 'fjord: two approaches, roof, galleries and crown');
    assert.deepEqual([...new Set(raised.map(p => p.kind).filter(Boolean))].sort(), ['rock', 'walkway'], 'fjord: coherent stone and timber roles');
    for (const p of raised) assert.ok(raised.some(q => q.y === p.y && q.w === p.w && q.x === 3200 - p.x - p.w), 'fjord: equal approach distances');
  } else if (map.id === 'sakura_bridge') {
    assert.equal(raised.length, 8, 'sakura: original eight side platforms');
    assert.deepEqual([...new Set(layout.terrain.map(p => p.asset))].sort(), ['/assets/japan/bridge.png', '/assets/japan/ground.png', '/assets/japan/platform.png'], 'sakura: original artwork without modular terrain or pavilion supports');
    for (const p of raised) assert.ok(raised.some(q => q.y === p.y && q.w === p.w && q.x === 3200 - p.x - p.w), 'sakura: equal approach distances');
  } else if (map.id === 'ivory_city') {
    assert.equal(raised.length, 5, 'ivory: two approaches and one shared gatehouse surface');
    assert.deepEqual([...new Set(raised.map(p => p.y))].sort((a,b) => a-b), [470,620,760], 'ivory: three readable raised levels');
    for (const p of raised) assert.ok(raised.some(q => q.y === p.y && q.w === p.w && q.x === 3200 - p.x - p.w), 'ivory: equal approach distances');
  } else {
    assert.ok(new Set(raised.map(p => p.kind).filter(Boolean)).size >= 6, `${map.id}: distinct terrain silhouettes`);
  }
  if (map.id !== 'sakura_bridge') assert.ok(new Set(layout.terrain.filter(piece => layout.platforms.some(p => p.ground && !p.bridge && p.id === piece.surfaceId)).map(piece => piece.asset)).size >= 2, `${map.id}: different ground materials`);
  const mirrored = raised.filter(p => raised.some(q => q.y === p.y && q.w === p.w && q.x === 3200 - p.x - p.w));
  if (!['fjord', 'sakura_bridge', 'ivory_city'].includes(map.id)) assert.ok(mirrored.length < raised.length / 2, `${map.id}: most ledges should have their own asymmetric placement`);
  for (const asset of new Set([map.asset, ...layout.terrain.map(p => p.asset)])) await fs.access(assetFile(asset));

  let now = 100000;
  const game = new Game({ clock: () => now, rng: () => 1, layout, mapId: map.id });
  const player = game.addPlayer('Map walker', 'cleo');
  const tick = () => { now += TICK_MS; game.movePlayer(player, now); };
  const stand = (p, x) => {
    Object.assign(player, { x, y: platformSurfaceY(p, x + PLAYER.w / 2) - PLAYER.h,
      vx: 0, vy: 0, onGround: true, nextJumpAt: 0, dropThroughUntil: 0, dropThroughPlatform: null });
    player.input.left = player.input.right = false;
  };
  // Walk the whole map in both directions. Sakura must keep its arched bridge
  // as the sole crossing; the other maps have continuous ground below combat.
  for (const direction of [1, -1]) {
    const start = direction === 1 ? 30 : 3140;
    stand(layout.platforms.find(p => p.ground && start >= p.x && start < p.x + p.w), start);
    player.input.right = direction === 1;
    player.input.left = direction === -1;
    for (let frame = 0; frame < 700; frame++) {
      tick();
      assert.equal(player.onGround, true, `${map.id}: continuous ground traversal`);
    }
    assert.ok(direction === 1 ? player.x > 3100 : player.x < 100);
  }

  // Build reachability from actual server jumps. Every successful edge starts
  // on a previously reachable surface; downward routes use ordinary drop.
  const reached = new Set(layout.platforms.filter(p => p.ground));
  function canJump(from, to) {
    if (from === to || from.y - to.y > 195) return false;
    const takeoffs = [to.x - 35, to.x + to.w + 35, from.x + 32, from.x + from.w - 32,
      clamp(to.x + to.w / 2, from.x + 32, from.x + from.w - 32)];
    for (const center of takeoffs) for (const waitForClear of [false, true]) {
      if (center < from.x + PLAYER.w / 2 || center > from.x + from.w - PLAYER.w / 2) continue;
      const goal = clamp(center, to.x + 55, to.x + to.w - 55);
      if (Math.abs(goal - center) > (from.y < to.y ? 400 : 230)) continue;
      stand(from, center - PLAYER.w / 2);
      game.action(player, from.y < to.y ? 'drop' : 'jump');
      let cleared = !waitForClear || from.y < to.y;
      for (let frame = 0; frame < 85; frame++) {
        // Independently exercise side approaches with real jump/drop input;
        // do not reuse the bot route planner to validate map reachability.
        cleared ||= player.y + PLAYER.h <= to.y;
        const dx = goal - (player.x + PLAYER.w / 2);
        player.input.left = cleared && dx < -5;
        player.input.right = cleared && dx > 5;
        tick();
        if (player.onGround) {
          if (Math.abs(player.y + PLAYER.h - to.y) < 0.01 && player.x + PLAYER.w > to.x && player.x < to.x + to.w) return true;
          break;
        }
      }
    }
    return false;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const to of raised.filter(p => !reached.has(p))) {
      if ([...reached].some(from => canJump(from, to))) { reached.add(to); changed = true; }
    }
  }
  assert.deepEqual(raised.filter(p => !reached.has(p)).map(p => p.id), [], `${map.id}: every ledge must be reachable using normal jumps and drops`);
  for (const p of raised) {
    stand(p, p.x + p.w / 2 - PLAYER.w / 2);
    game.action(player, 'jump');
    for (let frame = 0; frame < 60; frame++) {
      tick();
      assert.ok(player.y >= 0, `${map.id}: a normal jump from ${p.id} must keep the entire fighter inside the top of the world`);
    }
    stand(p, p.x + p.w / 2 - PLAYER.w / 2);
    game.action(player, 'drop');
    for (let frame = 0; frame < 120; frame++) tick();
    assert.ok(player.onGround && player.y + PLAYER.h > p.y, `${map.id}: can drop through ${p.id}`);
  }

  if (layout.terrainTheme) {
    const directory = `/assets/arenas/${layout.terrainTheme}/v2`;
    const manifest = JSON.parse(await fs.readFile(assetFile(`${directory}/manifest.json`), 'utf8'));
    assert.equal(Object.keys(manifest.sprites).length, 8);
    for (const sprite of Object.values(manifest.sprites)) {
      const { data, info } = await sharp(assetFile(sprite.asset)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.equal(info.width, sprite.width);
      assert.equal(info.height, sprite.height);
      for (const fraction of [0.1, 0.25, 0.5, 0.75, 0.9]) {
        const x = Math.round(sprite.walkX + fraction * (sprite.walkW - 1));
        let visible = false;
        for (let y = Math.max(0, sprite.walkY - 2); y <= sprite.walkY + 2; y++) visible ||= data[(y * info.width + x) * 4 + 3] >= 128;
        assert.ok(visible, `${sprite.asset}: painted edge must match walkY`);
      }
      if (!sprite.ground) assert.ok(data.at(-1) < 128, `${sprite.asset}: transparent sprite corners`);
    }
    const sprites = Object.values(TERRAIN_PROFILES[layout.terrainTheme]);
    for (const piece of layout.terrain) {
      const sprite = sprites.find(sprite => sprite.asset === piece.asset);
      if (!sprite) continue; // Sakura bridge and Fjord longhouse retain their own anchors.
      const platform = layout.platforms.find(p => p.id === piece.surfaceId);
      assert.ok(platform);
      const y = piece.y + sprite.walkY * piece.h / sprite.height;
      assert.ok(Math.abs(y - platform.y) < 1, `${piece.asset}: painted top must line up with collision after scaling`);
      if (!platform.ground) {
        // A composed gatehouse can paint several adjoining caps on one
        // collider, so drop-through works even at an artwork seam.
        const span = piece.walkSpan ?? platform;
        assert.ok(span.x >= platform.x && span.x + span.w <= platform.x + platform.w && span.y === platform.y, 'art span belongs to its collider');
        const walkX = piece.flipX ? sprite.width - sprite.walkX - sprite.walkW : sprite.walkX;
        const left = piece.x + walkX * piece.w / sprite.width;
        const width = sprite.walkW * piece.w / sprite.width;
        assert.ok(Math.abs(left - span.x) < 1 && Math.abs(width - span.w) < 1, `${piece.asset}: cap width must match its walking span, including overhanging roots and bases`);
      }
    }
    for (const ground of layout.platforms.filter(p => p.ground && !p.bridge)) {
      const intervals = layout.terrain.filter(piece => piece.surfaceId === ground.id).map(piece => {
        const sprite = sprites.find(sprite => sprite.asset === piece.asset);
        assert.ok(sprite?.ground);
        const left = piece.x + sprite.walkX * piece.w / sprite.width;
        return [left, left + sprite.walkW * piece.w / sprite.width];
      }).sort((a,b) => a[0] - b[0]);
      let end = ground.x;
      for (const [left, right] of intervals) {
        assert.ok(left <= end + 1, `${map.id}: no unpainted gaps between ground materials`);
        end = Math.max(end, right);
      }
      assert.ok(end >= ground.x + ground.w, `${map.id}: painted ground must cover the whole collision surface`);
    }
  }
  console.log(`WIDE ARENA OK ${map.name}: ground, all ${raised.length} ledges reachable, jump headroom, drop-through, spawns, pickups and artwork`);
}
