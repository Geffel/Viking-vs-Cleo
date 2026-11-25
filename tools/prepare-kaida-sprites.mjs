// Reproducible extraction of the approved source sheets. Never edits sources.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const src = 'source-images/kaida/animation-sheets-v1';
const out = 'public/assets/kaida';
await fs.mkdir(out, { recursive: true });
const sets = [
  ['idle','idle',1,1], ['run','running',4,2],
  ['m1','melee-1-katana-cut',3,1], ['m2','melee-2-scabbard-strike',3,1],
  ['a1','ability-1-crescent-cut',3,1], ['a2','ability-2-deflect',2,2],
  ['a3','ability-3-wind-step',3,1], ['a4','ability-4-falling-star',2,2],
  ['a5','ability-5-silent-horizon',5,1],
];
const manifest = { facing: 'right', idle: 'idle.png', attack: {} };
for (const [key,name,cols,rows] of sets) {
  const file = `${src}/${name}.png`;
  const meta = await sharp(file).metadata();
  // Horizon uses unequal spacing; boundaries are in the transparent gutters.
  const cuts = key === 'a5' ? [0,.15,.31,.48,.75,1] : key === 'a1' ? [0,.30,.71,1] : Array.from({length:cols+1},(_,i)=>i/cols);
  const frames = [];
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
    const left=Math.round(meta.width*cuts[x]), right=Math.round(meta.width*cuts[x+1]);
    const top=Math.round(meta.height*y/rows), bottom=Math.round(meta.height*(y+1)/rows);
    const cell=await sharp(file).extract({left,top,width:right-left,height:bottom-top}).png().toBuffer();
    const buf=await sharp(cell).trim().png().toBuffer();
    const m=await sharp(buf).metadata();
    frames.push({buf,w:m.width,h:m.height});
  }
  const scale=168/Math.max(...frames.map(f=>f.h));
  // Common canvas, stable torso anchor, nearest-neighbour runtime export.
  const W=384,H=192, anchor=144;
  const files=[];
  for(const [i,f] of frames.entries()) {
    const {data,info}=await sharp(f.buf).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const xs=[];
    for(let y=Math.floor(f.h*.43);y<Math.floor(f.h*.66);y++) for(let x=0;x<f.w;x++) if(data[(y*f.w+x)*info.channels+3]>128) xs.push(x);
    xs.sort((a,b)=>a-b);
    const root=xs[Math.floor(xs.length*.5)] ?? f.w/2;
    const w=Math.max(1,Math.round(f.w*scale)),h=Math.max(1,Math.round(f.h*scale));
    const filename=key==='idle'?'idle.png':`${key}_${i+1}.png`;
    await sharp({create:{width:W,height:H,channels:4,background:'#00000000'}})
      .composite([{input:await sharp(f.buf).resize(w,h,{kernel:'nearest'}).png().toBuffer(),left:Math.max(0,Math.min(W-w,Math.round(anchor-root*scale))),top:H-h}])
      .png().toFile(`${out}/${filename}`);
    files.push(filename);
  }
  const spec={files,worldWidth:W/3,worldHeight:H/3,anchorX:anchor/W,anchorY:1,facing:'right'};
  if(key==='idle') Object.assign(manifest,{...spec,files:undefined});
  else if(key==='run') manifest.run={...spec,frameMs:85};
  else manifest.attack[key]=spec;
}
await fs.writeFile(`${out}/manifest.json`,JSON.stringify(manifest,null,2)+'\n');
await fs.mkdir(`${out}/icons`, { recursive: true });
for (const [slot, frame] of [['m1',2],['m2',2],['a1',2],['a2',3],['a3',2],['a4',3],['a5',4]]) {
  await sharp(`${out}/${slot}_${frame}.png`).trim().resize(128,128,{fit:'contain',kernel:'nearest',background:'#00000000'}).png().toFile(`${out}/icons/${slot}.png`);
}
console.log('Kaida: 34 frames prepared, including idle, run, melee and five abilities.');
