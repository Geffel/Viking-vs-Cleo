// Crop the three generated KO poses and place them on a shared, foot-anchored canvas.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const teams = process.argv.slice(2).length ? process.argv.slice(2) : ['cleo', 'viking'];
const canvas = { width: 384, height: 192, anchorX: .375, anchorY: 1 };

for (const team of teams) {
  if (!['cleo', 'viking'].includes(team)) throw new Error(`Unknown KO sprite team: ${team}`);
  const source = path.join('source-images', team, 'ko-sheet.png');
  const output = path.join('public/assets', team);
  const { width, height } = await sharp(source).metadata();
  if (width % 3) throw new Error(`${source}: width must divide into three frames`);
  const cellWidth = width / 3;
  const trimmed = [];
  for (let frame = 0; frame < 3; frame++) {
    const cell = await sharp(source).extract({ left: frame * cellWidth, top: 0, width: cellWidth, height }).png().toBuffer();
    trimmed.push(await sharp(cell).trim().png().toBuffer());
  }
  const firstHeight = (await sharp(trimmed[0]).metadata()).height;
  const scale = 168 / firstHeight;
  for (let frame = 0; frame < 3; frame++) {
    const meta = await sharp(trimmed[frame]).metadata();
    const w = Math.round(meta.width * scale);
    const h = Math.round(meta.height * scale);
    if (w > canvas.width - 4 || h > canvas.height) throw new Error(`${team} KO frame ${frame + 1} does not fit`);
    const body = await sharp(trimmed[frame]).resize(w, h, { kernel: 'nearest' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // Keep the hard pixel edges used by the other runtime sprites.
    for (let i = 3; i < body.data.length; i += body.info.channels) body.data[i] = body.data[i] >= 128 ? 255 : 0;
    const pixels = await sharp(body.data, { raw: { width: w, height: h, channels: body.info.channels } }).png().toBuffer();
    const left = Math.round(canvas.width * canvas.anchorX - w / 2);
    await sharp({ create: { width: canvas.width, height: canvas.height, channels: 4, background: '#00000000' } })
      .composite([{ input: pixels, left, top: canvas.height - h }])
      .png().toFile(path.join(output, `ko${frame + 1}.png`));
  }
  const manifestPath = path.join(output, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  manifest.ko = { worldWidth: 128, worldHeight: 64, anchorX: canvas.anchorX, anchorY: canvas.anchorY, facing: manifest.facing };
  manifest.polish ??= {};
  manifest.polish.ko = ['ko1.png', 'ko2.png', 'ko3.png'];
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${team}: three KO frames prepared`);
}
