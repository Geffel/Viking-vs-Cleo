import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = path.dirname(fileURLToPath(import.meta.url));
const assets = path.join(root, 'assets');
await mkdir(assets, { recursive: true });
for (const family of ['anton', 'oswald']) {
  for (const file of [`${family}-latin.woff2`, 'OFL.txt']) {
    await copyFile(path.join(root, '../../public/assets/fonts', family, file), path.join(assets, file === 'OFL.txt' ? `${family}-OFL.txt` : file));
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect x="8" y="8" width="240" height="240" rx="48" fill="#0a0f1e"/>
  <path d="M52 56h70l-27 44H72l45 89-24 13-57-114z" fill="#4dc3ff"/>
  <path d="M141 56h63l16 30-58 116h-27l49-102h-67z" fill="#ff4d9d"/>
  <path d="M117 213h27" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/>
</svg>`;
await writeFile(path.join(assets, 'mark.svg'), svg);
const png = await sharp(Buffer.from(svg)).png().toBuffer();
await writeFile(path.join(assets, 'icon.png'), png);
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
await writeFile(path.join(assets, 'icon.ico'), Buffer.concat([header, png]));
console.log('Manager assets prepared from the game fonts and a vector icon.');
