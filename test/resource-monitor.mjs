import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { ResourceMonitor } from '../server/resource-monitor.js';
import { ManagedServer } from '../tools/server-manager/process.mjs';

// Paused monitoring must not even read socket counters, including on close.
const fakeServer = new EventEmitter();
const monitor = new ResourceMonitor(fakeServer);
function connection() {
  const socket = new EventEmitter();
  socket.received = 100;
  socket.sent = 200;
  socket.reads = 0;
  Object.defineProperties(socket, {
    bytesRead: { get() { this.reads++; return this.received; } },
    bytesWritten: { get() { this.reads++; return this.sent; } },
  });
  fakeServer.emit('connection', socket);
  return socket;
}
const old = connection();
assert.equal(old.reads, 0);
assert.equal(monitor.sample(true).cpuPercent, null);
old.received += 4096;
old.sent += 8192;
old.emit('close');
const measured = monitor.sample();
assert.ok(measured.receivedBytesPerSecond > 0);
assert.ok(measured.sentBytesPerSecond > 0, 'short lived connections are included');
monitor.pause();
const sleeping = connection();
sleeping.emit('close');
assert.equal(sleeping.reads, 0);
const existing = connection();
monitor.sample(true);
existing.received += 1000000;
monitor.pause();
existing.received += 1000000;
const fresh = monitor.sample(true);
assert.equal(fresh.receivedBytesPerSecond, null);
assert.equal(monitor.sample().receivedBytesPerSecond, 0, 'traffic during sleep is excluded');

// Real server, IPC and actual HTTP/WebSocket bytes, with isolated storage.
const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'vvc-resource-test-'));
const server = new ManagedServer({ root, dataDir, port: 0, host: '127.0.0.1', log: () => {}, env: { VVC_BOOTSTRAP_ADMIN: '' } });
function waitResource(predicate) {
  return new Promise((resolve, reject) => {
    const listener = (r) => { if (predicate(r)) { cleanup(); resolve(r); } };
    const timer = setTimeout(() => { cleanup(); reject(new Error(`Resource timeout: ${JSON.stringify(server.resources)}`)); }, 10000);
    function cleanup() { clearTimeout(timer); server.off('resources', listener); }
    server.on('resources', listener);
  });
}
let ws;
try {
  await server.start();
  assert.equal(server.resources.status, 'paused');
  const origin = `http://127.0.0.1:${server.ready.port}`;
  ws = new WebSocket(`${origin.replace('http:', 'ws:')}/ws/leaderboard`, { origin });
  await once(ws, 'open');
  const baseline = waitResource((r) => r.status === 'live');
  server.setMonitoringVisible(true);
  assert.equal((await baseline).cpuPercent, null);
  const traffic = waitResource((r) => r.status === 'live' && r.cpuPercent !== null);
  // Use an already upgraded socket and a new connection that closes between samples.
  const pong = once(ws, 'pong');
  ws.ping(Buffer.alloc(125, 97));
  await pong;
  const response = await fetch(origin, { headers: { Connection: 'close' } });
  assert.equal(response.status, 200);
  await response.arrayBuffer();
  const live = await traffic;
  assert.ok(live.memoryBytes > 0);
  assert.ok(live.cpuPercent >= 0 && live.cpuPercent <= 100);
  assert.ok(live.receivedBytesPerSecond > 0);
  assert.ok(live.sentBytesPerSecond > 0);
  server.setMonitoringVisible(false);
  assert.equal(server.resources.status, 'paused');
  assert.equal(server.metricsRequest, null);
  const resumed = waitResource((r) => r.status === 'live');
  server.setMonitoringVisible(true);
  const resumeBaseline = await resumed;
  assert.equal(resumeBaseline.cpuPercent, null);
  assert.equal(resumeBaseline.sentBytesPerSecond, null);
  await onceClosed(ws);
  ws = null;
  await server.stop();
  assert.equal(server.resources.status, 'stopped');
  const restart = waitResource((r) => r.status === 'live');
  await server.start();
  assert.equal((await restart).cpuPercent, null, 'restart resets CPU and traffic');
  await server.stop();
  console.log('RESOURCE MONITOR OK: paused counters, closed sockets, fresh baseline, real HTTP/WebSocket, IPC, stop/restart.');
} finally {
  if (ws) await onceClosed(ws);
  await server.stop();
  await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function onceClosed(socket) {
  const closed = once(socket, 'close');
  socket.close();
  await closed;
}
