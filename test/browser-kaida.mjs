import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';
import { Game } from '../server/game.js';
import { ABILITIES, ABILITY_TUNING, GAME_MODES, PLAYER, TICK_MS } from '../shared/constants.js';
const executablePath=process.env.VVC_BROWSER_PATH || ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);
function reflectionFixtures() {
  return [-1,1].flatMap(facing => [
    ['viking','a1'],['viking','a4'],['cleo','a4'],['kaida','a1'],['corvin','m1'],['corvin','a1'],['corvin','a2'],
  ].map(([fighter,slot]) => {
    let time=100000;
    const game=new Game({clock:()=>time,rng:()=>0.5,gameMode:GAME_MODES.freeForAll,
      layout:{platforms:[{x:0,y:700,w:1600,h:200,ground:true}],powerupSpawns:[],
        spawns:{cleo:[{x:200,y:700-PLAYER.h}],viking:[{x:600,y:700-PLAYER.h}]}}});
    const kaida=game.addPlayer('Kaida','kaida'),shooter=game.addPlayer('Shooter',fighter);
    Object.assign(kaida,{x:500,y:700-PLAYER.h,facing,onGround:true,invulnUntil:0});
    Object.assign(shooter,{x:500+facing*250,y:kaida.y,facing:-facing,onGround:true,invulnUntil:0});
    const advance=ms=>{const end=time+ms;while(time<end){time=Math.min(end,time+TICK_MS);game.update();}};
    game.action(shooter,slot);
    if(fighter==='cleo') {advance(2200);game.releaseAction(shooter,slot);}
    if(fighter==='corvin' && slot!=='m1') advance(ABILITY_TUNING.corvin[ABILITIES.corvin[slot].id].windupMs-20);
    game.action(kaida,'a2');
    const reflected=()=>game.projectiles.some(pr=>pr.deflected)||shooter.corvin?.bolts.some(b=>b.reflected);
    for(let ticks=0;!reflected()&&ticks<30;ticks++) advance(TICK_MS);
    assert.ok(reflected(),`${fighter}/${slot} fixture must reflect through real server collision`);
    return {snapshot:game.snapshot(),selfId:kaida.id,label:`${fighter} ${slot} ${facing>0?'right':'left'}`,facing};
  }));
}
let server,browser;
try {
  server=await startTestServer({authenticatedProfiles:['Kaida Tester']});
  browser=await launchTestBrowser({executablePath,headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  await context.addCookies([{name:'vvc_session',value:decodeURIComponent(server.authCookies[0].split('=',2)[1]),url:server.origin}]);
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Melee cooldown lasts only 250 ms. Observe the authoritative cast FX at
  // the socket boundary, before pressing each real keyboard key.
  let pendingCast = null;
  page.on('websocket', socket => socket.on('framereceived', frame => {
    const message = JSON.parse(String(frame.payload));
    if (message.t !== 'state' || !pendingCast) return;
    if (message.fx.some(fx => fx.id === pendingCast.id && fx.slot === pendingCast.slot
      && (fx.k === 'swing' || fx.k === 'kaida_cast'))) pendingCast.resolve();
  }));
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.locator('#open-instructions').click();
  await page.locator('#instructions-tab-abilities').click();
  await page.locator('#instructions-fighter-kaida').click();
  const damageRows=await page.locator('#instructions-abilities .instructions-ability-card').allTextContents();
  for(const [index,range] of ['6-21','6-21','14–24','12–19','10–14','22–34','54–72'].entries()) {
    assert.ok(damageRows[index].includes(`${range} damage`),`Kaida info row ${index} shows buffed damage`);
  }
  assert.ok(damageRows[5].includes('7–12 damage'),'Falling star info includes buffed landing damage');
  await page.locator('#instructions-close').click();
  await page.locator('#create-match').click();
  await page.locator('#match-room').waitFor({state:'visible',timeout:10000});
  await page.locator('[data-character="kaida"]').waitFor({state:'visible',timeout:10000});
  assert.equal(await page.locator('[data-character="kaida"]').isVisible(),true,'Kaida is available in Team Fight');
  await page.locator('[data-game-mode="freeForAll"]').click();
  await page.locator('[data-character="kaida"]').click();
  await page.locator('#start-match').click();
  await page.locator('[data-map-id]').first().click();
  await page.locator('#hud').waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>window.vvc.net.selfTeam==='kaida');
  await page.waitForFunction(()=>window.vvc.net.match?.phase==='playing');
  assert.equal(await page.locator('.ability[data-slot="a3"] .timer').textContent(),'3');
  await page.evaluate(()=>window.vvc.renderer.animationsReady);
  assert.deepEqual(await page.evaluate(()=>window.vvc.renderer.spriteErrors),[]);
  assert.equal(await page.evaluate(()=>Object.keys(window.vvc.renderer.sprites.kaida.fx).length),18);
  const reflectionPreview=await page.evaluate(async fixtures=>{
    const {Net}=await import('/js/net.js');
    const {drawCorvinBolts}=await import('/js/corvin-render.js');
    const renderer=window.vvc.renderer;
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=600;
    const ctx=canvas.getContext('2d');
    const painted=[];
    for(const [index,fixture] of fixtures.entries()) {
      const net=new Net();net.selfId=fixture.selfId;net.onState(fixture.snapshot);
      const projectiles=net.sampleProjectiles(),bolts=net.sampleCorvinBolts();
      const projectile=projectiles[0]??bolts[0];
      if(projectiles.length+bolts.length!==1||projectile.f!==fixture.facing) throw new Error(`Invalid reflected snapshot: ${fixture.label}`);
      const tile=document.createElement('canvas');tile.width=256;tile.height=150;
      const draw=tile.getContext('2d');draw.translate(128-projectile.x,75-projectile.y);
      renderer.drawProjectiles(draw,projectiles);
      drawCorvinBolts(draw,bolts,[...net.latest.players.values()],new Set([fixture.selfId]),{freeForAll:true},renderer.sprites.corvin,performance.now());
      const pixels=draw.getImageData(0,0,256,150).data;
      const count=pixels.filter((value,i)=>i%4===3&&value>0).length;
      if(count<20) throw new Error(`Reflected projectile did not render: ${fixture.label}`);
      painted.push(count);
      const x=index%4*256,y=Math.floor(index/4)*150;
      ctx.fillStyle='#182331';ctx.fillRect(x,y,256,150);ctx.drawImage(tile,x,y);
      ctx.fillStyle='#ffffff';ctx.font='14px sans-serif';ctx.fillText(fixture.label,x+12,y+22);
    }
    return {painted,png:canvas.toDataURL('image/png').split(',')[1]};
  },reflectionFixtures());
  assert.equal(reflectionPreview.painted.length,14,'all reflected projectile types render in both directions from late-join snapshots');
  await fs.mkdir('tmp/previews/kaida',{recursive:true});
  await fs.writeFile('tmp/previews/kaida/reflected-projectiles.png',Buffer.from(reflectionPreview.png,'base64'));
  await page.evaluate(()=>{
    const r=window.vvc.renderer;
    const base={id:1,by:1,x:320,y:320,f:1,team:'kaida'};
    const cases=[
      [{k:'kaida_cast',slot:'a1',...base},[13],0],
      [{k:'kaida_cast',slot:'a3',...base},[14],0],
      [{k:'kaida_cast',slot:'a4',...base},[13],0],
      [{k:'kaida_cast',slot:'a5',...base},[16],1],
      [{k:'kaida_deflect',...base},[18],1],
      [{k:'kaida_crescent_hit',...base},[16],1],
      [{k:'kaida_impact',...base},[28,12],1],
      [{k:'kaida_horizon',...base},[24],1],
    ];
    for(const [fx,counts,flashes] of cases) {
      r.effects.length=0;
      r.behindEffects.length=0;
      r.addFx(fx);
      const batches=r.effects.filter(effect=>effect.kind==='kaida_sparks');
      if(JSON.stringify(batches.map(batch=>batch.particles.length))!==JSON.stringify(counts)) {
        throw new Error(`${fx.k}/${fx.slot??''} changed Kaida particle counts`);
      }
      if(r.effects.some(effect=>effect.kind==='spark')) throw new Error(`${fx.k} emitted unbatched particles`);
      if(r.effects.filter(effect=>effect.kind==='flash').length!==flashes) {
        throw new Error(`${fx.k}/${fx.slot??''} changed Kaida flash count`);
      }
    }
    r.effects.length=0;
    r.behindEffects.length=0;
    r.shake.amp=0;
  });
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(()=>{
    const renderer=window.vvc.renderer;
    const player=[...window.vvc.net.latest.players.values()].find(p=>p.tm==='kaida');
    renderer.addFx({k:'kaida_cast',slot:'a2',id:player.i,x:player.x+22,y:player.y+22,f:1,team:'kaida'});
    return renderer.effects.find(e=>e.kind==='float' && e.text==='Deflect')?.text;
  }),'Deflect');
  await fs.mkdir('tmp/previews/kaida',{recursive:true});
  await page.waitForTimeout(100);
  await page.screenshot({path:'tmp/previews/kaida/deflect.png'});
  await page.evaluate(()=>{
    const player=[...window.vvc.net.latest.players.values()].find(p=>p.tm==='kaida');
    window.vvc.renderer.addFx({k:'kaida_impact',id:player.i,x:player.x+22,y:player.y+44,f:1,team:'kaida'});
  });
  await page.waitForTimeout(190);
  await page.screenshot({path:'tmp/previews/kaida/falling-star-impact.png'});
  for(const [key,slot] of [['q','m1'],['e','m2'],['1','a1'],['2','a2'],['3','a3'],['4','a4'],['5','a5']]) {
    console.log('Testing',slot);
    // Both melee slots share a cooldown. A stale rendered view is correctly
    // rejected by the server, so press E only after the next fresh frame.
    if(slot==='m2') await page.waitForFunction(() => {
      const net = window.vvc.net;
      return !net.self()?.cd?.m2 && net.lastView && net.latest.seq - net.lastView.self <= 1;
    }, null, {timeout:60000});
    const id = await page.evaluate(() => window.vvc.net.selfId);
    let timer;
    const accepted = new Promise((resolve, reject) => {
      pendingCast = { id, slot, resolve };
      timer = setTimeout(() => reject(new Error(`Server did not execute Kaida ${slot}`)), 10000);
    });
    try {
      await page.keyboard.press(key);
      await accepted;
    } finally {
      clearTimeout(timer);
      pendingCast = null;
    }
    if(slot==='a3') {
      await page.waitForFunction(()=>[...window.vvc.net.latest.players.values()].find(p=>p.tm==='kaida')?.wc===2);
      await page.waitForFunction(()=>document.querySelector('.ability[data-slot="a3"] .timer')?.textContent==='2');
      assert.equal(await page.locator('.ability[data-slot="a3"] .timer').textContent(),'2');
    }
    await page.waitForTimeout(slot==='a4'?1900:slot==='a2'?900:400);
  }
  await fs.mkdir('tmp/previews/kaida',{recursive:true});
  await page.screenshot({path:'tmp/previews/kaida/playable.png'});
  // Return through the real lobby and test the separate training entry path.
  await page.getByRole('button',{name:'Return to menu',exact:true}).click();
  await page.locator('#training-mode').click();
  await page.locator('[data-character="kaida"]').click();
  await page.locator('[data-map-id]').first().click();
  await page.locator('#hud').waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>window.vvc.net.selfTeam==='kaida');
  assert.equal(await page.evaluate(()=>window.vvc.hud.slots.a3.total),5000,'Wind step HUD uses training cooldown');
  await page.locator('[data-training-character="cleo"]').click();
  await page.waitForFunction(()=>window.vvc.net.selfTeam==='cleo');
  await page.locator('[data-training-character="kaida"]').click();
  await page.waitForFunction(()=>window.vvc.net.selfTeam==='kaida');
  assert.deepEqual(errors,[]);
  console.log('BROWSER KAIDA OK: FFA selection, sprites, seven actions, training and live character switching');
} finally { await browser?.close();await server?.stop(); }
