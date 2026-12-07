import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Game } from '../server/game.js';
import * as constants from '../shared/constants.js';
import * as sampling from '../shared/netcode.js';
import { parseClientMessage, MAX_MESSAGE_BYTES } from '../server/protocol.js';

const { PLAYER, MELEE, INTERP_MS, TICK_MS, LAGCOMP } = constants;

{
  const before = { x: 100, y: 200, life: 1, cv: { stepSeq: 0 } };
  const after = { ...before, x: 180, cv: { stepSeq: 1 } };
  for (const alpha of [0, 0.25, 0.5, 1]) {
    assert.equal(sampling.samplePlayer(before, after, alpha), after,
      'a short Boltstep snaps immediately instead of drawing a path through terrain');
  }
  assert.equal(sampling.samplePlayer(before, { ...after, cv: { stepSeq: 0 } }, 0.5).x, 140,
    'ordinary Corvin movement still interpolates between snapshots');
  assert.equal(sampling.samplePlayer({ ...before, cv: undefined }, before, 0.5).x, 100,
    'missing Corvin metadata defaults to the initial step sequence');
}
const netSource = fs.readFileSync(new URL('../public/js/net.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '').replace(/^export \{.*\};\r?\n/gm, '')
  .replace('export class Net', 'class Net');
function client(clock) {
  const context = vm.createContext({ ...constants, ...sampling, performance: { now: clock },
    Date, TextEncoder, WebSocket: { OPEN: 1 }, setTimeout: () => 0, clearTimeout() {} });
  return vm.runInContext(`${netSource}\nnew Net()`, context);
}

{
  const net = client(() => 0);
  net.profileId = 1;
  const detailedStats = { combat: { damageDealt: 12, critHits: 3 }, matches: { played: 2, wins: 1 }, seasons: {} };
  net.setProfile({ id: 1, stats: detailedStats });
  const row = { id: 1, pts: 60, allTimePts: 160, allTimeStats: { damage: 50, matches: 3, wins: 2 },
    seasons: { 2: { damage: 50, matches: 3, wins: 2 } } };
  net.setLeaderboard([row]);
  assert.deepEqual(net.profile.allTimeStats, row.allTimeStats, 'live lifetime totals reach the own profile');
  assert.equal(net.profile.stats.combat.critHits, 3, 'compact leaderboard totals preserve detailed achievement statistics');
  assert.deepEqual(net.profile.stats.seasons, row.seasons);
  net.setLeaderboard([{ ...row, pts: 0, allTimePts: 0, allTimeStats: { damage: 0, matches: 0, wins: 0 }, seasons: {} }]);
  assert.equal(net.profile.allTimeStats.damage, 0, 'an admin reset replaces rather than retains lifetime damage');
  assert.equal(net.profile.allTimeStats.matches, 0);
  assert.equal(net.profile.allTimeStats.wins, 0);
}

for (const value of [null, [], 1, true, 'move', {}, { t: null }, { t: 'toString' },
  { t: 'move', l: {}, r: false }, { t: 'act', a: 'missing' }, { t: 'act', a: 'm1', view: null },
  { t: 'identify', name: {} }, { t: 'setReady', ready: 'false' },
  { t: 'wakeLocalSeat', inputDevice: { type: 'gamepad', index: {} } }]) {
  assert.equal(parseClientMessage(JSON.stringify(value)), null, JSON.stringify(value));
}
assert.equal(parseClientMessage('{'), null);
assert.equal(parseClientMessage(' '.repeat(MAX_MESSAGE_BYTES + 1)), null);
assert.equal(parseClientMessage(Buffer.from('{"t":"leave"}'), true), null);
for (const value of [{ t: 'move', l: false, r: true }, { t: 'act', a: 'm1', seatId: 'P2' },
  { t: 'join', name: 'Guest', team: 'cleo' }, { t: 'setReady', ready: false },
  { t: 'createMatch', mode: 'performance', maxBots: 10 }]) {
  assert.deepEqual(parseClientMessage(JSON.stringify(value)), value);
}
for (const value of [{ t: 'createMatch', mode: 'performance', maxBots: 1 },
  { t: 'createMatch', mode: 'performance', maxBots: 51 }, { t: 'createMatch', mode: 'benchmark' }]) {
  assert.equal(parseClientMessage(JSON.stringify(value)), null);
}

// Execute the real client sampler/sender and authoritative Game against a
// deterministic network timeline, including unequal snapshot arrival gaps.
for (const rtt of [0, 30, 60, 100, 150]) {
  for (const jitter of [false, true]) {
    let time = 100000;
    let clientTime = time;
    const g = new Game({ clock: () => time, rng: () => 0.5 });
    const a = g.addPlayer('A', 'cleo');
    const b = g.addPlayer('B', 'viking');
    a.invulnUntil = b.invulnUntil = 0;
    a.halfRtt = rtt / 2;
    const net = client(() => clientTime);
    net.selfId = a.id;
    let sent;
    net.ws = { readyState: 1, send: (text) => { sent = JSON.parse(text); } };
    for (let i = 0; i < 8; i++) {
      time = 100000 + i * (1000 / 30);
      g.tick += 2;
      a.x = 400 + i * 2; a.y = 300; a.vx = 1; a.vy = 0; a.facing = 1;
      b.x = 450 + i * 2; b.y = 300; b.vx = 1; b.vy = 0;
      const snap = g.snapshot();
      assert.equal(snap.simTime, time, 'snapshot needs authoritative simulation time');
      clientTime = time + rtt / 2 + (jitter && i % 2 ? 12 : 0);
      net.onState(snap);
    }
    clientTime += 10;
    const visible = net.sample();
    const visibleA = visible.find((p) => p.i === a.id);
    const visibleB = visible.find((p) => p.i === b.id);
    // The key event must reference the last DRAWN frame, even if a newer packet arrives.
    const drawnView = JSON.stringify(net.lastView);
    time += TICK_MS; g.tick++;
    net.onState(g.snapshot());
    net.send({ t: 'act', a: 'm1' });
    assert.equal(JSON.stringify(sent.view), drawnView);
    assert.ok(parseClientMessage(JSON.stringify(sent)), 'client view passes the wire validator');
    time = clientTime + rtt / 2;
    b.x = 900; a.x = 800; a.facing = -1;
    g.action(a, 'm1', sent.view);
    assert.ok(a.swing, `accepted view at RTT ${rtt}, jitter ${jitter}`);
    assert.equal(a.swing.box.x, visibleA.x, 'attack originates at rendered self');
    assert.equal(a.swing.viewPlayers.get(b.id).x, visibleB.x, 'hit test matches rendered opponent');
    time += MELEE.windupMs + 1;
    g.resolveSwing(a, time);
    assert.ok(b.hp < PLAYER.maxHp, 'visible hit lands even after opponent moves away');
    assert.ok(b.vx > 0, 'knockback follows the facing at attack time');
  }
}
function fixture() {
  let time = 200000;
  const game = new Game({ clock: () => time, rng: () => 0.5 });
  const a = game.addPlayer('A', 'cleo');
  const b = game.addPlayer('B', 'viking');
  a.x = 400; b.x = 450; a.y = b.y = 300;
  a.invulnUntil = b.invulnUntil = 0;
  const frame = game.snapshot();
  const view = { game: frame.gameId, a: frame.seq, b: frame.seq, self: frame.seq, alpha: 0, extrapMs: 0 };
  return { game, a, b, view, advance: (ms) => { time += ms; } };
}

for (const change of [
  { game: -1 }, { game: 999999 }, { a: 99999 }, { b: 99999 }, { self: 99999 },
  { alpha: -0.01 }, { alpha: 1.01 }, { alpha: NaN }, { extrapMs: 51 }, { extrapMs: -1 },
  { extrapMs: 40 }, // valid numeric range, but would project into the server's future
]) {
  const f = fixture();
  f.game.action(f.a, 'm1', { ...f.view, ...change });
  assert.equal(f.a.swing, null, 'reject forged view ' + JSON.stringify(change));
  assert.equal(f.a.cd.m1, 0, 'rejected input does not consume cooldown');
}
{
  const f = fixture();
  f.advance(LAGCOMP.maxRewindMs + 1);
  f.game.action(f.a, 'm1', f.view);
  assert.equal(f.a.swing, null, 'cannot attack against an ancient frozen screen');
  f.game.reset();
  assert.equal(f.game.viewHistory.size, 0);
  assert.notEqual(f.game.gameId, f.view.game, 'a new round has a new view identity');
}
{
  const f = fixture();
  f.game.action(f.a, 'm1', f.view);
  f.game.resetPlayerAt(f.b, { x: 450, y: 300 });
  f.b.invulnUntil = 0;
  f.advance(MELEE.windupMs + 1);
  f.game.resolveSwing(f.a, f.game.now());
  assert.equal(f.b.hp, PLAYER.maxHp, 'old-life attack cannot damage a respawn');
}
{
  const f = fixture();
  f.game.resetPlayerAt(f.a, { x: 400, y: 300 });
  f.game.action(f.a, 'm1', f.view);
  assert.equal(f.a.swing, null, 'attacker cannot use its own previous life');
}
{
  const f = fixture();
  f.b.x = 900;
  const snap = f.game.snapshot();
  const view = { ...f.view, a: snap.seq, b: snap.seq, self: snap.seq };
  f.b.x = 450;
  f.game.action(f.a, 'm1', view);
  f.advance(MELEE.windupMs + 1);
  f.game.resolveSwing(f.a, f.game.now());
  assert.equal(f.b.hp, PLAYER.maxHp, 'no hit on someone who was outside the visible box');
}
{
  const f = fixture();
  f.b.vx = 5;
  const snap = f.game.snapshot();
  const view = { ...f.view, a: snap.seq, b: snap.seq, self: snap.seq, extrapMs: 40 };
  f.advance(40);
  f.game.action(f.a, 'm1', view, [f.a.id, f.b.id]);
  assert.equal(f.a.swing.viewPlayers.get(f.b.id).x, 462, 'shared-screen opponents use local extrapolation too');
}
{
  let now = 1000;
  const net = client(() => now);
  const frame = (seq, simTime, x) => ({ t: 'state', gameId: 1, seq, simTime, tick: seq * 2,
    players: [{ i: 1, x, y: 0, f: 1, life: 1 }], pr: [], pu: [], fx: [], feed: [], score: {} });
  net.onState(frame(1, 100, 0));
  now = 1040; net.onState(frame(2, 133.333, 10));
  now = 1070; net.onState(frame(3, 166.666, 20));
  now = 1075;
  assert.ok(Math.abs(net.sample()[0].x - 7.5) < 0.01, 'interpolation uses send times, not jittered arrival gaps');
  now += 500;
  assert.equal(net.sample()[0].x, 20, 'packet stalls freeze remote players at the latest known state');
  net.clearLiveGame();
  assert.equal(net.lastView, null);
  assert.equal(net.pendingFx.length, 0);
}
{
  const f = fixture();
  for (let i = 0; i < 120; i++) { f.advance(TICK_MS); f.game.snapshot(); }
  assert.ok(f.game.viewHistory.size <= Math.ceil(LAGCOMP.historyMs / TICK_MS) + 1, 'snapshot history stays bounded');
}
{
  let now = 1000;
  const net = client(() => now);
  const frame = (seq, simTime, x, stepSeq, chamber) => ({
    t: 'state', gameId: 1, seq, simTime, tick: seq * 2,
    players: [{ i: 1, x, y: 200, f: 1, life: 1, tm: 'corvin', cv: { stepSeq, chamber } }],
    pr: [], pu: [], fx: [], feed: [], score: {},
  });
  net.onState(frame(1, 100, 100, 0, ['loaded', 'loaded', 'loaded', 'loaded', 'loaded']));
  now = 1040;
  net.onState(frame(2, 133.333, 180, 1, ['loaded', 'lodged', 'loaded', 'loaded', 'loaded']));
  now = 1070;
  net.onState(frame(3, 166.666, 190, 1, ['loaded', 'lodged', 'loaded', 'loaded', 'loaded']));
  now = 1075;
  const sampled = net.sample()[0];
  assert.equal(sampled.x, 180, 'jittered client snapshots snap a short Boltstep across the interpolation interval');
  assert.equal(sampled.cv.stepSeq, 1);
  now += 1000;
  const stalled = net.sample()[0];
  assert.equal(stalled.cv.chamber[1], 'lodged', 'packet stalls do not locally replenish server-owned ammo');
}
// Reflection changes damage ownership between snapshots. Each viewer must see
// exactly one projectile, travelling with its new direction and ownership.
for (const local of [[], [1], [2], [1, 2]]) {
  let now = 1000;
  const net = client(() => now);
  net.localPlayerIds = () => local;
  const outgoing = { i: 10, o: 1, tm: 'viking', x: 400, y: 200, vx: 10, vy: 0, f: 1, a: 0 };
  const reflected = { ...outgoing, o: 2, tm: 'kaida', x: 410, vx: -10, f: -1 };
  const frame = (seq, pr) => ({ t: 'state', gameId: 1, seq, simTime: seq * 100,
    tick: seq, players: [], pr: [pr], pu: [], fx: [], feed: [], score: {} });
  net.onState(frame(1, outgoing));
  const before = net.latest;
  now += 100; net.onState(frame(2, reflected));
  net.renderFrame = () => ({ a: before, b: net.latest, alpha: 0.5 });
  const visible = net.sampleProjectiles();
  assert.equal(visible.length, 1, `reflection has no ghost or missing projectile for local IDs ${local}`);
  assert.equal(visible[0].o, 2);
  assert.equal(visible[0].vx, -10);
  assert.equal(visible[0].f, -1);
  net.renderFrame = () => ({ a: { ...before, simTime: 0, projectiles: [] }, b: before, alpha: 0.5 });
  assert.equal(net.sampleProjectiles().length, local.length ? 1 : 0,
    'a fast reflection stays visible to either local participant before delayed playback reaches the shot spawn');
  net.renderFrame = () => ({ a: before, b: net.latest, alpha: 0.5 });
  // Late join/reconnect starts with the reflected state alone.
  const late = client(() => now);
  late.localPlayerIds = () => local;
  late.onState(frame(2, reflected));
  assert.equal(late.sampleProjectiles().length, 1);
  assert.equal(late.sampleProjectiles()[0].o, 2);
  const bolt = { id: 20, ownerId: 1, state: 'returning', returnKind: 'runeRecall', x: 400, y: 200, f: -1 };
  before.bolts = [bolt];
  net.latest.bolts = [{ ...bolt, x: 410, returnKind: 'deflect', deflectedById: 2, f: 1 }];
  const sampled = net.sampleCorvinBolts();
  assert.equal(sampled.length, 1);
  assert.equal(sampled[0].deflectedById, 2);
  assert.equal(sampled[0].f, 1);
}
console.log('NETCODE TESTS OK: 0-150 ms RTT, jitter, hit/miss geometry, stale/forged views, respawns, reflection and shared screen');
