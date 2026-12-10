import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Game } from '../server/game.js';
import { IVORY_CITY_MAP as layout, PLAYER, POWERUP, TICK_MS, GAME_MODES, mapConfigFor } from '../shared/constants.js';
import { TERRAIN_PROFILES } from '../shared/maps/terrain-profiles.js';

const plan = JSON.parse(await fs.readFile(new URL('../Design-documents/arena-plans/ivory-city.plan.json', import.meta.url), 'utf8'));
const geometry = platforms => platforms.map(({id,x,y,w,h,ground=false}) => ({id,x,y,w,h,ground}));
assert.deepEqual(geometry(layout.platforms), geometry(plan.platforms), 'runtime follows the approved placement plan');
assert.deepEqual(layout.spawns, plan.spawns);
assert.deepEqual(layout.powerupSpawns, plan.powerupSpawns.map(({x,y})=>({x,y})));
assert.match(mapConfigFor('ivory_city').thumb, /ivory_city\.jpg\?v=5$/);
const surface = id => layout.platforms.find(p=>p.id===id);
const ground = surface('ground'), gate = surface('city-gate');
assert.equal(layout.platforms.filter(p=>!p.ground).length, 5);
assert.equal(layout.platforms.filter(p=>p.y===gate.y).length, 1, 'one gate collider prevents seam drop-through traps');
const caps = layout.terrain.filter(p=>p.pieceId);
assert.equal(caps.length, 7);
const upper = caps.filter(p=>p.surfaceId==='city-gate').sort((a,b)=>a.walkSpan.x-b.walkSpan.x);
let coveredTo = gate.x;
for (const cap of upper) {
  assert.equal(cap.walkSpan.x, coveredTo, 'all gate artwork seams must meet');
  coveredTo += cap.walkSpan.w;
}
assert.equal(coveredTo, gate.x+gate.w, 'the entire gate collider must have a painted cap');

let now = 100000;
const game = new Game({layout,mapId:'ivory_city',clock:()=>now,rng:()=>1});
const player = game.addPlayer('Ivory route walker','cleo');
const tick = () => { now += TICK_MS; game.movePlayer(player,now); };
const on = p => player.onGround && Math.abs(player.y+PLAYER.h-p.y)<.01 && player.x+PLAYER.w>p.x && player.x<p.x+p.w;
function stand(p,center) {
  Object.assign(player,{x:center-PLAYER.w/2,y:p.y-PLAYER.h,vx:0,vy:0,onGround:true,nextJumpAt:0,dropThroughUntil:0,dropThroughPlatform:null});
  player.input.left=player.input.right=false;
}
function aim(center) {
  const dx=center-player.x-PLAYER.w/2;
  player.input.left=dx < -5; player.input.right=dx > 5;
}
function walk(p,center) {
  for(let frame=0;frame<750;frame++) {
    aim(center); tick(); assert.ok(on(p),`walk stays on ${p.id}`);
    if(Math.abs(player.x+PLAYER.w/2-center)<6) {
      while(Math.abs(player.vx)>.3) {
        player.input.left=player.vx>0; player.input.right=player.vx<0;
        tick(); assert.ok(on(p));
      }
      player.input.left=player.input.right=false;
      for(let i=0;i<8;i++) tick();
      assert.ok(on(p)); return;
    }
  }
  assert.fail(`walk to ${center} timed out`);
}
for(const side of ['west','east']) {
  stand(ground,plan.spawns[side==='west'?'cleo':'viking'][0].x+PLAYER.w/2);
  for(const step of plan.routes[side]) {
    const from=surface(step.from), to=surface(step.to);
    walk(from,step.takeoffCenterX); game.action(player,'jump');
    let landed=false;
    let cleared=false;
    for(let frame=0;frame<100;frame++) {
      cleared ||= player.y+PLAYER.h<=to.y;
      if(cleared) aim(step.landingCenterX);
      tick();
      if(on(to)) { landed=true; break; }
      if(player.onGround) break;
    }
    assert.ok(landed,`${side}: ordinary jump ${from.id} -> ${to.id}`);
    assert.ok(player.x>=to.x && player.x+PLAYER.w<=to.x+to.w,'whole fighter fits on landing');
  }
  // Continue the same run across both art seams, then drop into the square.
  walk(gate,side==='west'?2000:1200);
  walk(gate,1600); game.action(player,'drop');
  for(let i=0;i<100;i++) tick();
  assert.ok(on(ground) && player.x>=1430 && player.x+PLAYER.w<=1770,'direct descent to open square');
}
for(const center of [1286,1300,1314,1886,1900,1914]) {
  stand(gate,center); game.action(player,'drop');
  for(let i=0;i<120;i++) tick();
  assert.ok(on(ground),`drop across artwork seam x=${center}`);
}
for(const dir of [1,-1]) {
  stand(ground,dir===1?30:3170);
  player.input.right=dir===1; player.input.left=dir===-1;
  for(let i=0;i<700;i++) { tick(); assert.ok(on(ground),'unblocked street through all decorative supports'); }
  assert.ok(dir===1?player.x>3100:player.x<100);
}

const profiles = Object.values(TERRAIN_PROFILES['ivory-city']);
const pixels = new Map();
async function raster(asset) {
  if(!pixels.has(asset)) pixels.set(asset,await sharp(fileURLToPath(new URL(`../public${asset}`,import.meta.url))).ensureAlpha().raw().toBuffer({resolveWithObject:true}));
  return pixels.get(asset);
}
const opaqueAt = (r,x,y) => x>=0 && y>=0 && x<r.info.width && y<r.info.height && r.data[(Math.floor(y)*r.info.width+Math.floor(x))*4+3]>=128;
for(const cap of caps) {
  const profile=profiles.find(p=>p.asset===cap.asset);
  assert.equal(cap.h,Math.round(profile.height*cap.walkSpan.w/profile.walkW),'retain original sprite proportions');
  assert.ok(layout.terrain.some(p=>p.supportsPiece===cap.pieceId),`${cap.pieceId}: visible foundation or posts`);
}
for(const support of layout.terrain.filter(p=>p.supportsPiece)) {
  const cap=caps.find(p=>p.pieceId===support.supportsPiece);
  const base=surface(support.restsOn);
  assert.equal(support.y+support.h,base.y,'support reaches the street');
  assert.equal(support.supportFor,cap.surfaceId);
  assert.ok(support.y>cap.walkSpan.y && support.y<cap.y+cap.h,'support overlaps artwork underside');
  assert.ok(!layout.platforms.includes(support),'supports are decorative, not collision walls');
  const capRaster=await raster(cap.asset);
  let contact=false;
  for(let worldY=support.y;worldY<Math.min(support.y+50,cap.y+cap.h) && !contact;worldY+=2) {
    for(let worldX=support.x;worldX<support.x+support.w;worldX+=2) {
      let u=(worldX-cap.x)/cap.w;
      if(cap.flipX) u=1-u;
      contact ||= opaqueAt(capRaster,u*capRaster.info.width,(worldY-cap.y)/cap.h*capRaster.info.height);
    }
  }
  assert.ok(contact,`${support.supportsPiece}: support must touch painted pixels`);
  const supportRaster=await raster(support.asset);
  assert.ok(supportRaster.info.channels===4);
  assert.ok([...Array(supportRaster.info.width).keys()].some(x=>opaqueAt(supportRaster,x,supportRaster.info.height-1)),'support foot remains visible');
}
for(const mode of Object.values(GAME_MODES)) {
  const match=new Game({layout,mapId:'ivory_city',gameMode:mode,clock:()=>100000,rng:()=>.5});
  for(const battleTeam of ['cleo','viking']) {
    const p=match.addPlayer(`Spawn ${battleTeam}`,'cleo',{battleTeam});
    assert.ok(Object.values(layout.spawns).flat().some(s=>s.x===p.x && s.y===p.y),'team/FFA spawn uses a supported entrance');
    assert.equal(p.y+PLAYER.h,ground.y);
  }
}
for(const point of layout.powerupSpawns) assert.ok(layout.platforms.some(p=>point.x>=p.x && point.x<=p.x+p.w && point.y+POWERUP.hover===p.y));
console.log('IVORY CITY OK: approved layout, both complete three-jump approaches, full gate crossing, seam drops, open street, seven proportioned caps, grounded artwork, team/FFA spawns and six pickup candidates');
