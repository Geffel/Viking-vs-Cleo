import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'source-images/corvin');
const out = path.join(root, 'public/assets/corvin');
await Promise.all(['', 'fx', 'icons'].map(dir => mkdir(path.join(out, dir), { recursive: true })));

const width = 450;
const height = 240;
const anchor = 180;
const meta = { worldWidth: width / 3, worldHeight: height / 3, anchorX: anchor / width, anchorY: 1, facing: 'right' };
const measurements = [];
const transparent = '#00000000';
const approvedIdle = path.join(root, 'source-images/concepts/corvin/corvin-rune-marksman-pixel-v1.png');
const assetFile = name => `${name}.png`;
const sequence = (prefix, count) => Array.from({ length: count }, (_, index) => prefix + (index + 1));

// Measured cyan chamber bounds in exported pixels. An optional vector points
// from the first rune to the third when the weapon tilts. Executioner1 presents
// the opposite face of the crossbow, which has no visible chamber runes.
const chamberRegions = {
  idle: [220, 148, 225, 161],
  run1: [217, 152, 225, 165],
  run2: [215, 134, 224, 146],
  run3: [216, 130, 224, 142],
  run4: [213, 138, 221, 150],
  run5: [216, 151, 224, 164],
  run6: [215, 136, 224, 147],
  run7: [215, 128, 224, 139],
  run8: [212, 132, 220, 144],
  jump_up: [209, 154, 217, 166],
  jump_apex: [207, 142, 215, 155],
  fall1: [212, 143, 220, 155],
  fall: [210, 132, 218, 144],
  ready: [210, 156, 217, 168],
  hurt1: [206, 129, 215, 142],
  stunned: [210, 157, 218, 170],
  stock1: [215, 133, 223, 146],
  stock2: [249, 132, 256, 144],
  lever1: [205, 193, 217, 206, -5, 9],
  lever2: [208, 105, 218, 117, 3, 9],
  crusher1: [185, 67, 196, 72, 10, 0],
  flurry1: [213, 171, 225, 183, -4, 9],
  skyfall1: [202, 156, 216, 169, -7, 7],
  fire1: [228, 116, 236, 130],
  fire2: [198, 111, 207, 124],
  recall1: [230, 126, 238, 140],
  recall2: [243, 125, 252, 139],
  'boltstep-out1': [198, 174, 206, 188],
  'boltstep-in1': [218, 149, 226, 164],
  'ultimate-activate1': [218, 140, 227, 156],
  'ultimate-break1': [209, 98, 220, 111, 4, 10],
  ko1: [195, 144, 206, 158, -3, 10],
  ko3: [171, 184, 179, 196],
  victory1: [212, 145, 220, 157],
  victory2: [216, 143, 224, 157],
  crusher2: [225, 189, 237, 202, -5, 10],
  flurry2: [248, 138, 254, 150],
  skyfall2: [209, 186, 222, 199, -6, 9],
  executioner2: [214, 98, 226, 112, 4, 10],
  hurt2: [223, 120, 231, 132],
  stun2: [203, 190, 215, 203, -6, 9],
  ko2: [196, 113, 207, 126, 4, 10],
  victory3: [209, 151, 219, 164, -3, 9],
};

async function extract(file, region) {
  const { data, info } = await sharp(file).extract(region).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;
  // Harden the generator's translucent export fringe for pixel-art rendering.
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * 4;
      if (data[offset + 3] < 216) {
        data.fill(0, offset, offset + 4);
        continue;
      }
      data[offset + 3] = 255;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) throw new Error(`Empty sprite cell in ${file}: ${JSON.stringify(region)}`);
  const trim = { left, top, width: right - left + 1, height: bottom - top + 1 };
  const input = await sharp(data, { raw: info }).extract(trim).png().toBuffer();
  return { input, ...trim };
}

async function composite(outFile, cell, spriteWidth, spriteHeight, frameWidth, frameHeight, left, top) {
  const input = await sharp(cell.input).resize(spriteWidth, spriteHeight, { kernel: 'nearest' }).png().toBuffer();
  await sharp({ create: { width: frameWidth, height: frameHeight, channels: 4, background: transparent } })
    .composite([{ input, left, top }]).png().toFile(path.join(out, outFile));
}

async function exportViperIcon() {
  const file = path.join(source, 'viper-bolt-icon.png');
  const { width: w, height: h } = await sharp(file).metadata();
  const cell = await extract(file, { left: 0, top: 0, width: w, height: h });
  const scale = 232 / Math.max(cell.width, cell.height);
  const drawW = Math.round(cell.width * scale), drawH = Math.round(cell.height * scale);
  const dest = 'icons/viperBolt.png';
  await composite(dest, cell, drawW, drawH, 256, 256, Math.floor((256 - drawW) / 2), Math.floor((256 - drawH) / 2));
  return dest;
}

// Re-exporting the new icon need not touch the existing character sprites.
if (process.argv.includes('--viper-icon-only')) {
  const manifestFile = path.join(out, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  manifest.icons.quickBolt = await exportViperIcon();
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  process.exit(0);
}

async function body(name, sheet, region, rootX, scale, lift = 0) {
  const cell = await extract(sheet, region);
  const spriteWidth = Math.round(cell.width * scale);
  const spriteHeight = Math.round(cell.height * scale);
  const left = Math.round(anchor - (rootX - region.left - cell.left) * scale);
  const top = height - spriteHeight - lift;
  if (left < 8 || left + spriteWidth > width - 8 || top < 8) {
    throw new Error(`Clipped pose ${name} at ${left},${top},${spriteWidth},${spriteHeight}`);
  }
  await composite(assetFile(name), cell, spriteWidth, spriteHeight, width, height, left, top);
  measurements.push({
    name,
    source: path.relative(root, sheet).split(path.sep).join('/'),
    facing: 'right',
    rootX,
    scale,
    lift,
    bounds: { left, top, width: spriteWidth, height: spriteHeight },
  });
}

// Crops and hip positions were inspected on the same 900px review width.
// Each line records a frame name, hip x, scale, and optional lift above feetY.
async function poses(sheet, rows) {
  const file = path.join(source, assetFile(sheet));
  const { width: sourceWidth } = await sharp(file).metadata();
  const ratio = sourceWidth / 900;
  const px = value => Math.round(value * ratio);
  for (const { y: [y0, y1], x: cuts, frames } of rows) {
    for (const [index, frame] of frames.entries()) {
      if (!frame) continue;
      const [name, rootX, scale, lift] = frame;
      const left = px(cuts[index]);
      const top = px(y0);
      const region = { left, top, width: px(cuts[index + 1]) - left, height: px(y1) - top };
      await body(name, file, region, px(rootX), scale / ratio, lift);
    }
  }
}

const idleSize = await sharp(approvedIdle).metadata();
await body('idle', approvedIdle, { left: 0, top: 0, width: idleSize.width, height: idleSize.height }, 432, 0.134);
const regularCuts = [0, 225, 450, 675, 900];
await poses('run', [
  { y: [0, 225], x: regularCuts, frames: [['run1', 106, 0.91], ['run2', 331, 0.91], ['run3', 552, 0.91, 8], ['run4', 778, 0.91, 5]] },
  { y: [225, 450], x: regularCuts, frames: [['run5', 106, 0.91], ['run6', 331, 0.91], ['run7', 552, 0.91, 8], ['run8', 778, 0.91, 5]] },
]);
await poses('movement', [
  { y: [215, 435], x: regularCuts, frames: [['jump_up', 110, 0.91], ['jump_apex', 331, 0.91], ['fall1', 546, 0.91], ['fall', 771, 0.91]] },
  { y: [435, 675], x: regularCuts, frames: [['ready', 109, 0.89], null, ['hurt1', 552, 0.9], ['stunned', 778, 0.9]] },
]);
await poses('combat', [
  { y: [0, 205], x: [0, 206, 451, 669, 900], frames: [['stock1', 81, 0.93], ['stock2', 308, 0.93], ['lever1', 556, 0.93], ['lever2', 797, 0.93]] },
  { y: [205, 451], x: [0, 200, 443, 662, 900], frames: [['crusher1', 89, 0.85], ['flurry1', 304, 0.93], ['skyfall1', 535, 0.91, 14], ['executioner1', 776, 0.93]] },
  { y: [451, 675], x: regularCuts, frames: [['fire1', 77, 0.93], ['fire2', 321, 0.93], ['recall1', 525, 0.93], ['recall2', 752, 0.93]] },
]);
await poses('special', [
  { y: [0, 225], x: regularCuts, frames: [['boltstep-out1', 116, 0.91], ['boltstep-in1', 322, 0.91], ['ultimate-activate1', 543, 0.91], ['ultimate-break1', 775, 0.91]] },
  { y: [225, 450], x: [0, 209, 458, 676, 900], frames: [['ko1', 112, 0.91], ['ko3', 334, 0.91], ['victory1', 541, 0.91], ['victory2', 769, 0.91]] },
]);
await poses('finishers', [
  { y: [0, 222], x: [0, 219, 468, 664, 900], frames: [['crusher2', 96, 0.91], ['flurry2', 325, 0.91], ['skyfall2', 550, 0.91], ['executioner2', 788, 0.91]] },
  { y: [222, 450], x: regularCuts, frames: [['hurt2', 103, 0.91], ['stun2', 309, 0.91], ['ko2', 543, 0.91, 10], ['victory3', 765, 0.85]] },
]);

const chamberOff = 'chamber-off.png';
const chambers = {};
const chamberTiles = [];
const chamberTileSize = 20;
const chamberColumns = 16;
for (const [name, [x0, y0, x1, y1, dx = 0, dy = 1]] of Object.entries(chamberRegions)) {
  const file = assetFile(name);
  const region = { left: x0 - 2, top: y0 - 2, width: x1 - x0 + 5, height: y1 - y0 + 5 };
  const { data, info } = await sharp(path.join(out, file)).extract(region).raw().toBuffer({ resolveWithObject: true });
  const pixels = [];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * 4;
      const [red, green, blue, alpha] = data.subarray(offset, offset + 4);
      const turquoise = green >= 42 && green - red >= 7 && blue - red >= 7;
      const highlight = green >= 175 && blue >= 175 && green >= red - 3 && blue >= red - 3;
      if (alpha && (turquoise || highlight)) pixels.push({ x, y, projection: x * dx + y * dy, green });
    }
  }
  const projections = pixels.map(pixel => pixel.projection);
  const start = Math.min(...projections);
  const span = Math.max(...projections) - start;
  const runes = [[], [], []];
  if (!(span > 0)) throw new Error(`Missing chamber in ${file}`);
  for (const pixel of pixels) {
    const rune = Math.min(2, Math.floor(3 * (pixel.projection - start) / span));
    runes[rune].push(pixel);
  }
  chambers[file] = [];
  for (const rune of runes) {
    if (!rune.some(pixel => pixel.green >= 125)) throw new Error(`Missing chamber rune in ${file}`);
    const xs = rune.map(pixel => pixel.x);
    const ys = rune.map(pixel => pixel.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const w = Math.max(...xs) - left + 1;
    const h = Math.max(...ys) - top + 1;
    if (w >= chamberTileSize || h >= chamberTileSize) throw new Error(`Oversized chamber rune in ${file}`);
    const dark = Buffer.alloc(w * h * 4);
    for (const { x, y, green } of rune) {
      const shade = Math.round(green * 0.14);
      dark.set([shade + 6, shade + 12, shade + 12, 255], ((y - top) * w + x - left) * 4);
    }
    const atlasX = (chamberTiles.length % chamberColumns) * chamberTileSize;
    const atlasY = Math.floor(chamberTiles.length / chamberColumns) * chamberTileSize;
    chamberTiles.push({ input: dark, raw: { width: w, height: h, channels: 4 }, left: atlasX, top: atlasY });
    chambers[file].push([region.left + left, region.top + top, w, h, atlasX, atlasY]);
  }
}
await sharp({
  create: {
    width: chamberColumns * chamberTileSize,
    height: Math.ceil(chamberTiles.length / chamberColumns) * chamberTileSize,
    channels: 4,
    background: transparent,
  },
}).composite(chamberTiles).png().toFile(path.join(out, chamberOff));

const iconNames = ['quickBolt', 'threadingShot', 'runeRecall', 'boltstep', 'constellationBreak', 'stockStrike', 'leverHook'];
const effectNames = ['spectralBolt', 'lodgeMark', 'recallPulse', 'stepOut', 'stepIn', 'breakWarning', 'returnLock', 'muzzle'];
const effects = {};
const fxBounds = {};
const icons = {};
async function graphics(sheet, names, extras = []) {
  const file = path.join(source, assetFile(sheet));
  const { width: atlasWidth, height: atlasHeight } = await sharp(file).metadata();
  for (const [i, name] of [...names, ...extras].entries()) {
    const column = i % 4;
    const row = Math.floor(i / 4);
    const left = Math.round(atlasWidth * column / 4);
    const top = Math.round(atlasHeight * row / 2);
    const region = {
      left, top,
      width: Math.round(atlasWidth * (column + 1) / 4) - left,
      height: Math.round(atlasHeight * (row + 1) / 2) - top,
    };
    const cell = await extract(file, region);
    const scale = 232 / Math.max(cell.width, cell.height);
    const w = Math.round(cell.width * scale);
    const h = Math.round(cell.height * scale);
    const isProjectile = name === 'bolt' || name === 'spectralBolt';
    const isIcon = iconNames.includes(name);
    const dest = `${isIcon ? 'icons' : 'fx'}/${assetFile(name)}`;
    const frameHeight = isProjectile ? h + 24 : 256;
    const x = Math.floor((256 - w) / 2);
    const y = Math.floor((frameHeight - h) / 2);
    await composite(dest, cell, w, h, 256, frameHeight, x, y);
    (isIcon ? icons : effects)[name] = dest;
    if (!isIcon) {
      const visible = await extract(path.join(out, dest), { left: 0, top: 0, width: 256, height: frameHeight });
      fxBounds[name] = [visible.left, visible.top, visible.width, visible.height];
    }
  }
}
await graphics('icons', iconNames, ['bolt']);
await graphics('effects', effectNames);
icons.quickBolt = await exportViperIcon();

const spec = files => ({ ...meta, files: files.map(assetFile) });
const attack = {
  m1: spec(sequence('stock', 2)),
  m2: spec(sequence('lever', 2)),
  crusher: spec(sequence('crusher', 2)),
  flurry: spec(sequence('flurry', 2)),
  skyfall: spec(sequence('skyfall', 2)),
  executioner: spec(sequence('executioner', 2)),
  a1: spec(sequence('fire', 2)),
  a2: spec(sequence('fire', 2)),
  a3: spec(sequence('recall', 2)),
  a4: spec(['ready', 'boltstep-out1']),
  a5: spec(['recall1', 'ultimate-activate1']),
  boltstepIn: spec(['boltstep-in1', 'idle']),
  ultimateBreak: spec(['ultimate-activate1', 'ultimate-break1']),
};
const manifest = {
  ...meta,
  idle: 'idle.png',
  showcase: 'showcase.png',
  run: { ...spec(sequence('run', 8)), frameMs: 66 },
  stunned: { ...meta, file: 'stunned.png' },
  attack,
  chamberOff,
  chambers,
  fx: effects,
  fxBounds,
  icons,
  audio: {},
  polish: {
    jump: ['jump_up.png', 'jump_apex.png'],
    fall: ['fall1.png', 'fall.png'],
    hurt: sequence('hurt', 2).map(assetFile),
    stun: ['stunned.png', 'stun2.png'],
    ko: sequence('ko', 3).map(assetFile),
    victory: sequence('victory', 3).map(assetFile),
  },
};
await sharp(path.join(out, manifest.idle)).trim()
  .resize(256, 256, { fit: 'contain', kernel: 'nearest', background: transparent }).png()
  .toFile(path.join(out, manifest.showcase));
await writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(path.join(source, 'export-measurements.json'), JSON.stringify(measurements, null, 2) + '\n');
