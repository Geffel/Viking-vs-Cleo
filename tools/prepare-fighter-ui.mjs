import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// Gameplay frames share a canvas and foot anchor with attacks. UI portraits
// need equal transparent margins instead; keep the gameplay files untouched.
export async function prepareFighterPortrait(fighter) {
  const directory = path.join(root, 'public/assets', fighter);
  const { data, info } = await sharp(path.join(directory, 'idle.png'))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = -1, bottom = -1;
  let visibleLeft = info.width, visibleTop = info.height, visibleRight = -1, visibleBottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * info.channels + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (data[(y * info.width + x) * info.channels + 3] < 16) continue;
      visibleLeft = Math.min(visibleLeft, x);
      visibleRight = Math.max(visibleRight, x);
      visibleTop = Math.min(visibleTop, y);
      visibleBottom = Math.max(visibleBottom, y);
    }
  }
  if (visibleRight < 0) throw new Error(`${fighter}: idle portrait is transparent`);
  // Keep the original canvas size so height/max-width constrained UI keeps
  // the same figure scale. Match pixel parity for an exact silhouette center,
  // and enlarge only if needed to preserve the faintest edge pixels.
  const visibleWidth = visibleRight - visibleLeft + 1;
  const visibleHeight = visibleBottom - visibleTop + 1;
  const canvasWidth = Math.max(info.width,
    visibleWidth + 2 * Math.max(visibleLeft - left, right - visibleRight));
  const canvasHeight = Math.max(info.height,
    visibleHeight + 2 * Math.max(visibleTop - top, bottom - visibleBottom));
  const marginX = Math.ceil((canvasWidth - visibleWidth) / 2);
  const marginY = Math.ceil((canvasHeight - visibleHeight) / 2);
  await sharp(data, { raw: info })
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .extend({
      left: marginX - (visibleLeft - left), right: marginX - (right - visibleRight),
      top: marginY - (visibleTop - top), bottom: marginY - (bottom - visibleBottom),
      background: '#00000000',
    })
    .png({ compressionLevel: 9 })
    .toFile(path.join(directory, 'showcase.png'));
  console.log(`${fighter}: centered UI portrait exported`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const fighter of ['cleo', 'viking']) await prepareFighterPortrait(fighter);
}
