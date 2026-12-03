// Bygger sma forhandsbilder av arenorna till kartrostningen.
//
// Utan dem visar lobbyn arenabilderna i full storlek: alla kartor laddas
// samtidigt for att ritas i smarutor. 1280x720 ar skarpt aven nar en ruta
// blir stor eller visas pa en skarm med hog pixeltathet.
//
//   node tools/prepare-map-thumbs.mjs

import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS, WORLD, mapLayoutFor } from '../shared/constants.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const outDir = join(publicDir, 'assets', 'thumbs');

const WIDTH = 1280;
const HEIGHT = 720;

await mkdir(outDir, { recursive: true });

let built = 0;
const maps = process.env.MAP_ID ? MAPS.filter((map) => map.id === process.env.MAP_ID) : MAPS;
for (const map of maps) {
  if (!map.asset) {
    console.log(`hoppar over ${map.id} - ingen arenabild`);
    continue;
  }

  const src = join(publicDir, map.asset.replace(/^\//, ''));
  const out = join(outDir, `${map.id}.jpg`);
  const layout = mapLayoutFor(map.id);
  let source = src;
  if (layout.terrain?.length) {
    const world = layout.world ?? WORLD;
    const background = await sharp(src).resize(world.w, world.h, { fit: 'fill' }).png().toBuffer();
    const layers = await Promise.all(layout.terrain.map(async (piece) => {
      const asset = join(publicDir, piece.asset.replace(/^\//, ''));
      let sprite = sharp(asset).resize(piece.w, piece.h, { fit: 'fill' });
      if (piece.flipX) sprite = sprite.flop();
      const left = Math.max(0, piece.x);
      const top = Math.max(0, piece.y);
      const width = Math.min(world.w, piece.x + piece.w) - left;
      const height = Math.min(world.h, piece.y + piece.h) - top;
      const scaled = await sprite.png().toBuffer();
      const input = await sharp(scaled).extract({ left: left - piece.x, top: top - piece.y, width, height }).png().toBuffer();
      return { input, left, top };
    }));
    const centerWidth = Math.min(world.w, WORLD.w);
    const centerHeight = Math.min(world.h, WORLD.h);
    const composed = await sharp(background).composite(layers).png().toBuffer();
    source = await sharp(composed)
      .extract({
        left: map.id === 'sakura_bridge' ? 0 : Math.floor((world.w - centerWidth) / 2),
        top: map.id === 'sakura_bridge' ? 0 : Math.floor((world.h - centerHeight) / 2),
        width: centerWidth,
        height: centerHeight,
      })
      .png()
      .toBuffer();
  }
  const info = await sharp(source)
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(out);

  console.log(`${map.id.padEnd(14)} ${WIDTH}x${HEIGHT}  ${(info.size / 1024).toFixed(0)} kB`);
  built++;
}

console.log(`\n${built} forhandsbilder i public/assets/thumbs/`);
