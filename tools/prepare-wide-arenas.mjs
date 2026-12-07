// Build modular foreground kits first, then compose the exact runtime layouts
// into review images and standalone viewers. Backdrops stay separate.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
// MAP_ID rebuilds just one composition using the existing measured kit.
// A full build also refreshes every atlas and background.
if (!process.env.MAP_ID) await import('./prepare-terrain-pieces.mjs');
const { MAPS, mapLayoutFor } = await import('../shared/constants.js');
const maps = process.env.MAP_ID ? MAPS.filter(map => map.id === process.env.MAP_ID) : MAPS;
if (!maps.length) throw new Error(`Unknown MAP_ID: ${process.env.MAP_ID}`);

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sources = path.join(root, 'source-images/environments/wide-arenas-v1');
const themes = ['deep-forest', 'ivory-city', 'nile-delta'].filter(theme => maps.some(map => mapLayoutFor(map.id).terrainTheme === theme));
// Backdrops remain separate from the modular foreground kits.
for (const theme of themes) {
  const out = path.join(root, 'public/assets/arenas', theme, 'v1');
  await fs.mkdir(out, { recursive: true });
  await sharp(path.join(sources, `${theme}-background.png`))
    .resize(3200, 1100, { fit: 'fill' }).webp({ quality: 93 }).toFile(path.join(out, 'background.webp'));
}

// Composed reviews use exactly the same geometry and assets as gameplay.
const previewDir = path.join(root, 'tmp/previews/wide-arenas');
await fs.mkdir(previewDir, { recursive: true });
for (const map of maps) {
  const layout = mapLayoutFor(map.id);
  const layers = [];
  for (const piece of layout.terrain) {
    let sprite = sharp(path.join(root, 'public', piece.asset.slice(1))).resize(piece.w, piece.h, { fit: 'fill' });
    if (piece.flipX) sprite = sprite.flop();
    const scaled = await sprite.png().toBuffer();
    const left = Math.max(0, piece.x), top = Math.max(0, piece.y);
    const width = Math.min(layout.world.w, piece.x + piece.w) - left;
    const height = Math.min(layout.world.h, piece.y + piece.h) - top;
    if (width <= 0 || height <= 0) continue;
    layers.push({ input: await sharp(scaled).extract({ left: left - piece.x, top: top - piece.y, width, height }).png().toBuffer(), left, top });
  }
  await sharp(path.join(root, 'public', map.asset.slice(1))).resize(3200, 1100, { fit: 'fill' })
    .composite(layers).webp({ quality: 93 }).toFile(path.join(previewDir, `${map.id}.webp`));
  if (map.id === 'fjord') await fs.copyFile(path.join(previewDir, 'fjord.webp'),
    path.join(root, 'public/assets/arenas/fjord/v2/fortress-preview.webp'));
}

const previewData = MAPS.map(map => {
  const layout = mapLayoutFor(map.id);
  return { name: map.name, asset: `.${map.asset}`, layout: {
    platforms: layout.platforms,
    terrain: layout.terrain.map(piece => ({ ...piece, asset: `.${piece.asset}` })),
  } };
});
const template = await fs.readFile(new URL('./wide-arenas-preview.template.html', import.meta.url), 'utf8');
await fs.writeFile(path.join(root, 'public/wide-arenas-preview.html'), template.replace('/* MAP_DATA */', JSON.stringify(previewData)));
console.log('Standalone preview: public/wide-arenas-preview.html');
