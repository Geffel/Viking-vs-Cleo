// Export approved image_gen atlases; source art and prompts remain untouched.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'source-images/diora');
const out = path.join(root, 'public/assets/diora');
const preview = path.join(source, 'previews-v1');
await Promise.all([out, `${out}/fx`, `${out}/icons`, preview].map(p => fs.mkdir(p, { recursive: true })));
const W = 480, H = 240, anchor = 192;
const meta = { worldWidth: W / 3, worldHeight: H / 3, anchorX: anchor / W, anchorY: 1, facing: 'right' };
const range = (name, n) => Array.from({ length: n }, (_, i) => `${name}${i + 1}`);
const body = [];
const measurements = [];

// Alpha cleanup removes the generator's low-opacity matte and soft fringe;
// exported art uses hard pixel edges, with ivory tunics and dark outlines intact.
async function cell(file, rect) {
  const { data, info } = await sharp(file).extract(rect).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const p = (y * info.width + x) * 4;
    data[p + 3] = data[p + 3] >= 224 ? 255 : 0;
    if (!data[p + 3]) { data[p] = data[p + 1] = data[p + 2] = 0; continue; }
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < x0) throw new Error(`Empty cell: ${file} ${JSON.stringify(rect)}`);
  return { input: await sharp(data, { raw: info }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer(), x0, y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

async function bodySheet(name, cols, rows, names, roots, baselines, scales, cuts, yCuts) {
  const file = path.join(source, name === 'idle' ? 'approval-v1/diora-idle-pixel-v1.png' : `animation-sheets-v1/${name}.png`);
  const { width, height } = await sharp(file).metadata();
  for (let i = 0; i < names.length; i++) {
    const row = Math.floor(i / cols), col = i % cols;
    const boundaries = cuts?.[row] ?? Array.from({ length: cols + 1 }, (_, c) => Math.round(width * c / cols));
    const left = boundaries[col], right = boundaries[col + 1];
    const top = yCuts?.[row] ?? Math.round(height * row / rows), bottom = yCuts?.[row + 1] ?? Math.round(height * (row + 1) / rows);
    const c = await cell(file, { left, top, width: right - left, height: bottom - top });
    const scale = Array.isArray(scales) ? scales[row] : scales;
    const w = Math.max(1, Math.round(c.width * scale)), h = Math.max(1, Math.round(c.height * scale));
    const x = Math.round(anchor - (roots[i] - left - c.x0) * scale);
    const y = Math.round(H - (baselines[i] - top - c.y0 + 1) * scale);
    if (x < 0 || y < 0 || x + w > W || y + h > H) throw new Error(`${names[i]} exceeds canvas: ${x},${y},${w},${h}`);
    const input = await sharp(c.input).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
    await sharp({ create: { width: W, height: H, channels: 4, background: '#00000000' } }).composite([{ input, left: x, top: y }]).png().toFile(`${out}/${names[i]}.png`);
    body.push(names[i]);
    measurements.push({ name: names[i], sheet: name, root: roots[i], baseline: baselines[i], scale, content: { x, y, width: w, height: h } });
  }
}

await bodySheet('idle', 1, 1, ['idle'], [755], [994], 168 / 850);
await bodySheet('running', 4, 2, range('run', 8), [284, 730, 1175, 1625, 284, 730, 1175, 1625], [420, 420, 420, 420, 864, 864, 864, 864], 168 / 345);
await bodySheet('melee', 3, 2, [...range('staff_sweep', 3), ...range('scepter_thrust', 3)], [285, 720, 1280, 280, 730, 1280], [483, 483, 483, 1006, 1006, 1006], 168 / 420, [[0, 450, 1024, 1536], [0, 512, 1024, 1536]]);
await bodySheet('support-casts', 3, 2, [...range('life_cast', 3), ...range('support_cast', 3)], [285, 785, 1280, 290, 790, 1290], [478, 478, 478, 997, 997, 997], [168 / 370, 168 / 400]);
await bodySheet('ampoule-cast', 3, 1, range('ampoule_cast', 3), [390, 1115, 1845], [703, 703, 703], 168 / 600);
await bodySheet('panacea', 2, 2, range('panacea', 4), [340, 960, 280, 975], [560, 560, 1168, 1168], 168 / 485);
await bodySheet('movement-reactions', 3, 2, ['jump_up', 'jump_apex', 'fall', 'stunned', 'hurt1', 'hurt2'], [282, 795, 1295, 275, 780, 1290], [490, 490, 490, 991, 991, 991], 168 / 400);
await bodySheet('ko-victory', 3, 2, [...range('ko', 3), ...range('victory', 3)], [280, 780, 1280, 285, 785, 1290], [464, 464, 464, 999, 999, 999], 168 / 445, [[0, 512, 1008, 1536], [0, 512, 1024, 1536]], [0, 480, 1024]);

const fx = [...range('life_ring', 3), ...range('barrier', 3), ...range('tonic', 3), 'ampoule', ...range('ampoule_cloud', 3), ...range('panacea_orb', 3), ...range('panacea_hit', 3), 'staff_trail', 'scepter_pulse'];
const icons = ['staff_sweep', 'scepter_thrust', 'life_serum', 'barrier_blend', 'battle_tonic', 'shock_ampoule', 'panacea'];
async function atlas(name, dir, cols, rows, names, size) {
  const file = path.join(source, `${dir}/${name}.png`);
  const { width, height } = await sharp(file).metadata();
  const cells = [];
  for (let i = 0; i < names.length; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const left = Math.round(width * col / cols), right = Math.round(width * (col + 1) / cols);
    const top = Math.round(height * row / rows), bottom = Math.round(height * (row + 1) / rows);
    cells.push(await cell(file, { left, top, width: right - left, height: bottom - top }));
  }
  // Preserve relative sizes within each three-frame FX sequence.
  for (let i = 0; i < names.length; i++) {
    const c = cells[i];
    const numbered = names[i].match(/^(.*?)[123]$/)?.[1];
    const peers = numbered ? cells.filter((_, j) => names[j].startsWith(numbered)) : [c];
    const scale = (size - 24) / Math.max(...peers.flatMap(p => [p.width, p.height]));
    const w = Math.max(1, Math.round(c.width * scale)), h = Math.max(1, Math.round(c.height * scale));
    const input = await sharp(c.input).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: '#00000000' } }).composite([{ input, left: Math.floor((size - w) / 2), top: Math.floor((size - h) / 2) }]).png().toFile(`${out}/${dir === 'ui-v1' ? 'icons' : 'fx'}/${names[i]}.png`);
  }
}
await atlas('support-fx', 'fx-sheets-v1', 3, 3, fx.slice(0, 9), 256);
await atlas('light-combat-fx', 'fx-sheets-v1', 4, 3, fx.slice(9), 256);
await atlas('ability-icons', 'ui-v1', 4, 2, icons, 256);

const spec = files => ({ ...meta, files: files.map(n => `${n}.png`) });
const manifest = {
  ...meta, idle: 'idle.png',
  equipmentHands: { staff: 'right', scepter: 'left', reference: 'approved idle, 2026-11-26' },
  run: { ...spec(range('run', 8)), frameMs: 85 },
  stunned: { ...meta, file: 'stunned.png' },
  attack: { m1: spec(range('staff_sweep', 3)), m2: spec(range('scepter_thrust', 3)), a1: spec(range('life_cast', 3)), a2: spec(range('support_cast', 3)), a3: spec(range('support_cast', 3)), a4: spec(range('ampoule_cast', 3)), a5: spec(range('panacea', 4)) },
  channel: { ...spec(['panacea2', 'panacea3']), frameMs: 240 },
  fx: Object.fromEntries(fx.map(n => [n, `fx/${n}.png`])),
  icons: Object.fromEntries(icons.map(n => [n, `icons/${n}.png`])),
  polish: { jump: ['jump_up.png', 'jump_apex.png', 'fall.png'], hurt: ['hurt1.png', 'hurt2.png'], ko: range('ko', 3).map(n => `${n}.png`), victory: range('victory', 3).map(n => `${n}.png`) },
};
await fs.writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
await fs.writeFile(`${source}/export-measurements.json`, JSON.stringify(measurements, null, 2) + '\n');
await sharp(`${out}/idle.png`).trim().resize(256, 256, { fit: 'contain', kernel: 'nearest', background: '#00000000' }).png().toFile(`${out}/showcase.png`);

async function contact(names, folder, filename, cols, bg) {
  const cw = 320, ch = folder ? 220 : 200, rows = Math.ceil(names.length / cols), layers = [];
  for (let i = 0; i < names.length; i++) {
    const left = (i % cols) * cw, top = Math.floor(i / cols) * ch;
    const input = await sharp(`${out}/${folder ? folder + '/' : ''}${names[i]}.png`).resize(cw - 12, ch - 30, { fit: 'contain', kernel: 'nearest', background: '#00000000' }).png().toBuffer();
    layers.push({ input, left: left + 6, top: top + 2 });
    layers.push({ input: Buffer.from(`<svg width="320" height="24"><text x="12" y="17" font-family="Arial" font-size="14" fill="${bg === '#eef0e9' ? '#16221d' : '#e8eee4'}">${names[i]}</text></svg>`), left, top: top + ch - 25 });
  }
  await sharp({ create: { width: cw * cols, height: rows * ch, channels: 4, background: bg } }).composite(layers).png().toFile(`${preview}/${filename}`);
}
await contact(body, '', 'body-dark.png', 4, '#19251f');
await contact(body, '', 'body-light.png', 4, '#eef0e9');
await contact(fx, 'fx', 'effects.png', 4, '#19251f');
await contact(icons, 'icons', 'icons.png', 4, '#19251f');
const groups = [
  ['Idle', ['idle']], ['Löpning', range('run', 8)], ['Stavsvep', range('staff_sweep', 3)], ['Spirstöt', range('scepter_thrust', 3)],
  ['Livsserum', range('life_cast', 3)], ['Barriär / Stridstonikum', range('support_cast', 3)], ['Chockampull', range('ampoule_cast', 3)],
  ['Panacea: start och återgång', range('panacea', 4)], ['Panacea: kanaliseringsloop', ['panacea2', 'panacea3']],
  ['Hopp', ['jump_up', 'jump_apex', 'fall']], ['Stun', ['stunned']], ['Träffreaktion', ['hurt1', 'hurt2']], ['KO', range('ko', 3)], ['Seger', range('victory', 3)],
  ...['life_ring', 'barrier', 'tonic', 'ampoule_cloud', 'panacea_orb', 'panacea_hit'].map(n => [n, range(`fx/${n}`, 3)]),
  ['Ampull', ['fx/ampoule']], ['Stavspår', ['fx/staff_trail']], ['Spirpuls', ['fx/scepter_pulse']],
];
const html = `<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diora – animationsgranskning</title>
<style>body{margin:0;background:#19251f;color:#e8eee4;font:16px system-ui}header{padding:24px;position:sticky;top:0;background:inherit;z-index:1;border-bottom:1px solid #74836b}h1{margin:0 0 8px}p{margin:8px 0 16px}button,label{margin:0 12px 8px 0}button{padding:8px 16px;cursor:pointer}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:16px;padding:24px}article{border:1px solid #74836b;border-radius:8px;padding:12px;overflow:hidden}h2{font-size:16px;margin:0}canvas{width:100%;height:auto;image-rendering:pixelated}small{opacity:.7}section{padding:24px;display:flex;flex-wrap:wrap;gap:24px}figure{margin:0;width:120px}figure img{width:96px;height:96px;image-rendering:pixelated}body.light{background:#eef0e9;color:#16221d}</style>
<header><h1>Diora</h1><p>40 kroppsrutor · 21 effektbilder · 7 ikoner. Staven behålls i höger hand, spiran i vänster hand genom alla serier.</p><button id="pause">Pausa</button><button id="light">Ljus / mörk bakgrund</button><label><input type="checkbox" id="flip"> Spegla hela figuren</label><label>Rutlängd <input id="speed" type="range" min="60" max="600" value="180"> <span id="ms">180</span> ms</label></header><main></main><section id="icons"></section>
<script>
const groups=${JSON.stringify(groups)}, icons=${JSON.stringify(icons)};
const entries=groups.map(([name,files])=>{const a=document.createElement('article');const h=document.createElement('h2');h.textContent=name;a.append(h);const c=document.createElement('canvas');c.width=480;c.height=240;a.append(c);const note=document.createElement('small');a.append(note);document.querySelector('main').append(a);return {files,images:files.map(f=>{const img=new Image();img.src='assets/diora/'+f+'.png';return img;}),canvas:c,note};});
for(const name of icons){const f=document.createElement('figure'),img=document.createElement('img'),label=document.createElement('figcaption');img.src='assets/diora/icons/'+name+'.png';img.alt=name;label.textContent=name;f.append(img,label);document.querySelector('#icons').append(f);}
let paused=false,elapsed=0,last=performance.now();document.querySelector('#pause').onclick=e=>{paused=!paused;e.target.textContent=paused?'Spela':'Pausa';};document.querySelector('#light').onclick=()=>document.body.classList.toggle('light');
function render(t){if(!paused)elapsed+=Math.min(100,t-last);last=t;const ms=Number(document.querySelector('#speed').value);document.querySelector('#ms').textContent=ms;for(const e of entries){const i=Math.floor(elapsed/ms)%e.images.length,img=e.images[i],ctx=e.canvas.getContext('2d');ctx.clearRect(0,0,480,240);ctx.save();ctx.imageSmoothingEnabled=false;if(document.querySelector('#flip').checked){ctx.translate(480,0);ctx.scale(-1,1);}if(img.complete&&img.naturalWidth){if(e.files[0].startsWith('fx/'))ctx.drawImage(img,140,20,200,200);else ctx.drawImage(img,0,0,480,240);}ctx.restore();e.note.textContent=(i+1)+' / '+e.images.length+' · '+e.files[i]+'.png';}requestAnimationFrame(render);}requestAnimationFrame(render);
</script></html>`;
await fs.writeFile(path.join(root, 'public/diora-preview.html'), html);
console.log(`Diora: ${body.length} body frames, ${fx.length} FX, ${icons.length} icons. Hand lock: staff RIGHT, scepter LEFT.`);
