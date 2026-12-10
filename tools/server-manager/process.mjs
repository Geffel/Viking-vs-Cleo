import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { randomUUID } from 'node:crypto';

export async function assertPortAvailable(port, host = '0.0.0.0') {
  if (!port) return;
  await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', () => reject(new Error(`Port ${port} är upptagen. Stoppa den befintliga servern med dess manager först.`)));
    probe.listen({ port, host, exclusive: true }, () => probe.close(resolve));
  });
}

export class ManagedServer extends EventEmitter {
  constructor({ root, dataDir, port = 3000, host, log = console.log, timeoutMs = 30000, env = {} }) {
    super();
    Object.assign(this, { root, dataDir, port, host, log, timeoutMs, env });
    this.child = null;
    this.stopping = false;
    this.ready = null;
    this.monitoringVisible = false;
    this.resources = { status: 'stopped' };
  }

  get running() { return !!this.child?.pid && this.child.exitCode === null && this.child.signalCode === null; }

  setResources(value) {
    this.resources = value;
    this.emit('resources', value);
  }

  setMonitoringVisible(visible) {
    if (this.monitoringVisible === visible) return;
    this.monitoringVisible = visible;
    this.refreshMonitoring();
  }

  refreshMonitoring() {
    clearTimeout(this.metricsTimer);
    this.metricsRequest = null;
    if (!this.running || !this.ready || this.stopping) return this.setResources({ status: 'stopped' });
    if (!this.monitoringVisible) {
      if (this.child.connected) this.child.send({ type: 'vvc:metrics-pause' }, () => {});
      return this.setResources({ status: 'paused' });
    }
    if (this.ready.resources !== 1) return this.setResources({ status: 'unsupported' });
    this.setResources({ status: 'sampling' });
    this.requestMetrics(true);
  }

  requestMetrics(reset = false) {
    if (!this.monitoringVisible || !this.running || !this.ready || this.stopping) return;
    const id = randomUUID();
    this.metricsRequest = id;
    const fail = () => {
      if (this.metricsRequest !== id) return;
      clearTimeout(this.metricsTimer);
      this.metricsRequest = null;
      this.setResources({ status: 'unavailable' });
    };
    this.metricsTimer = setTimeout(fail, 4000);
    if (!this.child.connected) return fail();
    this.child.send({ type: 'vvc:metrics', id, reset }, (error) => { if (error) fail(); });
  }

  receiveMetrics(message) {
    if (message?.type !== 'vvc:metrics' || !this.metricsRequest || message.id !== this.metricsRequest) return;
    clearTimeout(this.metricsTimer);
    this.metricsRequest = null;
    const fields = ['cpuPercent', 'memoryBytes', 'receivedBytesPerSecond', 'sentBytesPerSecond', 'sampledAt'];
    if (!fields.every((key) => (message[key] === null && !['memoryBytes', 'sampledAt'].includes(key))
      || (Number.isFinite(message[key]) && message[key] >= 0))) {
      this.setResources({ status: 'unavailable' });
      return;
    }
    this.setResources({ status: 'live', ...Object.fromEntries(fields.map((key) => [key, message[key]])) });
    this.metricsTimer = setTimeout(() => this.requestMetrics(), 2000);
  }

  async start({ performance = false } = {}) {
    if (this.running) throw new Error('Serverprocessen kör redan.');
    await assertPortAvailable(this.port, this.host);
    this.stopping = false;
    this.ready = null;
    this.stoppedCleanly = false;
    this.options = { performance };
    const child = spawn(process.execPath, ['server/index.js'], {
      cwd: this.root, windowsHide: true,
      env: { ...process.env, ...this.env, PORT: String(this.port), VVC_DATA_DIR: this.dataDir,
        VVC_HOST: this.host || '0.0.0.0', VVC_PERFORMANCE_ENABLED: performance ? '1' : '0' },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    this.child = child;
    for (const [stream, label] of [[child.stdout, 'Server'], [child.stderr, 'Serverfel']]) {
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => this.log(`[${label}] ${chunk.trimEnd()}`));
    }
    child.on('message', (message) => {
      if (message?.type === 'vvc:stopped' && message.ok === true) this.stoppedCleanly = true;
      this.receiveMetrics(message);
    });
    // Install this before waiting for readiness, including on spawn errors.
    this.closed = new Promise((resolve) => {
      child.once('error', (error) => { this.spawnError = error; });
      child.once('close', (code, signal) => {
        this.ready = null;
        this.refreshMonitoring();
        this.lastExit = { code, signal, clean: this.stoppedCleanly };
        resolve(this.lastExit);
        this.emit('exit', { code, signal, expected: this.stopping });
      });
    });
    this.spawnError = null;
    const ready = new Promise((resolve, reject) => {
      const onMessage = (message) => {
        if (message?.type === 'vvc:ready' && message.protocol === 1
          && message.pid === child.pid && Number.isInteger(message.port) && message.port > 0) {
          this.ready = message;
          cleanup();
          resolve(message);
        }
      };
      const onClose = () => { cleanup(); reject(this.spawnError || new Error('Servern avslutades före klartecken.')); };
      const timer = setTimeout(() => { cleanup(); reject(new Error('Serverstart tog för lång tid; processen tvångsavslutas inte.')); }, this.timeoutMs);
      const cleanup = () => { clearTimeout(timer); child.off('message', onMessage); child.off('close', onClose); };
      child.on('message', onMessage);
      child.once('close', onClose);
    });
    const info = await ready;
    const response = await fetch(`http://127.0.0.1:${info.port}/`, { signal: AbortSignal.timeout(this.timeoutMs) });
    await response.arrayBuffer();
    if (!response.ok || !this.running) throw new Error(`Serverns startkontroll misslyckades (HTTP ${response.status}).`);
    this.refreshMonitoring();
    return info;
  }

  async stop() {
    if (!this.running) return;
    this.stopping = true;
    this.refreshMonitoring();
    if (!this.child.connected) throw new Error('Processkanalen saknas. Ingen tvångsavslutning eller patchning utförs.');
    await new Promise((resolve, reject) => this.child.send({ type: 'vvc:shutdown' }, (error) => error ? reject(error) : resolve()));
    let timer;
    try {
      const result = await Promise.race([
        this.closed,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Nedstängningen tog för lång tid. Patchningen har avbrutits; ingen force kill utförs.')), this.timeoutMs); }),
      ]);
      if (result.code !== 0 || !result.clean) throw new Error('Servern kunde inte bekräfta att all data sparats. Patchningen har avbrutits.');
    } finally { clearTimeout(timer); }
  }

  announce(text) {
    if (!this.running || !this.child.connected) return false;
    this.child.send({ type: 'vvc:announcement', text }, (error) => {
      if (error) this.log(`[Manager] Kunde inte skicka spelvarning: ${error.message}`);
    });
    return true;
  }
}

export function run(command, args, { cwd, log = () => {}, timeoutMs = 300000, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true, shell: false,
      env: { ...process.env, ...env, GIT_TERMINAL_PROMPT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let errorOutput = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { errorOutput += chunk; log(chunk.toString().trimEnd()); });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (timedOut) reject(new Error(`${command}: tidsgränsen överskreds.`));
      else if (code !== 0) reject(new Error(`${command} avslutades med kod ${code}: ${errorOutput.slice(-4000)}`));
      else resolve(output);
    });
  });
}
