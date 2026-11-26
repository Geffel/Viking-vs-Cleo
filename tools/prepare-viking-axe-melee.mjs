// Export the three Viking axe-melee frames without changing idle or shield melee.
// The generated sheet is kept as the editable source; faint alpha noise around
// its cells is removed before measuring the character and aligning the feet.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, 'source-images');
const ASSET_DIR = path.join(ROOT, 'public', 'assets', 'viking');
const PREVIEW_DIR = path.join(ROOT, 'tmp', 'previews', 'viking');
const SHEET = path.join(SOURCE_DIR, 'viking_melee_axe_sheet_v2.png');
const MANIFEST = path.join(ASSET_DIR, 'manifest.json');
const FRAME_COUNT = 3;
const ALPHA_CLEANUP = 48;
const ALPHA_SOLID = 128;
const SOURCE_PIXELS_PER_WORLD_PIXEL = 9.25;
const OUTPUT_PIXELS_PER_WORLD_PIXEL = 3;

const sheetInfo = await sharp(SHEET).metadata();
if (!sheetInfo.width || !sheetInfo.height || sheetInfo.width % FRAME_COUNT) {
  throw new Error('Viking axe sheet must have three equal-width cells');
}
const cellWidth = sheetInfo.width / FRAME_COUNT;
const cellHeight = sheetInfo.height;
const frames = [];

for (let index = 0; index < FRAME_COUNT; index++) {
  const { data, info } = await sharp(SHEET)
    .extract({ left: index * cellWidth, top: 0, width: cellWidth, height: cellHeight })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Image generation leaves a few almost-transparent black pixels at the
  // border. They must not become part of the measured sprite bounds.
  for (let pixel = 0; pixel < data.length; pixel += info.channels) {
    if (data[pixel + 3] < ALPHA_CLEANUP) data[pixel + 3] = 0;
  }
  const source = path.join(SOURCE_DIR, `viking_melee_attack_frame_${index + 1}.png`);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .png()
    .toFile(source);

  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  const alphaAt = (x, y) => data[(y * info.width + x) * info.channels + 3];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (alphaAt(x, y) < ALPHA_CLEANUP) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) throw new Error(`Axe frame ${index + 1} is empty`);

  // Average the boot pixels near the bottom for a stable point on the floor.
  const feetTop = Math.round(y1 - (y1 - y0) * 0.08);
  let feetX = 0, feetPixels = 0;
  for (let y = feetTop; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (alphaAt(x, y) < ALPHA_SOLID) continue;
      feetX += x;
      feetPixels++;
    }
  }
  const anchorX = feetPixels ? feetX / feetPixels : (x0 + x1) / 2;
  frames.push({
    index: index + 1,
    source,
    box: { x0, y0, x1, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 },
    anchorX,
  });
}

const leftReach = Math.ceil(Math.max(...frames.map((frame) => frame.anchorX - frame.box.x0)));
const rightReach = Math.ceil(Math.max(...frames.map((frame) => frame.box.x1 - frame.anchorX + 1)));
const topReach = Math.ceil(Math.max(...frames.map((frame) => frame.box.y1 - frame.box.y0)));
const canvasWidth = leftReach + rightReach;
const canvasHeight = topReach + 1;
const outputWidth = Math.round(canvasWidth / SOURCE_PIXELS_PER_WORLD_PIXEL * OUTPUT_PIXELS_PER_WORLD_PIXEL);
const outputHeight = Math.round(canvasHeight / SOURCE_PIXELS_PER_WORLD_PIXEL * OUTPUT_PIXELS_PER_WORLD_PIXEL);

await fs.mkdir(ASSET_DIR, { recursive: true });
for (const frame of frames) {
  const cropped = await sharp(frame.source)
    .extract({ left: frame.box.x0, top: frame.box.y0, width: frame.box.width, height: frame.box.height })
    .png()
    .toBuffer();
  const placed = await sharp({
    create: {
      width: canvasWidth,
      height: canvasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{
      input: cropped,
      left: Math.round(leftReach - (frame.anchorX - frame.box.x0)),
      top: canvasHeight - frame.box.height,
    }])
    .png()
    .toBuffer();

  await sharp(placed)
    .resize(outputWidth, outputHeight, { fit: 'fill', kernel: 'nearest' })
    .png({ compressionLevel: 9 })
    .toFile(path.join(ASSET_DIR, `attack${frame.index}.png`));
}

const manifest = JSON.parse(await fs.readFile(MANIFEST, 'utf8'));
if (Array.isArray(manifest.attack)) manifest.attack = { default: manifest.attack };
manifest.attack.default = {
  files: frames.map((frame) => `attack${frame.index}.png`),
  worldWidth: +(canvasWidth / SOURCE_PIXELS_PER_WORLD_PIXEL).toFixed(2),
  worldHeight: +(canvasHeight / SOURCE_PIXELS_PER_WORLD_PIXEL).toFixed(2),
  anchorX: +(leftReach / canvasWidth).toFixed(4),
  anchorY: +((canvasHeight - 1) / canvasHeight).toFixed(4),
  facing: 'left',
};
await fs.writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);

await fs.mkdir(PREVIEW_DIR, { recursive: true });
const pad = 12;
const cell = outputWidth + pad;
const previewHeight = outputHeight + 2 * pad;
await sharp({
  create: {
    width: pad + FRAME_COUNT * cell,
    height: previewHeight,
    channels: 4,
    background: { r: 24, g: 22, b: 38, alpha: 1 },
  },
})
  .composite(frames.map((frame) => ({
    input: path.join(ASSET_DIR, `attack${frame.index}.png`),
    left: pad + (frame.index - 1) * cell,
    top: pad,
  })))
  .png()
  .toFile(path.join(PREVIEW_DIR, '_preview_axe_melee.png'));

console.log(`Viking axe melee: ${outputWidth}x${outputHeight}px per frame`);
console.log('manifest.attack.default:', JSON.stringify(manifest.attack.default));
console.log('preview: tmp/previews/viking/_preview_axe_melee.png');
