import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepoSidebarController } from '../src/content/repo-sidebar';
import { clearAssetCache } from '../src/core/fetcher';
import { DEFAULT_SETTINGS } from '../src/types';

const EXPANDED_ASSETS = `
  <ul>
    <li class="Box-row">
      <a href="/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-aarch64.dmg">rustdesk-1.5.5-aarch64.dmg</a>
      <span>30 MB</span>
    </li>
  </ul>
`;

function renderSidebar(tag = '1.5.5'): void {
  document.body.innerHTML = `
    <aside>
      <div class="sidebarSection__oqw6Y8" id="other-release-section">
        <h2><span><a href="/other/project/releases">Releases</a><span aria-hidden="true">1</span></span></h2>
        <div><a href="/other/project/releases/tag/v9">v9</a></div>
      </div>
      <div class="sidebarSection__oqw6Y8" id="target-release-section">
        <h2><span><a href="/rustdesk/rustdesk/releases"><span>Releases</span></a><span aria-hidden="true">44</span><span>&nbsp;(44)</span></span></h2>
        <div><a href="/rustdesk/rustdesk/releases/tag/${tag}">${tag} Latest</a></div>
      </div>
    </aside>
  `;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function flushPromises(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function unsupportedAssets(): Response {
  return new Response(EXPANDED_ASSETS);
}

describe('RepoSidebarController', () => {
  beforeEach(() => {
    clearAssetCache();
    window.history.pushState({}, '', '/rustdesk/rustdesk');
    renderSidebar();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => EXPANDED_ASSETS,
      })
    );
  });

  it('injects into GitHub’s current sidebar section and uses the matching repository release', async () => {
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' });
    ctrl.tryInject();
    await flushPromises();

    const card = document.querySelector<HTMLElement>('#target-release-section .grp-sidebar-pick');
    expect(card).not.toBeNull();
    expect(card?.querySelector('.grp-sidebar-pick-label svg .rp-parcel')).not.toBeNull();
    expect(card?.querySelector('.rp-eye')).toBeNull();
    expect(document.querySelector('#other-release-section .grp-sidebar-pick')).toBeNull();
    expect(card?.querySelector<HTMLAnchorElement>('.grp-sidebar-pick-btn')?.getAttribute('href')).toBe(
      '/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-aarch64.dmg'
    );
    expect(card?.querySelector<HTMLAnchorElement>('.grp-sidebar-pick-more')?.getAttribute('href')).toBe(
      '/rustdesk/rustdesk/releases/tag/1.5.5'
    );
    expect(fetch).toHaveBeenCalledWith(
      '/rustdesk/rustdesk/releases/expanded_assets/1.5.5',
      expect.any(Object)
    );
  });

  it('finds the release when the page is open under another spelling of the repository', async () => {
    window.history.pushState({}, '', '/RustDesk/RUSTDESK');
    renderSidebar('V1.5.5-RC');
    new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' }).tryInject();
    await flushPromises();
    expect(document.querySelector('#target-release-section .grp-sidebar-pick-more')?.getAttribute('href'))
      .toBe('/rustdesk/rustdesk/releases/tag/V1.5.5-RC');
    expect(document.querySelector('#other-release-section .grp-sidebar-pick')).toBeNull();
    expect(fetch).toHaveBeenCalledWith('/rustdesk/rustdesk/releases/expanded_assets/V1.5.5-RC', expect.any(Object));
  });

  it('updates just the sidebar labels without reloading the assets or replacing the link', async () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, mac);
    ctrl.tryInject();
    await flushPromises();
    const link = document.querySelector('.grp-sidebar-pick-btn');
    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-TW' }, mac);
    expect(document.querySelector('.grp-sidebar-pick-label')?.textContent).toContain('快捷下載 · macOS');
    expect(document.querySelector('.grp-sidebar-pick-more')?.textContent).toBe('全部 1 個安裝檔 →');
    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-CN' }, mac);
    expect(document.querySelector('.grp-sidebar-pick')?.getAttribute('lang')).toBe('zh-CN');
    expect(document.querySelector('.grp-sidebar-pick-more')?.textContent).toBe('全部 1 个安装包 →');
    expect(document.querySelector('.grp-sidebar-pick-btn')).toBe(link);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('waits 30 seconds before retrying an unmatched nightly sidebar request', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValue(unsupportedAssets());
    try {
      renderSidebar('nightly');
      const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'ios', arch: 'arm64' });
      ctrl.tryInject();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);

      ctrl.tryInject();
      ctrl.tryInject();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(30_000);
      ctrl.tryInject();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears an unmatched cooldown immediately when the target platform changes', async () => {
    const ios = { os: 'ios', arch: 'arm64' } as const;
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, ios);
    ctrl.tryInject();
    await flushPromises();
    expect(document.querySelector('.grp-sidebar-pick')).toBeNull();

    ctrl.update(DEFAULT_SETTINGS, mac);
    await flushPromises();
    expect(document.querySelector('.grp-sidebar-pick-name')?.textContent).toBe('rustdesk-1.5.5-aarch64.dmg');
  });

  it('retries immediately for a changed release tag after an earlier failure', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(unsupportedAssets());
    try {
      const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'ios', arch: 'arm64' });
      ctrl.tryInject();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(1);

      renderSidebar('nightly');
      ctrl.tryInject();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('re-injects after GitHub replaces the sidebar section', async () => {
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' });
    ctrl.tryInject();
    await flushPromises();
    renderSidebar();

    ctrl.tryInject();
    await flushPromises();
    expect(document.querySelectorAll('.grp-sidebar-pick')).toHaveLength(1);
    expect(document.querySelector('#target-release-section .grp-sidebar-pick')).not.toBeNull();
  });

  it('ignores README links and unrelated tags but supports the legacy sidebar', async () => {
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' });
    document.body.innerHTML = `
      <article><h2><a href="/rustdesk/rustdesk/releases">Releases</a></h2>
        <a href="/rustdesk/rustdesk/releases/tag/nightly">nightly</a></article>
      <div class="BorderGrid-cell"><h2>Releases 44</h2>
        <a href="https://example.com/rustdesk/rustdesk/releases/tag/v1">wrong origin</a>
        <a href="/other/project/releases/tag/v1">wrong repo</a></div>`;
    ctrl.tryInject();
    expect(fetch).not.toHaveBeenCalled();
    document.querySelector('.BorderGrid-cell')?.insertAdjacentHTML(
      'beforeend', '<a href="/rustdesk/rustdesk/releases/tag/1.5.5">1.5.5</a>'
    );
    ctrl.tryInject();
    ctrl.tryInject();
    await flushPromises();
    ctrl.tryInject();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.BorderGrid-cell .grp-sidebar-pick')).toHaveLength(1);
  });

  it('attaches to the replacement section when it changes during asset loading', async () => {
    const pending = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending.promise));
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' });
    ctrl.tryInject();

    renderSidebar();
    pending.resolve({ ok: true, text: async () => EXPANDED_ASSETS } as Response);
    await flushPromises();

    expect(document.querySelectorAll('.grp-sidebar-pick')).toHaveLength(1);
    expect(document.querySelector('#target-release-section .grp-sidebar-pick')).not.toBeNull();
  });

  it('ignores an old response after Turbo navigation and starts loading the new repo immediately', async () => {
    const pending = deferred<Response>();
    const next = EXPANDED_ASSETS.replaceAll('/rustdesk/rustdesk/', '/next/project/').replaceAll('rustdesk-1.5.5', 'next-1.5.5');
    vi.mocked(fetch).mockReturnValueOnce(pending.promise).mockResolvedValueOnce(new Response(next));
    const ctrl = new RepoSidebarController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' });
    ctrl.tryInject();
    ctrl.cleanup();
    window.history.pushState({}, '', '/next/project');
    document.body.innerHTML = document.body.innerHTML.replaceAll('/rustdesk/rustdesk/', '/next/project/');
    ctrl.tryInject();
    await flushPromises();
    expect(document.querySelector('.grp-sidebar-pick-name')?.textContent).toBe('next-1.5.5-aarch64.dmg');

    pending.resolve(new Response(EXPANDED_ASSETS));
    await flushPromises();
    expect(document.querySelectorAll('.grp-sidebar-pick')).toHaveLength(1);
    expect(document.querySelector('.grp-sidebar-pick-btn')?.getAttribute('href')).toMatch(/^\/next\/project\//);
  });
});
