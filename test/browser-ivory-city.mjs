import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { IVORY_CITY_MAP as layout, PLAYER } from '../shared/constants.js';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
assert.ok(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');
const output = 'tmp/previews/ivory-city';
const errors = [], failures = [];
let server, browser, currentPage;
try {
  await mkdir(output,{recursive:true});
  server = await startTestServer({authenticatedProfiles:['Ivory runner','Ivory opponent']});
  browser = await launchTestBrowser({executablePath,headless:true});
  async function session(index) {
    const context = await browser.newContext({viewport:{width:1440,height:900}});
    await context.addCookies([{name:'vvc_session',value:decodeURIComponent(server.authCookies[index].split('=',2)[1]),url:server.origin}]);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      if(response.status()>=400 && /\/assets\//.test(response.url())) failures.push(response.url());
    });
    return {context,page};
  }
  async function playing(page) {
    await page.waitForFunction(()=>window.vvc?.net.match?.phase==='playing' && window.vvc.net.self()?.g && window.vvc.renderer.platforms.some(p=>p.id==='city-gate'));
    await page.locator('#fight-overlay').waitFor({state:'hidden'});
    await page.locator('#hud').waitFor({state:'visible'});
    await page.waitForFunction(()=>window.vvc.renderer.arena && [...window.vvc.renderer.terrainImages.values()].every(Boolean));
  }
  const {context,page} = await session(0);
  currentPage = page;
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.locator('#training-mode').click();
  await page.locator('[data-character="cleo"]').click();
  await page.locator('[data-map-id="ivory_city"]').click();
  await playing(page);
  await page.waitForTimeout(1500);
  const initialCamera = await page.evaluate(()=>window.vvc.renderer.camera.x);
  const terrain = await page.evaluate(()=>window.vvc.renderer.terrain);
  assert.equal(terrain.filter(p=>p.pieceId).length,7);
  assert.equal(new Set(terrain.filter(p=>p.supportsPiece).map(p=>p.asset)).size,4);
  assert.equal(await page.evaluate(()=>window.vvc.renderer.platforms.filter(p=>p.y===470).length),1);
  await page.screenshot({path:`${output}/playing-west.png`});

  async function walkTo(center,feetY) {
    const start = await page.evaluate(()=>window.vvc.net.self().x+15);
    const direction = Math.sign(center-start);
    if(Math.abs(center-start)>8) {
      const key = direction>0?'ArrowRight':'ArrowLeft';
      await page.keyboard.down(key);
      await page.waitForFunction(({stop,direction})=>{
        const x=window.vvc.net.self().x+15;
        return direction>0?x>=stop:x<=stop;
      },{stop:center-direction*24,direction});
      await page.keyboard.up(key);
      await page.waitForFunction(()=>Math.abs(window.vvc.net.self()?.vx??1)<.1);
    }
    const p = await page.evaluate(()=>window.vvc.net.self());
    assert.ok(p.g && Math.abs(p.y+PLAYER.h-feetY)<1,`walk to ${center} stays at y=${feetY}`);
  }
  async function jumpTo(id,direction=0) {
    const target = layout.platforms.find(p=>p.id===id);
    await page.waitForTimeout(120);
    const key = direction>0?'ArrowRight':'ArrowLeft';
    await page.keyboard.press('Space');
    await page.waitForFunction(y=>window.vvc.net.self()?.y+44<=y,target.y);
    if(direction) await page.keyboard.down(key);
    await page.waitForFunction(y=>{
      const p=window.vvc.net.self();
      return p?.g && Math.abs(p.y+44-y)<1;
    },target.y);
    if(direction) await page.keyboard.up(key);
    await page.waitForFunction(()=>Math.abs(window.vvc.net.self()?.vx??1)<.1);
    const p = await page.evaluate(()=>window.vvc.net.self());
    assert.ok(p.x>=target.x && p.x+PLAYER.w<=target.x+target.w,`whole fighter lands on ${id}`);
  }
  async function ascent(side) {
    const west=side==='west', mirror=x=>west?x:3200-x, direction=west?1:-1;
    await walkTo(mirror(325),900);
    await jumpTo(west?'west-garden':'east-garden',direction);
    await walkTo(mirror(650),760);
    await jumpTo(west?'aqueduct':'market-roof',direction);
    await walkTo(mirror(1065),620);
    await jumpTo('city-gate',direction);
  }
  // Real keyboard -> client prediction -> websocket -> authoritative server.
  // No player-state injection between spawn, either route or the descents.
  await ascent('west');
  await walkTo(2000,470);
  await walkTo(1600,470);
  await page.waitForFunction(x=>window.vvc.renderer.camera.x>x+300,initialCamera);
  await page.screenshot({path:`${output}/playing-gate.png`});
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.vvc.net.self()?.g && Math.abs(window.vvc.net.self().y+44-900)<1);
  await page.screenshot({path:`${output}/playing-square.png`});
  await walkTo(3080,900);
  await page.screenshot({path:`${output}/playing-east.png`});
  await ascent('east');
  await walkTo(1200,470);
  await walkTo(1900,470);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.vvc.net.self()?.g && Math.abs(window.vvc.net.self().y+44-900)<1);
  await ascent('west');
  await walkTo(1300,470);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>window.vvc.net.self()?.g && Math.abs(window.vvc.net.self().y+44-900)<1);
  const shared = await page.evaluate(()=>{
    const r=window.vvc.renderer;
    r.setMapLayout({...r.layout}); r.localPlayerIds=new Set([1,2]);
    const players=[{i:1,x:75,y:856},{i:2,x:3095,y:856}];
    for(let i=0;i<90;i++) r.updateCamera(players,16.67);
    return {...r.camera};
  });
  assert.ok(shared.zoom>=.5 && shared.zoom<.55,'shared camera fits both entrance spawns');
  assert.ok(Math.abs(shared.x-1600)<100);
  await context.close();
  console.log('BROWSER IVORY ROUTES OK: both full keyboard ascents, upper crossing, central and both seam drops, street crossing, supports loaded, camera follow and shared bounds');

  for(const mode of ['teamBattle','freeForAll']) {
    const host=await session(0), guest=await session(1);
    currentPage=host.page;
    await host.page.goto(server.origin);
    await waitForTestSession(host.page);
    await host.page.locator('#create-match').click();
    await host.page.locator('[data-game-mode="'+mode+'"]').click();
    await host.page.waitForFunction(mode=>window.vvc.net.match?.gameMode===mode,mode);
    const id=await host.page.evaluate(()=>window.vvc.net.match.id);
    await guest.page.goto(server.origin);
    await waitForTestSession(guest.page);
    await guest.page.locator(`[data-join-match="${id}"]`).click();
    await guest.page.locator('#match-room').waitFor({state:'visible'});
    if(mode==='teamBattle') {
      await host.page.locator('button[data-battle-team="cleo"]').click();
      await guest.page.locator('button[data-battle-team="viking"]').click();
    }
    await host.page.locator('[data-character="cleo"]').click();
    await guest.page.locator('[data-character="viking"]').click();
    await host.page.locator('#start-match').click();
    const card=host.page.locator('[data-map-id="ivory_city"]');
    await card.waitFor({state:'visible'});
    assert.match(await card.evaluate(node=>getComputedStyle(node,'::before').backgroundImage),/ivory_city\.jpg\?v=5/);
    await card.click();
    await guest.page.locator('[data-map-id="ivory_city"]').click();
    await playing(host.page); await playing(guest.page);
    assert.equal(await host.page.evaluate(()=>window.vvc.net.match.selectedMap),'ivory_city');
    for(const client of [host.page,guest.page]) {
      const p=await client.evaluate(()=>window.vvc.net.self());
      assert.equal(p.y+44,900,'match begins on the entrance street');
      assert.equal(await client.evaluate(()=>window.vvc.renderer.platforms.length),6);
    }
    await host.page.screenshot({path:`${output}/playing-${mode}.png`});
    await host.context.close(); await guest.context.close();
    console.log(`BROWSER IVORY ${mode} OK: lobby, voting thumbnail, both clients load composed map and supported spawns`);
  }
  assert.deepEqual(errors,[],'no browser errors');
  assert.deepEqual(failures,[],'no missing assets');
} catch(error) {
  if(currentPage && !currentPage.isClosed()) {
    console.error(await currentPage.evaluate(()=>({player:window.vvc?.net.self(),camera:window.vvc?.renderer.camera,match:window.vvc?.net.match?.phase})));
    await currentPage.screenshot({path:`${output}/failure.png`});
  }
  throw error;
} finally {
  await browser?.close();
  await server?.stop();
}
