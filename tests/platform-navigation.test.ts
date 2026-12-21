import { expect, it, vi } from 'vitest';

it('resolves each Turbo destination before showing a pick and ignores stale popup messages', async () => {
  const message = vi.fn();
  const remove = vi.fn();
  const syncSet = vi.fn();
  vi.stubGlobal('chrome', {
    runtime: { onMessage: { addListener: message } },
    storage: {
      local: {
        get: async () => ({ 'platform:org/app': { os: 'windows', arch: 'x64' } }),
        remove,
      },
      sync: {
        get: (defaults: object, callback: (s: object) => void) => callback({
          ...defaults, osOverride: 'macos', archOverride: 'arm64',
        }),
        set: syncSet,
      },
      onChanged: { addListener: vi.fn() },
    },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(
    ['tool-x64.exe', 'tool-linux-x64.tar.gz', 'tool-arm64.dmg'].map(name =>
      `<li class="Box-row"><a href="/org/app/releases/download/v1/${name}">${name}</a></li>`
    ).join('')
  )));
  const visit = (repo: string, tag: string) => {
    document.dispatchEvent(new Event('turbo:before-cache'));
    history.pushState({}, '', '/' + repo + '/releases/tag/' + tag);
    document.body.innerHTML = `<section data-release-anchor="${tag}"><div class="Box">
      <div class="Box-body"><h1>Release</h1></div>
      <div class="Box-footer"><details-toggle></details-toggle></div>
    </div></section>`;
    document.dispatchEvent(new Event('turbo:render'));
  };
  const picked = () => document.querySelector('.grp-rec-name')?.textContent;
  try {
    visit('org/app', 'v1');
    await import('../src/content/index');
    await vi.waitFor(() => expect(picked()).toBe('tool-x64.exe'));
    const onMessage = message.mock.calls[0][0];
    const respond = vi.fn();
    onMessage({ type: 'grp:platform' }, {}, respond);
    expect(respond.mock.calls[0][0]).toMatchObject({ source: 'pinned', repo: 'org/app' });
    document.querySelector<HTMLButtonElement>('[data-os=linux][data-arch=x64]')!.click();
    await vi.waitFor(() => expect(picked()).toBe('tool-linux-x64.tar.gz'));
    visit('org/app', 'v2');
    await vi.waitFor(() => expect(picked()).toBe('tool-linux-x64.tar.gz'));
    visit('other/app', 'v2');
    await vi.waitFor(() => expect(picked()).toBe('tool-arm64.dmg'));
    const reset = { type: 'grp:reset', source: 'pinned', repo: 'org/app' };
    onMessage(reset, {}, respond);
    expect(remove).not.toHaveBeenCalled();
    visit('org/app', 'v1');
    await vi.waitFor(() => expect(picked()).toBe('tool-x64.exe'));
    expect(onMessage(reset, {}, respond)).toBe(true);
    await vi.waitFor(() => expect(picked()).toBe('tool-arm64.dmg'));
    expect(remove).toHaveBeenCalledWith('platform:org/app');
    expect(syncSet).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
