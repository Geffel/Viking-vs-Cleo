// Crop transparent source padding and pack the generated terrain at world scale.
// Original imagegen outputs and prompts stay in source-images/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { FROZEN_FJORD_MAP } from '../shared/maps/frozen-fjord.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceDir = path.join(root, 'source-images/environments/frozen-fjord/terrain-v1');
const outputDir = path.join(root, 'public/assets/fjord/v1');
// Ground strips are cropped horizontally rather than squeezed, preserving the
// scale of their stonework. Alpha is preserved; no background removal is used.
const sprites = {
  'stone-ground': { crop: { left: 574, top: 281, width: 1024, height: 219 }, width: 1024, height: 219, walkY: 6 },
  longhouse: { crop: { left: 9, top: 155, width: 1666, height: 611 }, width: 1000, height: 367, roof: { x: 100, y: 42, w: 800 }, baseY: 367 },
  platform: { crop: { left: 101, top: 164, width: 1970, height: 450 }, width: 240, height: 55, walkY: 2 },
};

await fs.mkdir(outputDir, { recursive: true });
for (const [name, sprite] of Object.entries(sprites)) {
  const source = path.join(sourceDir, `${name}.png`);
  const metadata = await sharp(source).metadata();
  if (!metadata.hasAlpha) throw new Error(`${name}: generated source must have transparency`);
  await sharp(source).extract(sprite.crop)
    .resize(sprite.width, sprite.height, { fit: 'fill' })
    .png({ compressionLevel: 9 })
    .toFile(path.join(outputDir, `${name}.png`));
  console.log(`${name}: ${sprite.width}x${sprite.height}`);
}
await fs.writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify({
  version: 1,
  source: 'source-images/environments/frozen-fjord/terrain-v1',
  sprites,
}, null, 2) + '\n');

// Static review image also works from file://, without running a game server.
const { world, terrain } = FROZEN_FJORD_MAP;
const layers = [];
for (const piece of terrain) {
  let image = sharp(path.join(root, 'public', piece.asset.slice(1)))
    .resize(piece.w, piece.h, { fit: 'fill' });
  if (piece.flipX) image = image.flop();
  const scaled = await image.png().toBuffer();
  const left = Math.max(0, piece.x);
  const top = Math.max(0, piece.y);
  const width = Math.min(world.w, piece.x + piece.w) - left;
  const height = Math.min(world.h, piece.y + piece.h) - top;
  if (width <= 0 || height <= 0) continue;
  layers.push({
    input: await sharp(scaled).extract({ left: left - piece.x, top: top - piece.y, width, height }).png().toBuffer(),
    left, top,
  });
}
await sharp(path.join(root, 'public/assets/frozen_fjord_background_wide_v1.png'))
  .composite(layers).webp({ quality: 94 })
  .toFile(path.join(outputDir, 'fortress-preview.webp'));
console.log('fortress-preview: 3200x1100');
