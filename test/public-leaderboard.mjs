import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { seasonAt } from '../server/contribution-points.js';
import { startTestServer } from './test-server.mjs';

const seasonTwoNow = Date.parse('2026-12-15T12:00:00Z');
const server = await startTestServer({
  env: { VVC_TEST_NOW: String(seasonTwoNow) },
  authenticatedProfiles: [
    {
      name: 'Legacy Champ',
      points: 20,
      playMs: 999999,
      stats: { seasons: { 2: { kills: 1, deaths: 2, matches: 4, wins: 1, playMs: 4000 } } },
    },
    {
      name: 'Season Help',
      points: 1,
      playMs: 888888,
      stats: { seasons: { 2: { assists: 3, healing: 130, kills: 0, deaths: 1, matches: 2, wins: 2, playMs: 2000, fighterPlayMs: { diora: 2000 } } } },
    },
  ],
});
const sockets = [];

try {
  const script = await fetch(`${server.origin}/js/leaderboard.js`).then((response) => response.text());
  assert.match(script, /\/ws\/leaderboard/,
    'the standalone leaderboard connects to the dedicated public channel');

  const leaderboard = await connect(`${server.url}/ws/leaderboard`, server.origin);
  const initial = await nextMessage(leaderboard, (message) => message.t === 'leaderboard');
  assert.deepEqual(initial.lb.map((row) => row.n), ['Season Help', 'Legacy Champ'],
    'the active season is sorted by contribution points rather than historical kills');
  assert.deepEqual(initial.lb.map((row) => row.pts), [52, 25]);
  assert.deepEqual(initial.season, seasonAt(initial.serverNow),
    'the board receives its season from the same server timestamp as the standings');
  assert.equal(initial.lb[0].season, initial.season?.id ?? null);
  assert.deepEqual(initial.lb.map((row) => row.fav), ['Diora', 'None yet']);
  assert.equal(initial.lb[1].legacyKills, 20);
  assert.equal(initial.lb[1].legacyPts, 500, 'historical kills are exposed as converted profile points');
  assert.deepEqual(initial.lb.map((row) => ({ kills: row.kills, deaths: row.deaths, matches: row.stats.matches, ms: row.ms })), [
    { kills: 0, deaths: 1, matches: { played: 2, wins: 2 }, ms: 2000 },
    { kills: 1, deaths: 2, matches: { played: 4, wins: 1 }, ms: 4000 },
  ], 'every leaderboard row statistic comes from the active season');
  assert.equal(initial.summary.totalProfiles, 2);
  assert.ok(Array.isArray(initial.matches));

  const readOnlyClose = once(leaderboard, 'close', { signal: AbortSignal.timeout(4000) });
  leaderboard.send(JSON.stringify({ t: 'identify', name: 'Anonymous intruder' }));
  assert.equal((await readOnlyClose)[0], 1008,
    'the public leaderboard channel rejects every incoming application message');

  assert.equal(await rejectedUpgrade(server.url, server.origin), 401,
    'the normal game channel still rejects anonymous clients');
  assert.equal(await rejectedUpgrade(`${server.url}/ws/leaderboard`, 'https://attacker.invalid'), 403,
    'the public channel still enforces same-origin WebSocket upgrades');

  console.log('PUBLIC LEADERBOARD TESTS OK: anonymous read-only data works without opening the authenticated game channel');
} finally {
  for (const ws of sockets) ws.terminate();
  await server.stop();
}

function connect(url, origin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: origin } });
    sockets.push(ws);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function nextMessage(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', receive);
      reject(new Error('Public leaderboard stopped responding'));
    }, 4000);
    function receive(raw) {
      const message = JSON.parse(raw);
      if (!predicate(message)) return;
      clearTimeout(timer);
      ws.off('message', receive);
      resolve(message);
    }
    ws.on('message', receive);
  });
}

function rejectedUpgrade(url, origin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: origin } });
    ws.once('unexpected-response', (_request, response) => {
      response.resume();
      resolve(response.statusCode);
    });
    ws.once('open', () => { ws.terminate(); reject(new Error('Rejected WebSocket upgrade unexpectedly opened')); });
    ws.once('error', (error) => {
      if (!String(error.message).includes('Unexpected server response')) reject(error);
    });
  });
}
