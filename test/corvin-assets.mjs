import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const dir = 'public/assets/corvin';
const manifest = JSON.parse(await readFile(`${dir}/manifest.json`, 'utf8'));
const measures = JSON.parse(await readFile('source-images/corvin/export-measurements.json', 'utf8'));
assert.equal(manifest.facing, 'right');
assert.equal(manifest.anchorY, 1);
assert.ok(manifest.anchorX > 0 && manifest.anchorX < 1);
assert.equal(manifest.run.files.length, 8);
assert.ok(manifest.run.frameMs > 0);
assert.deepEqual(Object.keys(manifest.attack).sort(), [
  'a1', 'a2', 'a3', 'a4', 'a5', 'boltstepIn', 'crusher', 'executioner', 'flurry', 'm1', 'm2', 'skyfall', 'ultimateBreak',
].sort());
assert.deepEqual(Object.keys(manifest.polish).sort(), ['fall', 'hurt', 'jump', 'ko', 'stun', 'victory']);
assert.deepEqual(manifest.polish.ko, ['ko1.png', 'ko2.png', 'ko3.png']);
assert.deepEqual(manifest.attack.a1.files, manifest.attack.a2.files, 'both bolts share the firing animation');
assert.equal(manifest.polish.stun[0], manifest.stunned.file);
assert.deepEqual(Object.keys(manifest.icons).sort(), [
  'stockStrike', 'leverHook', 'quickBolt', 'threadingShot', 'runeRecall', 'boltstep', 'constellationBreak',
].sort());
assert.deepEqual(Object.keys(manifest.fx).sort(), [
  'bolt', 'spectralBolt', 'lodgeMark', 'recallPulse', 'stepOut', 'stepIn', 'breakWarning', 'returnLock', 'muzzle',
].sort());
assert.deepEqual(Object.keys(manifest.fxBounds).sort(), Object.keys(manifest.fx).sort());
const fxNamesByFile = new Map(Object.entries(manifest.fx).map(([name, file]) => [file, name]));

const groups = [
  manifest.run.files,
  ...Object.values(manifest.attack).map(spec => spec.files),
  ...Object.values(manifest.polish),
];
const body = new Set([manifest.idle, manifest.stunned.file, ...groups.flat()]);
assert.equal(measures.length, body.size);
assert.deepEqual(Object.keys(manifest.chambers).sort(), [...body].filter(file => file !== 'executioner1.png').sort());
const { data: atlas, info: atlasInfo } = await sharp(`${dir}/${manifest.chamberOff}`).ensureAlpha().raw()
  .toBuffer({ resolveWithObject: true });
const usedAtlasPixels = new Set();
const measureMap = new Map(measures.map(entry => [`${entry.name}.png`, entry]));
for (const spec of [manifest.run, manifest.stunned, ...Object.values(manifest.attack)]) {
  for (const key of ['worldWidth', 'worldHeight', 'anchorX', 'anchorY', 'facing']) {
    assert.equal(spec[key], manifest[key], `common sprite registration for ${key}`);
  }
}

const masks = new Map();
const hashes = new Set();
const files = [
  ...body, ...Object.values(manifest.icons), ...Object.values(manifest.fx), manifest.showcase,
];
for (const file of files) {
  const { data, info } = await sharp(`${dir}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hash = createHash('sha256').update(data).digest('hex');
  assert.ok(!hashes.has(hash), `${file} has unique pixel data`);
  hashes.add(hash);
  let visible = 0;
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;
  const mask = new Uint8Array(info.width * info.height);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = y * info.width + x;
      const alpha = data[i * 4 + 3];
      assert.ok(alpha === 0 || alpha === 255, `${file} has hard pixel alpha`);
      if (!alpha) continue;
      visible++;
      mask[i] = 1;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  assert.ok(visible > 250, `${file} contains visible artwork`);
  assert.ok(visible < info.width * info.height * 0.7, `${file} has transparent space`);
  if (body.has(file)) {
    const measure = measureMap.get(file);
    assert.ok(measure, `${file} is in checked export geometry`);
    assert.equal(measure.facing, 'right');
    assert.deepEqual([info.width, info.height], [manifest.worldWidth * 3, manifest.worldHeight * 3]);
    assert.ok(left >= 8 && top >= 8 && right < info.width - 8, `${file} stays within the canvas`);
    assert.ok(Math.abs((bottom + 1) - (info.height - measure.lift)) <= 1, `${file} is aligned at the measured feet position`);
    const anchorX = manifest.anchorX * info.width;
    assert.ok(left <= anchorX && right >= anchorX, `${file} overlaps the body anchor`);
    masks.set(file, mask);
    const runes = manifest.chambers[file];
    if (!runes) continue;
    assert.equal(runes.length, 3, `${file} retains the three source runes masked beneath the five drawn slots`);
    const masked = new Set();
    for (const [x, y, w, h, ax, ay] of runes) {
      assert.ok(x >= left && y >= top && x + w <= right + 1 && y + h <= bottom + 1);
      assert.ok(w > 0 && h > 0 && ax >= 0 && ay >= 0 && ax + w <= atlasInfo.width && ay + h <= atlasInfo.height);
      let lit = 0;
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const atlasOffset = ((ay + dy) * atlasInfo.width + ax + dx) * 4;
          if (!atlas[atlasOffset + 3]) continue;
          const offset = ((y + dy) * info.width + x + dx) * 4;
          assert.ok(!usedAtlasPixels.has(atlasOffset) && !masked.has(offset), `${file} masks are disjoint`);
          usedAtlasPixels.add(atlasOffset);
          masked.add(offset);
          assert.equal(atlas[atlasOffset + 3], 255, `${file} mask alpha`);
          assert.equal(data[offset + 3], 255, `${file} mask stays within opaque artwork`);
          const [red, green, blue] = data.subarray(offset, offset + 3);
          assert.ok(green - red >= 7 && blue - red >= 7 || green >= 175 && blue >= 175,
            `${file} mask stays off brass and stock pixels`);
          assert.ok(atlas[atlasOffset + 1] < green / 2, `${file} rune is darker after the overlay`);
          if (green >= 125) lit++;
        }
      }
      assert.ok(lit >= 2, `${file} rune mask covers its lit center`);
    }
  } else {
    assert.equal(info.width, 256);
    if (file !== manifest.showcase) {
      assert.ok(left >= 11 && top >= 11 && right < info.width - 11 && bottom < info.height - 11, `${file} has clear padded edges`);
    }
    if (fxNamesByFile.has(file)) {
      assert.deepEqual(manifest.fxBounds[fxNamesByFile.get(file)], [left, top, right - left + 1, bottom - top + 1],
        `${file} records its exact visible bounds`);
    }
  }
}

for (let offset = 0; offset < atlas.length; offset += 4) {
  assert.equal(usedAtlasPixels.has(offset), atlas[offset + 3] !== 0, 'every opaque atlas pixel belongs to a rune');
}

for (const group of groups) {
  assert.ok(group.length >= 2, `${group} has multiple frames`);
  assert.equal(new Set(group).size, group.length, `${group} has no repeated frames`);
  for (let i = 1; i < group.length; i++) {
    const previous = masks.get(group[i - 1]);
    const current = masks.get(group[i]);
    let union = 0;
    let changed = 0;
    for (let pixel = 0; pixel < current.length; pixel++) {
      union += current[pixel] | previous[pixel];
      changed += current[pixel] ^ previous[pixel];
    }
    assert.ok(changed / union > 0.08, `${group[i - 1]} → ${group[i]} changes the pose silhouette`);
  }
}

assert.deepEqual(manifest.audio, {}, 'Corvin has no placeholder sound cues');

console.log(`CORVIN ASSETS OK: ${body.size} distinct body frames, ${Object.keys(manifest.chambers).length} chamber poses, ${Object.keys(manifest.fx).length} FX, ${Object.keys(manifest.icons).length} icons, no placeholder audio, alpha and baseline.`);
