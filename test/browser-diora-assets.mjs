import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';
const executablePath = process.env.VVC_BROWSER_PATH || ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);
let server, browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Diora Tester'] });
  browser = await launchTestBrowser({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]), url: server.origin }]);
  const page = await context.newPage(), errors = [], failed = [];
  await page.addInitScript(() => {
    const send = WebSocket.prototype.send;
    window.dioraTestCyclePresses = 0;
    window.dioraTestSelfCasts = [];
    WebSocket.prototype.send = function (raw) {
      const message = JSON.parse(raw);
      if (message.t === 'act' && message.a === 'dioraCycleLink') window.dioraTestCyclePresses++;
      if (message.t === 'act' && message.selfCast) window.dioraTestSelfCasts.push(message);
      return send.call(this, raw);
    };
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if ((r.url().includes('/assets/diora/') || r.url().includes('/assets/audio/diora/')) && r.status() >= 400) failed.push(r.url()); });
  await page.goto(server.origin);
  await waitForTestSession(page);
  await page.evaluate(() => window.vvc.renderer.animationsReady);
  assert.deepEqual(await page.evaluate(() => window.vvc.renderer.spriteErrors), []);
  assert.equal(await page.evaluate(() => window.vvc.renderer.sprites.diora.idle.src.includes('/assets/diora/')), true);
  assert.equal(await page.evaluate(() => Object.keys(window.vvc.renderer.sprites.diora.fx).length), 21);
  assert.equal(await page.evaluate(() => Object.keys(window.vvc.renderer.sprites.diora.poses).length), 11);
  await fs.mkdir('tmp/previews/diora', { recursive: true });
  await page.locator('#open-settings').click();
  await page.locator('[data-set-nav="controls"]').click();
  await page.locator('[data-kb-cat="diora"]').click();
  const selfCastKey = page.locator('[data-kb-slot="dioraSelfCast"][data-kb-box="primary"]');
  const cycleKey = page.locator('[data-kb-slot="dioraCycleLink"][data-kb-box="primary"]');
  assert.equal(await selfCastKey.textContent(), 'L-Shift');
  assert.equal(await cycleKey.textContent(), 'R');
  await cycleKey.click();
  await page.keyboard.press('t');
  await page.locator('#settings-save').click();
  await page.locator('#settings-back').click();
  await page.locator('#open-instructions').click();
  await page.locator('#instructions-tab-abilities').click();
  await page.locator('#instructions-fighter-diora').click();
  const linkGuide = page.locator('.instructions-diora-links');
  await linkGuide.waitFor({ state: 'visible' });
  assert.match(await linkGuide.textContent(), /Green link[\s\S]*healing, barriers and buffs/);
  assert.match(await linkGuide.textContent(), /Red link[\s\S]*Panacea damages them/);
  assert.match(await linkGuide.textContent(), /No link:[\s\S]*targets herself/);
  assert.match(await linkGuide.textContent(), /Self-cast \(L-Shift\/B\)/);
  assert.match(await linkGuide.textContent(), /Cycle link \(T\/Up\)/);
  await linkGuide.screenshot({ path: 'tmp/previews/diora/instructions-links.png' });
  await page.locator('#instructions-close').click();
  const audioRoutes = await page.evaluate(() => {
    const audio = window.vvc.audio;
    const calls = [];
    const original = {
      play: audio.play,
      playDelayed: audio.playDelayed,
      startLoop: audio.startLoop,
      stopLoop: audio.stopLoop,
    };
    audio.play = (name, fx) => calls.push(['play', name, fx?.x, fx?.y]);
    audio.playDelayed = (name, fx, delay) => calls.push(['delay', name, delay, fx?.x, fx?.y]);
    audio.startLoop = (name, fx) => calls.push(['start', name, fx?.id]);
    audio.stopLoop = (name, id) => calls.push(['stop', name, id]);
    try {
      audio.playFx({ k: 'swing', team: 'diora', slot: 'm1', x: 10, y: 20 });
      audio.playFx({ k: 'swing', team: 'diora', slot: 'm2', x: 10, y: 20 });
      audio.playFx({ k: 'combo', team: 'diora', x: 15, y: 25 });
      audio.playFx({ k: 'diora_heal', abilityId: 'lifeSerum', x: 30, y: 40 });
      audio.playFx({ k: 'diora_heal', abilityId: 'panacea', x: 30, y: 40 });
      audio.playFx({ k: 'diora_barrier', abilityId: 'barrierBlend', x: 30, y: 40 });
      audio.playFx({ k: 'diora_barrier', abilityId: 'shockAmpoule', x: 30, y: 40 });
      audio.playFx({ k: 'diora_tonic', x: 30, y: 40 });
      audio.playFx({ k: 'diora_ampoule', sx: 10, sy: 20, x: 100, y: 120 });
      audio.playFx({ k: 'diora_panacea_start', id: 7, x: 10, y: 20 });
      audio.playFx({ k: 'diora_panacea_orb', id: 7, x: 11, y: 22 });
      audio.playFx({ k: 'diora_panacea_end', id: 7, x: 12, y: 24 });
    } finally {
      Object.assign(audio, original);
    }
    return calls;
  });
  assert.deepEqual(audioRoutes, [
    ['play', 'dioraMeleeStaff', 10, 20],
    ['play', 'dioraMeleeScepter', 10, 20],
    ['play', 'cleoMeleeComboEnd', 15, 25],
    ['play', 'dioraLifeSerum', 30, 40],
    ['play', 'dioraBarrierBlend', 30, 40],
    ['play', 'powerupPickup', 30, 40],
    ['play', 'dioraShockAmpouleCast', 10, 20],
    ['delay', 'dioraShockAmpouleBurst', 300, 100, 120],
    ['start', 'dioraPanaceaChannel', 7],
    ['play', 'dioraPanaceaBall', 11, 22],
    ['stop', 'dioraPanaceaChannel', 7],
  ]);
  await page.evaluate(() => {
    const r = window.vvc.renderer;
    r.addFx({ k: 'diora_ampoule', id: 1, by: 1, sx: 100, sy: 100, x: 300, y: 100, r: 105, hostile: true });
    const projectile = r.effects.find((effect) => effect.kind === 'diora_projectile' && effect.prefix === 'ampoule');
    if (projectile?.w !== 72 || projectile?.h !== 72) throw new Error(`Shock Ampoule projectile must render at 72x72, got ${projectile?.w}x${projectile?.h}`);
    r.effects.length = 0;
  });
  await page.evaluate(() => {
    const r = window.vvc.renderer;
    for (const fx of [
      { k: 'diora_heal', abilityId: 'lifeSerum', by: 1, x: 100, y: 100, amount: 50 },
      { k: 'diora_barrier', abilityId: 'barrierBlend', by: 1, x: 100, y: 100, amount: 30 },
      { k: 'diora_tonic', by: 1, x: 100, y: 100 },
      { k: 'diora_ampoule', by: 1, x: 100, y: 100, hostile: true },
    ]) {
      r.effects.length = 0;
      r.addFx(fx);
      const batches = r.effects.filter((effect) => effect.kind === 'diora_sparks');
      if (batches.length !== 1 || r.effects.some((effect) => effect.kind === 'spark')) {
        throw new Error(`${fx.k} must use one Diora spark batch`);
      }
    }
    r.effects.length = 0;
    const flash = r.dioraFlashSprite('#ffe27a');
    if (flash !== r.dioraFlashSprite('#ffe27a') || flash.width !== 256 || flash.height !== 256) {
      throw new Error('Diora flash raster must be cached at 256x256');
    }
  });
  await page.locator('#training-mode').click();
  await page.locator('[data-character="diora"]').click();
  await page.locator('[data-map-id]').first().click();
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForFunction(() => window.vvc.net.selfTeam === 'diora');
  await page.waitForTimeout(1500);
  const iconSrcs = await page.locator('#hud .ability .icon').evaluateAll(imgs => imgs.map(i => i.style.backgroundImage));
  assert.equal(iconSrcs.filter(s => s.includes('/assets/diora/icons/')).length, 7);
  const storedPowerupIcon = await page.evaluate(() => {
    window.vvc.hud.sync({ ...window.vvc.net.self(), dpu: 'pizza' });
    const icon = document.querySelector('.ability[data-slot="a3"] .stored-powerup');
    return { hidden: icon.hidden, src: icon.getAttribute('src') };
  });
  assert.deepEqual(storedPowerupIcon, { hidden: false, src: '/assets/pizza.png' });
  await page.waitForFunction(() => window.vvc.net.self()?.dl === 1);
  const allyId = await page.evaluate(() => window.vvc.net.self().dt);
  await page.keyboard.down('r');
  await page.keyboard.up('r');
  assert.equal(await page.evaluate(() => window.dioraTestCyclePresses), 0);
  await page.keyboard.down('t');
  await page.keyboard.down('t');
  await page.keyboard.up('t');
  assert.equal(await page.evaluate(() => window.dioraTestCyclePresses), 1, 'holding the cycle key sends a single press');
  await page.evaluate(() => {
    window.dioraTestPadButtons = [12];
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [{
        connected: true,
        index: 0,
        axes: [0, 0],
        buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: window.dioraTestPadButtons.includes(index) })),
      }],
    });
  });
  await page.waitForFunction(() => window.dioraTestCyclePresses === 2);
  await page.evaluate(() => { window.dioraTestPadButtons = []; });
  const abilityBar = page.locator('#hud .hud-abilities');
  const normalGap = await abilityBar.evaluate(bar => parseFloat(getComputedStyle(bar).columnGap));
  await page.keyboard.down('ShiftLeft');
  await page.locator('.hud-abilities.diora-self-cast').waitFor({ state: 'visible' });
  await page.waitForFunction(gap => {
    const bar = document.querySelector('#hud .hud-abilities');
    return parseFloat(getComputedStyle(bar).columnGap) > gap + 4
      && [...bar.querySelectorAll('.ability')].every(ability =>
        parseFloat(getComputedStyle(ability).scale) > 1.04
        && getComputedStyle(ability, '::before').backgroundImage.startsWith('conic-gradient'));
  }, normalGap);
  assert.equal(await page.locator('#hud .hud-melee .ability').first().evaluate(ability => getComputedStyle(ability).scale), 'none');
  await page.screenshot({ path: 'tmp/previews/diora/self-cast.png' });
  await page.keyboard.up('ShiftLeft');
  await page.locator('.hud-abilities.diora-self-cast').waitFor({ state: 'detached' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.down('ShiftLeft');
  await page.locator('.hud-abilities.diora-self-cast').waitFor({ state: 'visible' });
  assert.equal(await abilityBar.evaluate(bar => getComputedStyle(bar).animationName), 'none');
  await page.keyboard.up('ShiftLeft');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await page.screenshot({ path: 'tmp/previews/diora/idle.png' });
  await page.keyboard.down('d'); await page.waitForTimeout(220); await page.screenshot({ path: 'tmp/previews/diora/run-right.png' }); await page.keyboard.up('d');
  await page.keyboard.down('a'); await page.waitForTimeout(220); await page.screenshot({ path: 'tmp/previews/diora/run-left.png' }); await page.keyboard.up('a');
  for (const [key, slot] of [['q', 'm1'], ['e', 'm2'], ['1', 'a1'], ['2', 'a2'], ['3', 'a3'], ['4', 'a4'], ['5', 'a5']]) {
    // Waiting for shared melee cooldown makes this a real input/server/render check.
    if (slot === 'm2') await page.waitForFunction(() => !window.vvc.net.latest.players.get(window.vvc.net.selfId)?.cd?.m1);
    if (slot === 'a2') {
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.press('Digit2');
      await page.keyboard.up('ShiftLeft');
    } else if (slot === 'a4') {
      await page.evaluate(() => { window.dioraTestPadButtons = [1, 7]; });
      await page.waitForFunction(() => window.dioraTestSelfCasts.some(message => message.a === 'a4'));
      await page.evaluate(() => { window.dioraTestPadButtons = []; });
    } else {
      await page.keyboard.press(key);
    }
    await page.waitForFunction(slot => [...window.vvc.net.latest.players.values()].some(p => p.tm === 'diora' && p.cd?.[slot] > 0), slot, { timeout: 5000 });
    if (slot === 'a2') {
      assert.ok(await page.evaluate(() => window.vvc.net.self().dh > 0), 'Shift + 2 shields Diora through a green link');
      assert.equal(await page.evaluate(id => window.vvc.net.latest.players.get(id).dh, allyId), 0);
    }
    if (slot === 'a3') {
      assert.ok(await page.evaluate(id => window.vvc.net.latest.players.get(id).du > 0, allyId), 'releasing Shift restores the link target');
    }
    await page.waitForTimeout(slot === 'a5' ? 600 : 90);
    await page.screenshot({ path: `tmp/previews/diora/${slot}.png` });
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => [...window.vvc.net.latest.players.values()].some(p => p.tm === 'diora' && p.dp > 0));
  await page.evaluate(() => {
    const r = window.vvc.renderer, sprite = r.sprites.diora, p = [...window.vvc.net.latest.players.values()].find(p => p.tm === 'diora');
    const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 240;
    const ctx = canvas.getContext('2d'), draws = [], real = ctx.drawImage.bind(ctx);
    ctx.drawImage = (img, ...args) => { draws.push(img.src); real(img, ...args); };
    r.drawSprite(ctx, p, sprite, 64, 80);
    if (!draws[0]?.match(/panacea[23]\.png/)) throw new Error('Panacea must hold its own channel pose');
  });
  await page.evaluate(() => {
    const r = window.vvc.renderer;
    const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 240;
    const ctx = canvas.getContext('2d'), starts = [], real = ctx.moveTo.bind(ctx);
    ctx.moveTo = (x, y) => { starts.push([x, y]); real(x, y); };
    const target = { i: 2, tm: 'viking', d: 0, x: 300, y: 200, f: -1 };
    r.drawDioraLinks(ctx, [{ i: 1, tm: 'diora', d: 0, x: 100, y: 200, f: 1, dp: 0.5, dpt: 2, dt: 2, dl: 2 }, target]);
    if (starts[0]?.[0] !== 147 || starts[0]?.[1] !== 202) throw new Error(`Panacea beam must start at the staff tip, got ${starts[0]}`);
  });
  await page.evaluate(() => {
    const r = window.vvc.renderer, positiveBlurs = [], draws = { strokes: 0, fills: 0 };
    const ctx = new Proxy({
      save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, setLineDash() {},
      stroke() { draws.strokes++; }, fill() { draws.fills++; },
    }, {
      set(target, property, value) {
        if (property === 'shadowBlur' && value > 0) positiveBlurs.push(value);
        target[property] = value;
        return true;
      },
    });
    const diora = { i: 1, tm: 'diora', d: 0, x: 100, y: 200, f: 1, dp: 0.5, dpt: 2, dt: 2, dl: 2 };
    const target = { i: 2, tm: 'viking', d: 0, x: 300, y: 200, f: -1 };
    r.drawDioraLinks(ctx, [diora, target]);
    r.drawDioraLinks(ctx, [{ ...diora, dp: 0 }, target]);
    r.drawDioraChannel(ctx, diora, 120, 280);
    const fx = r.sprites.diora.fx;
    r.sprites.diora.fx = {};
    try {
      r.drawDioraBarrier(ctx, diora, 120, 240);
      r.drawDioraTonic(ctx, diora, 120, 280);
    } finally {
      r.sprites.diora.fx = fx;
    }
    if (positiveBlurs.length) throw new Error(`Diora active effects must avoid dynamic Canvas blur, got ${positiveBlurs}`);
    if (draws.strokes < 12 || draws.fills < 10) throw new Error(`Panacea layered glow is incomplete: ${JSON.stringify(draws)}`);
  });
  await page.evaluate(() => {
    const r = window.vvc.renderer, sprite = r.sprites.diora, p = [...window.vvc.net.latest.players.values()].find(p => p.tm === 'diora');
    r.addFx({ k: 'hit', id: p.i, by: -1, x: p.x, y: p.y, f: 1, team: 'viking', dmg: 1 });
    const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 240;
    const ctx = canvas.getContext('2d'), draws = [], real = ctx.drawImage.bind(ctx);
    ctx.drawImage = (img, ...args) => { draws.push(img.src); real(img, ...args); };
    r.drawSprite(ctx, p, sprite, 64, 80);
    if (!draws[0]?.match(/hurt[12]\.png/)) throw new Error('Diora must use a hurt pose after taking damage');
    r.addFx({ k: 'death', id: p.i, x: p.x, y: p.y, team: 'diora' });
    draws.length = 0;
    r.drawDioraDefeated(ctx, { ...p, d: 1 });
    if (!draws[0]?.match(/ko1\.png/)) throw new Error('Diora must start the KO sequence on death');
  });
  await page.goto(`${server.origin}/diora-preview.html`);
  await page.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth));
  await page.screenshot({ path: 'tmp/previews/diora/gallery.png', fullPage: true });

  await page.goto(server.origin);

  await waitForTestSession(page);
  await page.waitForFunction(() => window.vvc?.net.connected && window.vvc.net.sessionId);
  await page.locator('#create-match').click();
  await page.locator('#shared-screen-toggle').click({ timeout: 10_000 });
  await page.locator('#shared-screen-toggle.on').waitFor({ state: 'visible' });
  await page.evaluate(() => {
    const net = window.vvc.net;
    net.wakeLocalSeat({ type: 'gamepad', index: 0 });
    for (const seat of ['P1', 'P2']) {
      net.setLocalSeatCharacter(seat, 'diora');
      net.setLocalSeatReady(seat, true);
    }
    net.startMatch();
  });
  await page.locator('[data-map-id]').first().waitFor({ state: 'visible' });
  await page.evaluate((mapId) => {
    window.vvc.net.voteLocalSeatMap('P1', mapId);
    window.vvc.net.voteLocalSeatMap('P2', mapId);
  }, await page.locator('[data-map-id]').first().getAttribute('data-map-id'));
  await page.waitForFunction(() => window.vvc.net.match?.phase === 'playing' && window.vvc.net.localPlayerForSeat('P2'));
  await page.evaluate(() => {
    window.dioraTestPadButtons = [1, 4];
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [{
        connected: true,
        index: 0,
        axes: [0, 0],
        buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: window.dioraTestPadButtons.includes(index) })),
      }],
    });
  });
  await page.waitForFunction(() => window.dioraTestSelfCasts.some(message => message.seatId === 'P2' && message.a === 'a2'));
  await page.waitForFunction(() => {
    const net = window.vvc.net;
    return net.latest?.players.get(net.localPlayerForSeat('P2').playerId)?.dh > 0;
  });
  const activeStrip = page.locator('.shared-seat-strip.diora-self-cast');
  assert.equal(await activeStrip.locator('.shared-seat-id').textContent(), 'P2');
  const sharedBar = page.locator('.shared-hud.diora-self-cast');
  const initialAngle = await sharedBar.evaluate(bar => getComputedStyle(bar).getPropertyValue('--diora-self-cast-angle'));
  await page.waitForFunction(angle => {
    const bar = document.querySelector('.shared-hud.diora-self-cast');
    return bar && getComputedStyle(bar).getPropertyValue('--diora-self-cast-angle') !== angle;
  }, initialAngle);
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.vvc.net.self()?.cd?.a2 > 0);
  assert.equal(await page.evaluate(() => window.dioraTestSelfCasts.some(message => message.seatId === 'P1')), false,
    'holding self-cast on the P2 controller does not change P1 keyboard casts');
  await page.evaluate(() => { window.dioraTestPadButtons = []; });
  await activeStrip.waitFor({ state: 'detached' });
  assert.deepEqual(failed, []); assert.deepEqual(errors, []);
  console.log('BROWSER DIORA ASSETS OK: own sprites, 7 HUD icons, movement, 7 actions, channel pose, preview gallery, no image or JS errors.');
} finally { await browser?.close(); await server?.stop(); }
