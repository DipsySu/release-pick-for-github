// @vitest-environment node
import { describe, expect, it } from 'vitest';

// @ts-expect-error The standalone Node script has no TypeScript declarations.
import { CdpClient } from '../scripts/compare-chrome.mjs';

describe('comparison Chrome transport', () => {
  it('sends and resolves a framed CDP response', async () => {
    const written: string[] = [];
    const client = new CdpClient((message: string) => written.push(message));
    const result = client.send('Browser.getVersion', {}, 'session-1');
    expect(JSON.parse(written[0].slice(0, -1))).toMatchObject({ id: 1, method: 'Browser.getVersion', sessionId: 'session-1' });
    client.receive('{"method":"Page.frameNavigated"}\0{"id":1,');
    client.receive('"result":{"product":"Chrome"}}\0');
    await expect(result).resolves.toEqual({ product: 'Chrome' });
    expect(client.pending.size).toBe(0);
  });

  it('times out and removes a request', async () => {
    const client = new CdpClient(() => {}, { timeoutMs: 5 });
    await expect(client.send('Page.navigate')).rejects.toThrow('Timed out');
    expect(client.pending.size).toBe(0);
  });

  it('rejects all pending requests when the pipe closes', async () => {
    const client = new CdpClient(() => {});
    const first = client.send('Runtime.evaluate');
    const second = client.send('Page.captureScreenshot');
    client.close(new Error('pipe closed'));
    await expect(first).rejects.toThrow('pipe closed');
    await expect(second).rejects.toThrow('pipe closed');
    expect(client.pending.size).toBe(0);
  });

  it('rejects every pending request when a malformed response arrives', async () => {
    const client = new CdpClient(() => {});
    const first = client.send('Browser.getVersion');
    const second = client.send('Page.navigate');
    client.receive('{not valid JSON}\0');
    await expect(first).rejects.toThrow('Invalid CDP response');
    await expect(second).rejects.toThrow('Invalid CDP response');
    expect(client.pending.size).toBe(0);
  });
});
