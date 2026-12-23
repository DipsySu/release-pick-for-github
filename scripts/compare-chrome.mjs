/** A small, bounded Chrome DevTools Protocol client for comparison screenshots. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DEFAULT_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEFAULT_TIMEOUT_MS = 30_000;
const STOP_TIMEOUT_MS = 3_000;

export class CdpClient {
  constructor(write, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    this.write = write;
    this.timeoutMs = timeoutMs;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = '';
    this.closed = null;
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(this.closed);
    const id = this.nextId++;
    const message = { id, method, params };
    if (sessionId) message.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out after ${this.timeoutMs} ms waiting for ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.write(JSON.stringify(message) + '\0');
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  receive(chunk) {
    this.buffer += chunk.toString();
    let separator;
    while ((separator = this.buffer.indexOf('\0')) !== -1) {
      const raw = this.buffer.slice(0, separator);
      this.buffer = this.buffer.slice(separator + 1);
      if (!raw) continue;
      let message;
      try {
        message = JSON.parse(raw);
      } catch (error) {
        this.close(new Error(`Invalid CDP response: ${error.message}`));
        return;
      }
      if (message.id === undefined) continue;
      const request = this.pending.get(message.id);
      if (!request) continue;
      this.pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(`${request.method}: ${message.error.message}`));
      else request.resolve(message.result);
    }
  }

  close(reason = new Error('Chrome DevTools connection closed')) {
    if (this.closed) return;
    this.closed = reason;
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(reason);
    }
    this.pending.clear();
  }
}

function waitForExit(proc, timeoutMs = STOP_TIMEOUT_MS) {
  if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch {}
      resolve();
    }, timeoutMs);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Starts a fresh, headless Chrome profile and closes it after the callback settles.
 * The callback receives a bounded CDP sender using the remote-debugging pipe.
 */
export async function withChrome(fn, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const chrome = process.env.CHROME_BIN || DEFAULT_CHROME;
  const profile = mkdtempSync(join(tmpdir(), 'release-pick-compare-'));
  let client;
  let proc;
  let failedToStart = false;
  try {
    proc = spawn(chrome, [
      '--headless=new',
      '--remote-debugging-pipe',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--hide-scrollbars',
      '--enable-unsafe-extension-debugging',
      `--user-data-dir=${profile}`,
      'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });

    if (!proc.stdio[3] || !proc.stdio[4]) throw new Error('Chrome did not expose its DevTools pipe');
    const input = proc.stdio[3];
    client = new CdpClient((message) => {
      if (input.destroyed) throw new Error('Chrome DevTools pipe is closed');
      input.write(message, (error) => {
        if (error) client.close(new Error(`Chrome DevTools pipe failed: ${error.message}`));
      });
    }, { timeoutMs });
    proc.stdio[2]?.resume();
    proc.stdio[4].setEncoding('utf8');
    proc.stdio[4].on('data', (chunk) => client.receive(chunk));
    const closed = (kind, value) => client.close(new Error(`Chrome ${kind}: ${value ?? 'unknown'}`));
    proc.once('exit', (code, signal) => closed('exited', signal || code));
    proc.once('error', (error) => {
      failedToStart = true;
      client.close(new Error(`Could not start Chrome at ${chrome}: ${error.message}`));
    });
    input.once('error', (error) => client.close(new Error(`Chrome DevTools pipe failed: ${error.message}`)));
    proc.stdio[4].once('error', (error) => client.close(new Error(`Chrome DevTools pipe failed: ${error.message}`)));
    proc.stdio[4].once('end', () => client.close());

    // A real request confirms that Chrome has started and the pipe is usable.
    await client.send('Browser.getVersion');
    return await fn((method, params = {}, sessionId) => client.send(method, params, sessionId));
  } finally {
    client?.close();
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      try { proc.kill('SIGTERM'); } catch {}
      if (!failedToStart) await waitForExit(proc);
    }
    rmSync(profile, { force: true, recursive: true, maxRetries: 3 });
  }
}
