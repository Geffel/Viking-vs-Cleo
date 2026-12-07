// Slice each atlas cell around its dominant opaque component. The broad flat
// top becomes a measured walk span; spreading roots/column bases can overhang.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const kits = {
  'deep-forest': ['ground', 'ruin-ground', 'branch', 'slab', 'stump', 'arch', 'root-island', 'log-deck'],
  'ivory-city': ['ground', 'garden-ground', 'balcony', 'rubble', 'tower', 'arch', 'awning', 'column'],
  'nile-delta': ['ground', 'quay-ground', 'lintel', 'raft', 'column', 'gate', 'obelisk', 'deck'],
  sakura: ['ground', 'stone-ground', 'veranda', 'boulder', 'terrace', 'gate', 'roof', 'pedestal'],
  fjord: ['ground', 'quay-ground', 'walkway', 'ice-shelf', 'rock', 'arch', 'ship-deck', 'rune'],
};
const profiles = {};
for (const [theme, names] of Object.entries(kits)) {
  const source = path.join(root, 'source-images/environments/terrain-v2', `${theme}.png`);
  const metadata = await sharp(source).metadata();
  if (!metadata.hasAlpha) throw new Error(`${theme}: preserve generated transparency`);
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cw = Math.floor(info.width / 2);
  const out = path.join(root, 'public/assets/arenas', theme, 'v2');
  await fs.mkdir(out, { recursive: true });
  const sprites = {};
  for (const [index, name] of names.entries()) {
    const row = Math.floor(index / 2);
    const ox = index % 2 * cw, oy = Math.floor(row * info.height / 4);
    const ch = Math.floor((row + 1) * info.height / 4) - oy;
    const seen = new Uint8Array(cw * ch), queue = new Int32Array(cw * ch);
    const alpha = (x, y) => data[((oy + y) * info.width + ox + x) * 4 + 3];
    let best = null;
    for (let sy = 0; sy < ch; sy++) for (let sx = 0; sx < cw; sx++) {
      const start = sy * cw + sx;
      if (seen[start] || alpha(sx, sy) < 192) continue;
      let head = 0, tail = 1, left = sx, right = sx, top = sy, bottom = sy;
      queue[0] = start; seen[start] = 1;
      while (head < tail) {
        const n = queue[head++], x = n % cw, y = Math.floor(n / cw);
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
          const next = ny * cw + nx;
          if (!seen[next] && alpha(nx, ny) >= 192) { seen[next] = 1; queue[tail++] = next; }
        }
      }
      if (!best || tail > best.area) best = { left, right, top, bottom, area: tail };
    }
    if (!best) throw new Error(`${theme}/${name}: no sprite`);
    const bw = best.right - best.left + 1;
    let walkTop, span;
    function longestRun(y) {
      let run = 0, result = { left: 0, right: -1, w: 0 };
      for (let x = best.left; x <= best.right; x++) {
        run = alpha(x, y) >= 192 ? run + 1 : 0;
        if (run > result.w) result = { left: x - run + 1, right: x, w: run };
      }
      return result;
    }
    for (let y = best.top; y <= best.bottom; y++) {
      const run = longestRun(y);
      if (run.w >= bw * 0.48) { walkTop = y; span = run; break; }
    }
    if (walkTop === undefined) throw new Error(`${theme}/${name}: no continuous walking edge`);
    const edgeWindowEnd = Math.min(walkTop + 4, best.bottom);
    for (let y = walkTop; y <= edgeWindowEnd; y++) {
      const run = longestRun(y);
      if (run.w > span.w) { span = run; walkTop = y; }
    }
    let crop, sprite;
    if (index < 2) {
      const bottom = best.bottom + 1;
      const pad = Math.max(2, Math.round((bottom - walkTop) * 4 / 220));
      crop = { left: ox + best.left + 24, top: oy + walkTop - pad, width: bw - 48, height: bottom - walkTop + pad };
      sprite = { width: 768, height: 224, walkX: 0, walkY: 4, walkW: 768, ground: true };
      await sharp(source).extract(crop).resize(768, 224, { fit: 'fill' }).png().toFile(path.join(out, `${name}.png`));
    } else {
      const left = Math.max(0, best.left - 2), top = Math.max(0, walkTop - 3);
      const right = Math.min(cw, best.right + 3), bottom = Math.min(ch, best.bottom + 3);
      crop = { left: ox + left, top: oy + top, width: right - left, height: bottom - top };
      sprite = { width: crop.width, height: crop.height, walkX: span.left + 2 - left, walkY: walkTop - top, walkW: span.w - 4 };
      await sharp(source).extract(crop).png().toFile(path.join(out, `${name}.png`));
    }
    sprites[name] = { ...sprite, crop, asset: `/assets/arenas/${theme}/v2/${name}.png` };
    console.log(`${theme}/${name}: ${sprite.width}x${sprite.height}, top ${sprite.walkX}/${sprite.walkY}/${sprite.walkW}`);
  }
  profiles[theme] = sprites;
  await fs.writeFile(path.join(out, 'manifest.json'), JSON.stringify({ version: 2, source: `source-images/environments/terrain-v2/${theme}.png`, sprites }, null, 2) + '\n');
}
await fs.writeFile(path.join(root, 'shared/maps/terrain-profiles.js'),
  '// Generated by tools/prepare-terrain-pieces.mjs. Source crops and walking spans.\nexport const TERRAIN_PROFILES = ' + JSON.stringify(profiles, null, 2) + ';\n');
