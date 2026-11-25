import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const sourceDir = path.join('source-images', 'kaida', 'ui-v2');
const outputDir = path.join('public', 'assets', 'kaida', 'ui-v2');

const assets = [
  { name: 'showcase', size: 384, keep: 1 },
  { name: 'crescent-cut', size: 256, minPixels: 50 },
  { name: 'deflect', size: 256, minPixels: 20 },
  { name: 'wind-step', size: 256, keep: 1 },
  { name: 'falling-star', size: 256, minPixels: 100 },
  { name: 'silent-horizon', size: 256, keep: 1 },
];

function cleanIslands(data, width, height, asset) {
  const seen = new Uint8Array(width * height);
  const components = [];

  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || data[start * 4 + 3] === 0) continue;
    const pixels = [start];
    seen[start] = 1;

    for (let cursor = 0; cursor < pixels.length; cursor += 1) {
      const index = pixels[cursor];
      const x = index % width;
      const y = Math.floor(index / width);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nextX = x + dx;
          const nextY = y + dy;
          if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
          const next = nextY * width + nextX;
          if (seen[next] || data[next * 4 + 3] === 0) continue;
          seen[next] = 1;
          pixels.push(next);
        }
      }
    }
    components.push(pixels);
  }

  components.sort((a, b) => b.length - a.length);
  const kept = asset.keep ? components.slice(0, asset.keep) : components.filter((component) => component.length >= asset.minPixels);
  const keepPixels = new Uint8Array(width * height);
  for (const component of kept) for (const index of component) keepPixels[index] = 1;

  for (let index = 0; index < keepPixels.length; index += 1) {
    if (keepPixels[index]) continue;
    const offset = index * 4;
    data[offset] = 0;
    data[offset + 1] = 0;
    data[offset + 2] = 0;
    data[offset + 3] = 0;
  }
}

await fs.mkdir(outputDir, { recursive: true });
for (const asset of assets) {
  const input = path.join(sourceDir, `${asset.name}.png`);
  const output = path.join(outputDir, `${asset.name}.png`);
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .resize(asset.size, asset.size, {
      fit: 'contain',
      kernel: 'nearest',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .raw()
    .toBuffer({ resolveWithObject: true });

  cleanIslands(data, info.width, info.height, asset);
  await sharp(data, { raw: info }).png({ compressionLevel: 9, palette: true, quality: 100 }).toFile(output);
}

console.log(`Kaida UI: ${assets.length} presentation assets exported to ${outputDir}.`);
