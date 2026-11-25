// Build the remaining Kaida assets without replacing the original animation sheets.
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = 'public/assets/kaida';
const source = 'source-images/kaida/additional-v1';
const bodyNames = ['stunned', 'jump_up', 'jump_apex', 'fall', 'hurt1', 'hurt2', 'ko1', 'ko2', 'ko3', 'victory1', 'victory2', 'victory3'];
await fs.mkdir(`${out}/fx`, { recursive: true });
await fs.mkdir(`${out}/icons`, { recursive: true });

// Source art is trimmed, then fitted to the same 384x192, 3x runtime canvas.
for (const name of bodyNames) {
  const input = path.join(source, `${name}.png`);
  const trimmed = await sharp(input).ensureAlpha().trim().png().toBuffer();
  const { width, height } = await sharp(trimmed).metadata();
  const scale = Math.min(168 / height, (name === 'ko3' ? 240 : 340) / width);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const body = await sharp(trimmed).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
  const left = Math.max(0, Math.min(384 - w, Math.round(144 - w * .5)));
  const airborne = ['jump_up', 'jump_apex', 'fall'].includes(name);
  const top = airborne ? Math.round((192 - h) / 2) : 192 - h;
  await sharp({ create: { width: 384, height: 192, channels: 4, background: '#00000000' } })
    .composite([{ input: body, left, top }]).png().toFile(`${out}/${name}.png`);
}

// Existing 34 body poses already have gameplay filenames. Add the design-list names
// as stable aliases, leaving the in-use files intact.
const aliases = new Map();
for (let i = 1; i <= 8; i++) aliases.set(`run${i}`, `run_${i}`);
for (let i = 1; i <= 3; i++) {
  aliases.set(`katana_cut${i}`, `m1_${i}`);
  aliases.set(`scabbard_strike${i}`, `m2_${i}`);
  aliases.set(`crescent_cast${i}`, `a1_${i}`);
  aliases.set(`wind_step${i}`, `a3_${i}`);
}
['deflect_enter', 'deflect_hold', 'deflect_success', 'deflect_recover'].forEach((name, i) => aliases.set(name, `a2_${i + 1}`));
for (let i = 1; i <= 4; i++) aliases.set(`falling_star${i}`, `a4_${i}`);
for (let i = 1; i <= 5; i++) aliases.set(`silent_horizon${i}`, `a5_${i}`);
for (const [name, old] of aliases) await fs.copyFile(`${out}/${old}.png`, `${out}/${name}.png`);

const cyan = '#a9f4f4', white = '#f3ffff', dim = '#72d8e2';
const svg = (parts, w = 128, h = 64) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts}</svg>`;
const poly = (points, fill = cyan, opacity = 1) => `<polygon points="${points}" fill="${fill}" opacity="${opacity}"/>`;
const line = (x1, y1, x2, y2, width, color = cyan, opacity = 1) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="square" opacity="${opacity}"/>`;
const burst = (radius, rays = 8, offset = 0) => {
  let s = poly(`64,${32-radius*.32} ${64+radius*.32},32 64,${32+radius*.32} ${64-radius*.32},32`, white);
  for (let i = 0; i < rays; i++) {
    const a = (i + offset) * Math.PI * 2 / rays;
    const inner = radius * .48, outer = radius * (i % 2 ? .9 : 1);
    s += line(64 + Math.cos(a)*inner, 32 + Math.sin(a)*inner, 64 + Math.cos(a)*outer, 32 + Math.sin(a)*outer, i % 2 ? 2 : 3, i % 2 ? dim : white, .9);
  }
  return s;
};
const fx = new Map();
fx.set('crescent_projectile', svg(`<path d="M30 52 Q78 42 102 6 Q90 39 44 59Z" fill="${cyan}"/>` + poly('76,20 100,6 88,32 51,53', white, .82) + line(21,56,51,56,2,dim,.6)));
for (let i = 1; i <= 3; i++) fx.set(`crescent_hit${i}`, svg(burst([9,24,16][i-1], 8, i*.3) + (i > 1 ? burst([0,13,7][i-1], 4, .5) : '')));
for (let i = 1; i <= 3; i++) fx.set(`deflect_flash${i}`, svg(burst([11,25,14][i-1], 8, .5) + line(45,49,84,13, i===2?4:2, white, .8) + line(43,15,83,48, i===2?4:2, dim, .7)));
for (let i = 1; i <= 3; i++) {
  const len = [44,82,58][i-1];
  fx.set(`wind_trail${i}`, svg(poly(`${112-len},21 111,18 85,23 ${112-len*.72},25`,cyan,.65) + poly(`${120-len},37 116,35 90,38 ${120-len*.75},42`,white,.85) + poly(`${104-len*.7},50 100,49 79,51 ${104-len*.55},54`,dim,.55)));
}
for (let i = 1; i <= 3; i++) {
  const size = [13,29,18][i-1];
  fx.set(`falling_impact${i}`, svg(poly(`64,57 ${64-size*.24},${57-size} 59,51`,white) + poly(`64,57 ${64+size*.25},${57-size*.85} 70,52`,cyan) + poly(`${64-size*1.5},55 64,53 ${64+size*1.5},55 64,59`,dim,.72) + line(64-size*1.6,60,64+size*1.6,60,2,white,.8)));
}
fx.set('horizon_telegraph', svg(poly('4,32 16,31 112,31 124,32 112,33 16,33',white,.52)));
for (let i = 1; i <= 4; i++) {
  const spread = [20,42,55,34][i-1];
  const alpha = [0.55,.85,1,.55][i-1];
  fx.set(`horizon_slash${i}`, svg(poly(`${64-spread},43 ${64+spread},20 ${64+spread-8},28 ${64-spread+7},47`,cyan,alpha) + poly(`${64-spread+7},41 ${64+spread-7},22 ${64+spread-17},27 ${64-spread+17},45`,white,alpha) + line(64-spread-6,49,64+spread+4,17,2,dim,alpha*.7)));
}
for (const [name, art] of fx) {
  await sharp(Buffer.from(art)).png().resize(256, 128, { kernel: 'nearest' }).toFile(`${out}/fx/${name}.png`);
}

// Distinct symbolic HUD art at 256px master resolution, designed to read at 48px.
const iconArt = new Map([
  ['katana_cut', line(9,34,52,31,5,white)+poly('46,26 59,31 46,36',cyan)+line(13,41,30,41,3,dim,.7)],
  ['scabbard_strike', line(16,48,43,14,9,'#5c6886')+line(18,48,45,14,3,white)+poly('39,13 47,7 49,21',cyan)],
  ['crescent_cut', `<path d="M13 49 Q48 43 51 10 Q57 45 20 54Z" fill="${cyan}"/>`],
  ['deflect', line(13,13,49,50,5,white)+line(13,50,49,13,5,cyan)+poly('32,21 35,29 43,32 35,35 32,43 29,35 21,32 29,29',white)],
  ['wind_step', poly('18,44 32,43 40,50 29,54 18,51',white)+line(8,24,35,24,3,cyan,.8)+line(5,32,28,32,2,dim,.7)],
  ['falling_star', line(32,8,32,44,5,white)+poly('24,40 40,40 32,56',cyan)+line(12,21,52,21,2,dim,.7)],
  ['silent_horizon', `<circle cx="32" cy="32" r="20" fill="none" stroke="${dim}" stroke-width="4"/>`+line(5,32,59,32,4,white)],
]);
for (const [name, art] of iconArt) {
  await sharp(Buffer.from(svg(art,64,64))).png().resize(256,256,{kernel:'nearest'}).toFile(`${out}/icons/${name}.png`);
}

const manifestPath = `${out}/manifest.json`;
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
manifest.stunned = { file: 'stunned.png', worldWidth: 128, worldHeight: 64, anchorX: .375, anchorY: 1, facing: 'right' };
manifest.fx = Object.fromEntries([...fx.keys()].map(name => [name, `fx/${name}.png`]));
manifest.icons = Object.fromEntries([...iconArt.keys()].map(name => [name, `icons/${name}.png`]));
manifest.polish = {
  jump: ['jump_up.png', 'jump_apex.png', 'fall.png'],
  hurt: ['hurt1.png', 'hurt2.png'],
  ko: ['ko1.png', 'ko2.png', 'ko3.png'],
  victory: ['victory1.png', 'victory2.png', 'victory3.png'],
};
await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Kaida completed: 12 new body poses, ${fx.size} FX, ${iconArt.size} named icons, ${aliases.size} body aliases.`);
