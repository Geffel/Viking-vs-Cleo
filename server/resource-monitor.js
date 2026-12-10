import os from 'node:os';

// Socket bookkeeping is constant work per connection, even while paused.
// CPU, RSS and byte counters are read only on a manager request; no timer runs here.
export class ResourceMonitor {
  constructor(server) {
    this.sockets = new Map();
    this.cores = Math.max(1, os.cpus().length);
    this.pause();
    server.on('connection', (socket) => {
      const start = { received: 0, sent: 0 };
      this.sockets.set(socket, start);
      socket.once('close', () => {
        if (this.active) {
          this.closedReceived += Math.max(0, socket.bytesRead - start.received);
          this.closedSent += Math.max(0, socket.bytesWritten - start.sent);
        }
        this.sockets.delete(socket);
      });
    });
  }

  pause() {
    this.active = false;
    this.previous = null;
    this.closedReceived = 0;
    this.closedSent = 0;
  }

  sample(reset = false) {
    if (reset || !this.active) {
      this.pause();
      for (const [socket, start] of this.sockets) {
        start.received = socket.bytesRead;
        start.sent = socket.bytesWritten;
      }
      this.active = true;
    }
    let received = this.closedReceived;
    let sent = this.closedSent;
    for (const [socket, start] of this.sockets) {
      received += Math.max(0, socket.bytesRead - start.received);
      sent += Math.max(0, socket.bytesWritten - start.sent);
    }
    const now = performance.now();
    const cpu = process.cpuUsage();
    const previous = this.previous;
    const elapsed = previous ? now - previous.now : 0;
    this.previous = { now, cpu, received, sent };
    return {
      sampledAt: Date.now(),
      // Share of the machine's total logical CPU capacity, like Task Manager.
      cpuPercent: elapsed > 0 ? Math.min(100, Math.max(0,
        (cpu.user + cpu.system - previous.cpu.user - previous.cpu.system) / (elapsed * 1000 * this.cores) * 100)) : null,
      memoryBytes: process.memoryUsage.rss(),
      receivedBytesPerSecond: elapsed > 0 ? Math.max(0, received - previous.received) / elapsed * 1000 : null,
      sentBytesPerSecond: elapsed > 0 ? Math.max(0, sent - previous.sent) / elapsed * 1000 : null,
    };
  }
}
