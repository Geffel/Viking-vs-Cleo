import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { parseClientMessage } from '../server/protocol.js';
import { launchTestBrowser } from './test-browser.mjs';
import { startTestServer } from './test-server.mjs';

// Cycle link is a network action; self-cast remains a client-side modifier.
for (const seatId of [undefined, 'P1', 'P2']) {
  const message = { t: 'act', a: 'dioraCycleLink', ...(seatId ? { seatId } : {}) };
  assert.deepEqual(parseClientMessage(JSON.stringify(message)), message);
}
assert.equal(parseClientMessage(JSON.stringify({ t: 'act', a: 'dioraCycleLink', seatId: 'P9' })), null);
assert.equal(parseClientMessage(JSON.stringify({ t: 'act', a: 'dioraSelfCast' })), null);
assert.equal(parseClientMessage(JSON.stringify({ t: 'act', a: 'unknownAction' })), null);

let server;
let browser;
try {
  server = await startTestServer({ authenticatedProfiles: ['Diora links'] });
  browser = await launchTestBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{
    name: 'vvc_session',
    value: decodeURIComponent(server.authCookies[0].split('=', 2)[1]),
    url: server.origin,
  }]);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.dioraLinkMessages = [];
    window.dioraLinkPads = [[], [], []];
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => window.dioraLinkPads.map((buttons, index) => ({
        connected: true, index, id: `Diora link pad ${index}`,
        axes: [0, 0],
        buttons: Array.from({ length: 17 }, (_, button) => ({
          pressed: buttons.includes(button), value: buttons.includes(button) ? 1 : 0,
        })),
      })),
    });
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (raw) {
      window.dioraLinkMessages.push(JSON.parse(raw));
      return send.call(this, raw);
    };
  });
  await page.goto(server.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.vvc?.net.connected && window.vvc.net.profileId);
  const send = message => page.evaluate(message => window.vvc.net.send(message), message);
  await send({ t: 'createMatch' });
  await page.waitForFunction(() => window.vvc.net.match?.phase === 'matchLobby');
  await send({ t: 'setSharedScreenMode', enabled: true });
  await page.waitForFunction(() => window.vvc.net.match.sharedScreen);
  for (let index = 0; index < 3; index++) {
    await send({ t: 'wakeLocalSeat', inputDevice: { type: 'gamepad', index } });
  }
  await page.waitForFunction(() => window.vvc.net.match.localSeats.length === 4);
  // Two Dioras on the same side exercise same-fighter allies and seat routing.
  for (const [seatId, character, battleTeam] of [
    ['P1', 'diora', 'cleo'], ['P2', 'diora', 'cleo'],
    ['P3', 'viking', 'cleo'], ['P4', 'cleo', 'viking'],
  ]) {
    await send({ t: 'setLocalSeatCharacter', seatId, character });
    await send({ t: 'setLocalSeatBattleTeam', seatId, battleTeam });
    await send({ t: 'setLocalSeatReady', seatId, ready: true });
  }
  await page.waitForFunction(() => window.vvc.net.match.localSeats.every(seat => seat.ready));
  await send({ t: 'startMatch' });
  await page.waitForFunction(() => window.vvc.net.match.phase === 'mapVote');
  for (const seatId of ['P1', 'P2', 'P3', 'P4']) await send({ t: 'voteMap', mapId: 'fjord', seatId });
  await page.waitForFunction(() => window.vvc.net.match.phase === 'playing' && window.vvc.net.self()?.dl === 1);
  await page.locator('#hud').waitFor({ state: 'visible' });
  await page.locator('#fight-overlay').waitFor({ state: 'hidden' });
  await page.evaluate(() => window.vvc.renderer.animationsReady);
  const before = await page.evaluate(() => {
    const net = window.vvc.net;
    const second = net.latest.players.get(net.localPlayerForSeat('P2').playerId);
    return { target: net.self().dt, secondTarget: second.dt, sourceId: net.selfId };
  });
  const countBefore = await page.evaluate(() => window.dioraLinkMessages.filter(m => m.a === 'dioraCycleLink').length);
  // The key must change server snapshots, not merely appear on the outgoing socket.
  await page.keyboard.down('r');
  await page.keyboard.down('r');
  await page.keyboard.up('r');
  await page.waitForFunction(previous => window.vvc.net.self().dt !== previous, before.target);
  assert.equal(await page.evaluate(() => window.dioraLinkMessages.filter(m => m.a === 'dioraCycleLink').length), countBefore + 1,
    'holding R emits exactly one cycle');
  assert.equal(await page.evaluate(() => {
    const net = window.vvc.net;
    return net.latest.players.get(net.localPlayerForSeat('P2').playerId).dt;
  }), before.secondTarget, 'P1 keyboard does not change P2 targeting');
  await page.waitForFunction(({ target, sourceId }) => window.vvc.renderer.dioraLinks
    .some(link => link.source.i === sourceId && link.target.i !== target), before);
  await mkdir('tmp/previews/diora', { recursive: true });
  await page.screenshot({ path: 'tmp/previews/diora/link-switch.png' });
  await page.keyboard.press('r');
  await page.waitForFunction(previous => window.vvc.net.self().dt === previous, before.target);
  // The controller uses the same server action, scoped to its own Diora.
  await page.evaluate(() => { window.dioraLinkPads[0] = [12]; });
  await page.waitForFunction(previous => {
    const net = window.vvc.net;
    return net.latest.players.get(net.localPlayerForSeat('P2').playerId).dt !== previous;
  }, before.secondTarget);
  await page.evaluate(() => { window.dioraLinkPads[0] = []; });
  assert.equal(await page.evaluate(() => window.vvc.net.self().dt), before.target,
    'P2 controller does not change P1 targeting');
  assert.deepEqual(errors, []);
  console.log('DIORA LINKS OK: protocol validation, real R press, repeat suppression, target wrap, foreground marker and P2 controller routing');
} finally {
  await browser?.close();
  await server?.stop();
}
