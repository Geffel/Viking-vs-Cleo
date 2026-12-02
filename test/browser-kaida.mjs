import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startTestServer } from './test-server.mjs';
const executablePath=process.env.VVC_BROWSER_PATH || ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);
let server,browser;
try {
  server=await startTestServer({authenticatedProfiles:['Kaida Tester']});
  browser=await chromium.launch({executablePath,headless:true});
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
