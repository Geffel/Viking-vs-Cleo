import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { launchTestBrowser, waitForTestSession } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

const browserPath = process.env.VVC_BROWSER_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find(existsSync);
assert(browserPath, 'Set VVC_BROWSER_PATH to a Chromium browser executable.');

async function setPad(page, index, buttons = [], axes = [0, 0]) {
  await page.evaluate(async ({ index, buttons, axes }) => {
    Object.assign(window.sharedInputPads[index], { connected: true, buttons, axes });
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
  }, { index, buttons, axes });
}

async function pressPad(page, index, ...buttons) {
  await setPad(page, index, buttons);
  await setPad(page, index);
}

async function keyboardClick(page, selector) {
  await page.locator(selector).focus();
  await page.keyboard.press('Enter');
}

async function seats(page) {
  return page.evaluate(() => window.vvc.net.match.localSeats);
}

async function checkPointerLabels(page, viewport) {
  await page.evaluate(async () => {
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
  });
  const labels = await page.locator('.shared-screen-cursor > span').evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect();
    return { label: node.textContent, x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
  }));
  for (const rect of labels) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.right <= viewport.width && rect.bottom <= viewport.height,
      `${rect.label} remains readable at the viewport edge: ${JSON.stringify(rect)}`);
  }
}

// Drive the real stick input with feedback from the rendered pointer. Never
// inject its position or call the game's selection/ready methods directly.
async function pointPadAt(page, index, selector) {
  await page.locator(selector).waitFor({ state: 'visible' });
  await page.evaluate(async ({ index, selector }) => {
    const pad = window.sharedInputPads[index];
    const cursor = document.querySelector(`.shared-screen-cursor[data-seat-id="P${index + 2}"]`);
    for (let frame = 0; frame < 300; frame++) {
      const target = document.querySelector(selector).getBoundingClientRect();
      const point = cursor.getBoundingClientRect();
      const dx = target.x + target.width / 2 - point.x;
      const dy = target.y + target.height / 2 - point.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 4) {
        pad.axes = [0, 0];
        await new Promise(requestAnimationFrame);
        return;
      }
      const magnitude = distance < 30 ? 0.4 : 0.85;
      pad.axes = [dx / distance * magnitude, dy / distance * magnitude];
      await new Promise(requestAnimationFrame);
    }
    pad.axes = [0, 0];
    throw new Error(`Pointer did not reach ${selector}`);
  }, { index, selector });
}

async function padClick(page, index, selector, button = 0) {
  await pointPadAt(page, index, selector);
  await pressPad(page, index, button);
}

let server;
let browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Shared Input'] });
  browser = await launchTestBrowser({ executablePath: browserPath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const [, cookieValue] = server.authCookies[0].split('=', 2);
  await context.addCookies([{ name: 'vvc_session', value: decodeURIComponent(cookieValue), url: server.origin }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.sharedInputPads = Array.from({ length: 3 }, (_, index) => ({ connected: index === 0, buttons: [], axes: [0, 0] }));
    window.sharedInputClicks = [];
    window.sharedInputMessages = [];
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => window.sharedInputPads.map((pad, index) => pad.connected ? {
        connected: true, index, id: `Shared screen test pad ${index}`,
        axes: pad.axes,
        buttons: Array.from({ length: 17 }, (_, button) => ({
          pressed: pad.buttons.includes(button), value: pad.buttons.includes(button) ? 1 : 0,
        })),
      } : null),
    });
    document.addEventListener('click', (event) => {
      if (!event.isTrusted && event.detail === 1) window.sharedInputClicks.push(event.target.tagName);
    }, true);
    const nativeSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function (payload) {
      window.sharedInputMessages.push(JSON.parse(payload));
      return nativeSend.call(this, payload);
    };
  });
  await page.goto(server.origin, { waitUntil: 'domcontentloaded', timeout: 10_000 });
  await waitForTestSession(page);
  await page.locator('#create-match').click();
  await page.locator('#match-room').waitFor({ state: 'visible' });

  await pressPad(page, 0, 2);
  assert.ok(await page.evaluate(() => window.sharedInputClicks.length > 0), 'online menus accept gamepad pointer clicks');
  await keyboardClick(page, '#shared-screen-toggle');
  await page.locator('#shared-screen-toggle.on').waitFor({ state: 'visible' });
  await keyboardClick(page, '#shared-screen-toggle');
  await page.locator('#shared-screen-toggle:not(.on)').waitFor({ state: 'visible' });
  const clicksBeforeToggle = await page.evaluate(() => window.sharedInputClicks.length);
  await pressPad(page, 0, 2);
  assert.ok(await page.evaluate(() => window.sharedInputClicks.length) > clicksBeforeToggle, 'menu cursor resumes after leaving shared screen');
  await keyboardClick(page, '#shared-screen-toggle');
  await page.locator('#shared-screen-toggle.on').waitFor({ state: 'visible' });
  const sharedClicksBefore = await page.evaluate(() => window.sharedInputClicks.length);
  await setPad(page, 0, [], [0.15, 0.1]);
  assert.equal((await seats(page)).length, 1, 'tiny stick drift does not join a player');
  await setPad(page, 0);
  for (let index = 0; index < 3; index++) {
    await pressPad(page, index, 0);
    await page.waitForFunction((count) => window.vvc.net.match.localSeats.length === count, index + 2);
  }
  const pointers = page.locator('.shared-screen-cursor');
  assert.equal(await pointers.count(), 4);
  assert.equal(await page.locator('.gamepad-cursor.visible').count(), 0, 'ordinary menu cursor yields to local pointers');
  const colors = await pointers.evaluateAll((nodes) => nodes.map((node) => [node.dataset.seatId, node.textContent, getComputedStyle(node).getPropertyValue('--seat-accent')]));
  assert.deepEqual(colors.map(([id, label]) => [id, label]), [['P1', 'P1'], ['P2', 'P2'], ['P3', 'P3'], ['P4', 'P4']]);
  assert.equal(new Set(colors.map(([, , color]) => color)).size, 4, 'each player has a distinct color');

  // Two controllers move concurrently and leave the other pointers untouched.
  const before = await pointers.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().x));
  await page.evaluate(async () => {
    window.sharedInputPads[0].axes = [0.7, 0];
    window.sharedInputPads[1].axes = [-0.7, 0];
    for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame);
    window.sharedInputPads[0].axes = window.sharedInputPads[1].axes = [0, 0];
  });
  const after = await pointers.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().x));
  assert.ok(after[1] > before[1] && after[2] < before[2], 'sticks move independently in opposite directions');
  assert.equal(after[0], before[0]);
  assert.equal(after[3], before[3]);
  await setPad(page, 0, [14]);
  const dpadX = await page.locator('.shared-screen-cursor[data-seat-id="P2"]').evaluate((node) => node.getBoundingClientRect().x);
  assert.ok(dpadX < after[1], 'D-pad also moves the free pointer');
  await setPad(page, 0);

  await padClick(page, 0, '[data-character="viking"]');
  await pressPad(page, 0, 5);
  await padClick(page, 1, '[data-character="cleo"]', 2);
  await padClick(page, 2, '[data-character="diora"]');
  await page.locator('[data-character="cleo"]').click();
  await page.locator('button[data-battle-team="cleo"]').click();
  await page.waitForFunction(() => window.vvc.net.match.localSeats.every((seat) => seat.character));
  assert.deepEqual((await seats(page)).map((seat) => seat.character), ['cleo', 'viking', 'cleo', 'diora']);
  assert.equal((await seats(page))[1].battleTeam, 'viking');
  assert.ok((await seats(page)).every((seat) => !seat.ready), 'picking a fighter does not lock in');
  assert.ok(await page.locator('#start-match').isDisabled());

  await pointPadAt(page, 0, '#shared-seat-locks [data-lock-seat="P2"]');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await pressPad(page, 0, 0);
  assert.ok((await seats(page)).every((seat) => !seat.ready), 'unfocused controllers cannot lock in');
  assert.ok(await page.locator('.shared-screen-cursor[data-seat-id="P2"]').isHidden());
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await page.locator('#shared-seat-locks [data-lock-seat="P2"]').click();
  assert.ok(!(await seats(page))[1].ready, 'P1 mouse cannot lock in P2');
  await padClick(page, 0, '#shared-seat-locks [data-lock-seat="P1"]');
  assert.ok((await seats(page)).every((seat) => !seat.ready), 'P2 cannot lock in P1');
  for (let index = 0; index < 3; index++) {
    await padClick(page, index, `#shared-seat-locks [data-lock-seat="P${index + 2}"]`);
    await page.waitForFunction((seatId) => window.vvc.net.match.localSeats.find((seat) => seat.id === seatId).ready, `P${index + 2}`);
  }
  assert.ok(await page.locator('#start-match').isDisabled(), 'host still needs to lock in');
  await page.locator('#shared-seat-locks [data-lock-seat="P1"]').click();
  await page.waitForFunction(() => window.vvc.net.match.localSeats.every((seat) => seat.ready));
  assert.ok(await page.locator('#start-match').isEnabled());

  await pressPad(page, 0, 1);
  await page.waitForFunction(() => !window.vvc.net.match.localSeats.find((seat) => seat.id === 'P2').ready);
  assert.ok(await page.locator('#start-match').isDisabled(), 'B unlocks without discarding the fighter');
  assert.equal((await seats(page))[1].character, 'viking');
  await padClick(page, 0, '#shared-seat-locks [data-lock-seat="P2"]');
  await page.waitForFunction(() => window.vvc.net.match.localSeats.every((seat) => seat.ready));

  // Disconnect/reconnect retains ownership but requires a fresh confirmation.
  await page.evaluate(() => { window.sharedInputPads[2].connected = false; });
  await page.waitForFunction(() => window.vvc.net.match.localSeats.find((seat) => seat.id === 'P4').connected === false);
  assert.ok(await page.locator('#start-match').isDisabled());
  assert.equal(await page.locator('.shared-screen-cursor[data-seat-id="P4"]').count(), 0);
  await setPad(page, 2);
  await page.waitForFunction(() => window.vvc.net.match.localSeats.find((seat) => seat.id === 'P4').connected);
  await padClick(page, 2, '#shared-seat-locks [data-lock-seat="P4"]');
  await page.waitForFunction(() => window.vvc.net.match.localSeats.every((seat) => seat.ready));

  await mkdir('tmp/previews/shared-screen', { recursive: true });
  await page.screenshot({ path: 'tmp/previews/shared-screen/fighters.png' });
  for (const viewport of [{ width: 960, height: 540 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await checkPointerLabels(page, viewport);
    const lockBounds = await page.locator('#shared-seat-locks').boundingBox();
    assert.ok(lockBounds.y >= 0 && lockBounds.y + lockBounds.height <= viewport.height, 'all lock buttons fit on screen');
    if (viewport.height === 540) await page.screenshot({ path: 'tmp/previews/shared-screen/fighters-small.png' });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await keyboardClick(page, '#start-match');
  await page.locator('#map-vote').waitFor({ state: 'visible' });
  assert.ok(await page.locator('#map-lock').isHidden(), 'map voting has one lock button per player');
  const mapIds = await page.locator('[data-map-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.mapId));
  for (let index = 0; index < 3; index++) {
    await padClick(page, index, `[data-map-id="${mapIds[index + 1]}"]`);
    assert.equal((await seats(page))[index + 1].mapVote, null, 'map remains a draft until lock in');
    await padClick(page, index, `#shared-map-locks [data-lock-seat="P${index + 2}"]`);
    await page.waitForFunction(({ seatId, mapId }) => window.vvc.net.match.localSeats.find((seat) => seat.id === seatId).mapVote === mapId, { seatId: `P${index + 2}`, mapId: mapIds[index + 1] });
    assert.equal((await seats(page))[0].mapVote, null, 'controllers leave the host vote untouched');
  }
  await page.locator(`[data-map-id="${mapIds[0]}"]`).click();
  assert.equal((await seats(page))[0].mapVote, null);
  await page.screenshot({ path: 'tmp/previews/shared-screen/maps.png' });
  for (const viewport of [{ width: 960, height: 540 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await checkPointerLabels(page, viewport);
    const bounds = await page.locator('#shared-map-locks').boundingBox();
    const leaveBounds = await page.locator('#leave-match-fallback').boundingBox();
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, 'map lock buttons fit on screen');
    assert.ok(!leaveBounds || bounds.y + bounds.height <= leaveBounds.y, 'map lock buttons do not overlap Back to lobby');
    if (viewport.height === 540) await page.screenshot({ path: 'tmp/previews/shared-screen/maps-small.png' });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('#shared-map-locks [data-lock-seat="P1"]').click();
  await page.waitForFunction(() => window.vvc.net.match.phase === 'countdown');
  assert.deepEqual((await seats(page)).map((seat) => seat.mapVote), mapIds.slice(0, 4));
  assert.equal(await pointers.count(), 0, 'menu pointers disappear when selection ends');
  assert.ok(!await page.locator('body').evaluate((node) => node.classList.contains('shared-screen-pointer-mode')));
  assert.equal(await page.evaluate(() => window.sharedInputClicks.length), sharedClicksBefore, 'shared controllers never emit duplicate P1 mouse clicks');
  const votes = await page.evaluate(() => window.sharedInputMessages.filter((message) => message.t === 'voteMap'));
  assert.deepEqual(votes.map((message) => message.seatId), ['P2', 'P3', 'P4', 'P1']);
  assert.deepEqual(errors, [], 'no browser runtime errors');
  console.log('BROWSER SHARED SCREEN INPUT OK: four colored free pointers, independent fighters/teams/map drafts, own lock buttons, all-ready start, cancel, reconnect, responsive layout and no duplicate P1 clicks');
} finally {
  await browser?.close();
  await server?.stop();
}
