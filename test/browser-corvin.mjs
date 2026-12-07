import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startTestServer } from './test-server.mjs';

const executablePath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
assert(executablePath, 'Set VVC_BROWSER_PATH to a Chromium browser executable');

const output = 'tmp/previews/corvin';
const seats = ['P1', 'P2', 'P3', 'P4'];
let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: [{
    name: 'Corvin browser', playMs: 180_000, teamPlayMs: { corvin: 180_000 },
  }] });
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin }]);
  const page = await context.newPage();
  const errors = [], failed = [], audioRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.url().includes('/assets/audio/corvin/')) audioRequests.push(request.url());
  });
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/corvin/')) failed.push(response.url());
  });
  page.on('requestfailed', request => {
    if (request.url().includes('/corvin/')) failed.push(request.url());
  });
  page.setDefaultTimeout(10_000);
  await mkdir(output, { recursive: true });

  await page.goto(server.origin);
  await page.waitForFunction(() => window.vvc?.net.connected && window.vvc.net.profileId);
  await page.evaluate(() => window.vvc.renderer.animationsReady);
  assert.deepEqual(await page.evaluate(() => window.vvc.renderer.spriteErrors), []);
  const favoriteRow = page.locator('.lb-row', { hasText: 'Corvin browser' });
  await favoriteRow.waitFor({ state: 'visible' });
  assert.equal(await favoriteRow.locator('.lb-avatar img').getAttribute('src'), '/assets/corvin/showcase.png');
  await page.locator('#my-profile').click();
  await page.locator('#fighter-profile').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#fighter-profile-img').getAttribute('src'), '/assets/corvin/showcase.png');
  assert.equal(await page.locator('#fighter-profile-tiles .profile-tile', { has: page.getByText('Main', { exact: true }) }).locator('.v').textContent(), 'Corvin');
  await page.locator('#fighter-profile-back').click();
  await page.locator('#open-instructions').click();
  await page.locator('#instructions-tab-abilities').click();
  await page.locator('#instructions-fighter-corvin').click();
  await page.locator('.instructions-corvin-guide').waitFor({ state: 'visible' });
  assert.match(await page.locator('.instructions-corvin-guide').textContent(), /Five-bolt Chamber[\s\S]*five reusable rune bolts/);
  assert.match(await page.locator('#instructions-abilities').textContent(), /Quick Shot[\s\S]*Viper Bolt[\s\S]*Constellation Break/);
  assert.match(await page.locator('#instructions-abilities').textContent(), /Boltstep[\s\S]*within 1560 px/);
  assert.match(await page.locator('#instructions-abilities').textContent(), /Viper Bolt[\s\S]*Instantly fire/);
  assert.match(await page.locator('#instructions-abilities').textContent(), /Threading Shot[\s\S]*Instantly fire/);
  await page.locator('#instructions-close').click();

  await page.locator('#training-mode').click();
  await page.locator('[data-character="corvin"]').click();
  await page.locator('[data-map-id="fjord"]').click();
  await page.waitForFunction(() => window.vvc.net.match?.phase === 'playing' && window.vvc.net.self()?.cv?.chamber.length === 5);
  const chamber = page.locator('.ability-editor .corvin-chamber');
  await chamber.waitFor({ state: 'visible' });
  assert.equal(await chamber.locator('.physical.loaded').count(), 5);
  assert.equal(await page.locator('.personal-hud .ability .icon').evaluateAll(nodes => nodes.filter(node => node.style.backgroundImage.includes('/assets/corvin/icons/')).length), 7);
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });

  await page.evaluate(() => {
    window.corvinShotWindups = [];
    window.vvc.net.ws.addEventListener('message', event => {
      const state = JSON.parse(event.data);
      if (state.t !== 'state') return;
      const cast = state.players.find(player => player.i === window.vvc.net.selfId)?.cv?.cast;
      if (cast === 'quickBolt' || cast === 'threadingShot') window.corvinShotWindups.push(cast);
    });
  });

  await page.keyboard.press('Digit1');
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.chamber.includes('flying'));
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.recallReady);
  await chamber.locator('.physical.lodged').waitFor({ state: 'visible' });
  assert.match(await page.locator('.ability[data-slot="a3"]').getAttribute('aria-label'), /1 return lines/);
  await page.screenshot({ path: `${output}/training-lodged.png` });
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => window.vvc.net.latest.bolts.some(bolt => bolt.ownerId === window.vvc.net.selfId && bolt.warning === 'runeRecall'));
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.chamber.includes('returning'));
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.chamber.every(state => state === 'loaded'));

  // The same mapped key reaches the server again during the ultimate cooldown.
  await page.keyboard.press('Digit5');
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.canBreak);
  assert.equal(await chamber.locator('.spectral.loaded').count(), 3);
  await page.locator('.ability[data-slot="a5"].corvin-recast .corvin-phase').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => [...window.vvc.audio.activeLoops.values()].some(loop => loop.name.startsWith('corvin'))), false,
    'the active ultimate has no placeholder audio loop');
  await page.screenshot({ path: `${output}/training-constellation.png` });
  await page.keyboard.press('Digit2');
  await page.waitForFunction(() => window.vvc.net.latest.bolts.some(bolt => bolt.ownerId === window.vvc.net.selfId && bolt.state === 'flying'));
  assert.deepEqual(await page.evaluate(() => window.corvinShotWindups), [], 'both mapped shot keys fire without a windup snapshot');
  await page.keyboard.press('Digit5');
  await page.waitForFunction(() => window.vvc.net.latest.bolts.some(bolt => bolt.ownerId === window.vvc.net.selfId && bolt.warning === 'constellationBreak'));
  await page.waitForFunction(() => window.vvc.net.self()?.cv?.chamber.length === 5);

  await page.locator('[data-training-character="viking"]').click();
  await page.waitForFunction(() => window.vvc.net.self()?.tm === 'viking');
  await chamber.waitFor({ state: 'hidden' });
  await page.locator('[data-training-character="corvin"]').click();
  await page.waitForFunction(() => window.vvc.net.self()?.tm === 'corvin');
  await chamber.waitFor({ state: 'visible' });
  assert.equal(await chamber.locator('.physical.loaded').count(), 5);

  await page.locator('#leave').click();
  await page.locator('#create-match').click();
  const corvin = page.locator('[data-character="corvin"]');
  await corvin.click();
  await page.waitForFunction(() => document.querySelector('[data-character="corvin"]')?.getAttribute('aria-pressed') === 'true');
  await page.locator('#shared-screen-toggle').click();
  await page.locator('#shared-screen-toggle.on').waitFor({ state: 'visible' });
  await page.locator('[data-game-mode="freeForAll"]').click();
  await page.evaluate(() => {
    for (let index = 0; index < 3; index++) window.vvc.net.wakeLocalSeat({ type: 'gamepad', index });
  });
  await page.waitForFunction(() => window.vvc.net.match?.localSeats?.length === 4);
  await corvin.click();
  await page.evaluate(seatIds => {
    const net = window.vvc.net;
    for (const seat of seatIds.slice(1)) net.setLocalSeatCharacter(seat, 'corvin');
    for (const seat of seatIds) net.setLocalSeatReady(seat, true);
  }, seats);
  await page.waitForFunction(() => document.querySelectorAll('[data-character="corvin"] .seat-marker.picked').length === 4);
  await page.locator('#start-match').click();
  const arena = page.locator('[data-map-id="fjord"]');
  await arena.waitFor({ state: 'visible' });
  await page.evaluate(seatIds => {
    for (const seat of seatIds) window.vvc.net.voteLocalSeatMap(seat, 'fjord');
  }, seats);
  await page.waitForFunction(() => window.vvc.net.match?.phase === 'playing' && window.vvc.net.localSelfPlayers().length === 4);
  await page.evaluate(seatIds => {
    for (const seatId of seatIds) window.vvc.net.send({ t: 'act', a: 'a5', seatId });
  }, seats);
  await page.waitForFunction(() => document.querySelectorAll('.shared-hud .corvin-pip.spectral.loaded').length === 12);
  assert.equal(await page.locator('.shared-hud .corvin-pip.physical.loaded').count(), 20);
  await page.waitForFunction(() => window.vvc.net.localSelfPlayers().every(player => player.cv?.canBreak));
  for (let index = 0; index < 8; index++) {
    await page.waitForFunction(() => window.vvc.net.localSelfPlayers().every(player => !player.cd.m1));
    await page.evaluate(({ seatIds, action }) => {
      for (const seatId of seatIds) window.vvc.net.send({ t: 'act', a: action, seatId });
    }, { seatIds: seats, action: 'm1' });
    await page.waitForFunction(used => window.vvc.net.localSelfPlayers().every(player => {
      const { chamber } = player.cv;
      return chamber.length === 8 && chamber.filter(state => state !== 'loaded').length === used;
    }), index + 1);
  }
  await page.waitForFunction(() => window.vvc.net.latest.bolts.length === 32);
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  await page.locator('.vvc-overlay').waitFor({ state: 'detached' });
  const stripRows = await page.locator('.shared-seat-strip').evaluateAll(strips =>
    strips.map(strip => Math.round(strip.getBoundingClientRect().bottom)),
  );
  assert.equal(new Set(stripRows).size, 1, 'four local seats should fit on one HUD row at 1440px');
  await page.screenshot({ path: `${output}/four-corvins-live-32-bolts.png` });

  // Real seat identities and ultimating characters, with a render fixture
  // supplying every bolt simultaneously at varied positions and states.
  const stress = await page.evaluate(async () => {
    const { drawCorvinBolts } = await import('/js/corvin-render.js');
    const { net, renderer } = window.vvc;
    const fixture = net.localSelfPlayers().map((player, index) => ({
      ...player,
      x: 290 + index * 325,
      y: 440 + (index % 2) * 112,
      f: index % 2 ? -1 : 1,
      g: true,
      vx: 0,
      vy: 0,
      cv: { ...player.cv, chamber: ['lodged', 'flying', 'returning', 'returning', 'lodged', 'flying', 'lodged', 'flying'], ultMs: 4800, canBreak: true, cast: null },
    }));
    const bolts = fixture.flatMap((owner, index) => owner.cv.chamber.map((state, slot) => ({
      id: index * 8 + slot + 1,
      ownerId: owner.i,
      type: slot < 5 ? 'physical' : 'spectral',
      state,
      x: 255 + index * 300 + (slot % 4) * 79,
      y: 340 + Math.floor(slot / 4) * 285 + ((slot * 71 + index * 17) % 119),
      f: owner.f,
      carrierId: 0,
      returnKind: state === 'returning' ? (slot === 2 ? 'auto' : 'constellationBreak') : null,
      targetX: slot === 3 ? owner.x + 45 : undefined,
      targetY: slot === 3 ? owner.y - 20 : undefined,
      warning: slot === 4 ? 'constellationBreak' : null,
    })));
    const ids = new Set(fixture.map(player => player.i));
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    const sprite = renderer.sprites.corvin;
    const { fx } = sprite;
    const draw = ctx.drawImage.bind(ctx);
    let bodies = 0;
    ctx.drawImage = (image, ...args) => {
      if (image === fx.bolt || image === fx.spectralBolt) bodies++;
      draw(image, ...args);
    };
    const view = { bolts, freeForAll: true, seats: net.localPlayers };
    const durations = [];
    for (let frame = 0; frame < 60; frame++) {
      const start = performance.now();
      drawCorvinBolts(ctx, bolts, fixture, ids, view, sprite, start);
      durations.push(performance.now() - start);
    }
    const sample = net.sample.bind(net);
    const sampleBolts = net.sampleCorvinBolts.bind(net);
    const selfPlayers = net.localSelfPlayers.bind(net);
    net.sample = () => fixture;
    net.sampleCorvinBolts = () => bolts;
    net.localSelfPlayers = () => fixture;
    window.restoreCorvinBrowserFixture = () => {
      net.sample = sample;
      net.sampleCorvinBolts = sampleBolts;
      net.localSelfPlayers = selfPlayers;
    };
    return { bodies, p95Ms: durations.sort((a, b) => a - b)[Math.floor(durations.length * 0.95)] };
  });
  assert.equal(stress.bodies, 60 * 32);
  assert.ok(stress.p95Ms < 1000 / 60, `32-bolt draw calls exceeded a 60 Hz frame: ${stress.p95Ms}ms`);
  await page.waitForFunction(() => document.querySelectorAll('.shared-hud .corvin-pip.returning').length === 8);
  await page.screenshot({ path: `${output}/four-corvins-32-bolts.png` });
  await page.evaluate(() => {
    window.restoreCorvinBrowserFixture();
    const { net } = window.vvc;
    const winner = { team: 'corvin', name: 'Corvin browser', rank: 1, kills: 4, deaths: 1, damageDealt: 190, points: 400 };
    net.match = { ...net.match, phase: 'results', finalScore: { cleo: 0, viking: 0 }, roundResult: { winnerPlayer: winner, podium: [winner] } };
    net.emit('match', net.match);
  });
  const podium = page.locator('.podium-entry[data-team="corvin"]');
  await podium.waitFor({ state: 'visible' });
  await page.locator('.vvc-overlay').waitFor({ state: 'detached' });
  await page.waitForFunction(() => [...document.querySelectorAll('.corvin-victory-frame')].every(image => image.complete && image.naturalWidth));
  assert.equal(await podium.locator('.corvin-victory-frame').count(), 3);
  await page.screenshot({ path: `${output}/results.png` });
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  assert.deepEqual(audioRequests, [], 'selection, training and shared-screen casts never load Corvin placeholder sounds');
  console.log(`BROWSER CORVIN OK: instructions, seven icons, favorite, live training casts and recast, no placeholder audio, 32 live bolts across four shared seats, mixed-state draw calls (${stress.p95Ms.toFixed(2)} ms p95), and podium poses.`);
} finally {
  await browser?.close();
  await server?.stop();
}
