import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReleasePageController } from '../src/content/release-page';
import { pickDefaultTab } from '../src/content/release-card';
import { organizeAssets } from '../src/core/classifier';
import { clearAssetCache } from '../src/core/fetcher';
import { DEFAULT_SETTINGS, type Settings } from '../src/types';

const MOCK_EXPANDED_HTML = `
<div class="Box Box--condensed">
  <ul>
    <li class="Box-row">
      <a href="/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0.dmg">
        <span class="text-bold">Alacritty-v0.17.0.dmg</span>
      </a>
      <clipboard-copy value="sha256:abc123"></clipboard-copy>
      <span>6.42 MB</span>
    </li>
    <li class="Box-row">
      <a href="/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0-installer.msi">
        <span class="text-bold">Alacritty-v0.17.0-installer.msi</span>
      </a>
      <span>4.10 MB</span>
    </li>
    <li class="Box-row">
      <a href="/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0-installer.msi.sha256">
        <span class="text-bold">Alacritty-v0.17.0-installer.msi.sha256</span>
      </a>
      <span>92 Bytes</span>
    </li>
    <li class="Box-row">
      <a href="/alacritty/alacritty/releases/download/v0.17.0/alacritty-linux-x86_64.AppImage">
        <span class="text-bold">alacritty-linux-x86_64.AppImage</span>
      </a>
      <span>9.00 MB</span>
    </li>
    <li class="Box-row">
      <a href="/alacritty/alacritty/archive/refs/tags/v0.17.0.zip">
        <span class="text-bold">Source code</span> (zip)
      </a>
    </li>
  </ul>
</div>
`;

function setupReleasesDOM() {
  document.body.innerHTML = `
    <div id="releases-wrapper">
      <section id="release-v0.17.0" data-release-anchor="release-v0.17.0">
        <div class="Box">
          <div class="Box-body">
            <div class="d-flex flex-md-row flex-column">
              <a href="/alacritty/alacritty/releases/tag/v0.17.0">Alacritty Version 0.17.0</a>
            </div>
            <div data-test-selector="body-content" class="markdown-body tmp-my-3">
              <p>Release notes content</p>
            </div>
          </div>
          <div class="Box-footer">
            <details-toggle>
              <details open>
                <summary>Assets</summary>
                <div>
                  <include-fragment data-deferred-src="https://github.com/alacritty/alacritty/releases/expanded_assets/v0.17.0"></include-fragment>
                </div>
              </details>
            </details-toggle>
          </div>
        </div>
      </section>
    </div>
  `;

  const notes = document.querySelector<HTMLElement>('.markdown-body')!;
  Object.defineProperty(notes, 'scrollHeight', { value: 680, configurable: true });
}

function setupSingleReleaseDOM(tag = 'v2', includeFragment = true) {
  window.history.pushState({}, '', `/alacritty/alacritty/releases/tag/${tag}`);
  document.body.innerHTML = `
    <div data-hpc>
      <div class="Box">
        <div class="Box-body">
          <h1>Alacritty ${tag}</h1>
          <div data-test-selector="body-content" class="markdown-body">
            <a href="/other/tool/releases/tag/v1">Other repository</a>
            <a href="/alacritty/alacritty/releases/tag/v1">Previous release</a>
          </div>
        </div>
        <div class="Box-footer"><details-toggle><details open><summary>Assets</summary>
          ${includeFragment ? `<include-fragment src="/alacritty/alacritty/releases/expanded_assets/${tag}"></include-fragment>` : ''}
          <a href="/alacritty/alacritty/releases/download/${tag}/Alacritty-${tag}.dmg">Alacritty-${tag}.dmg</a>
        </details></details-toggle></div>
      </div>
    </div>`;
}

const mac = { os: 'macos', arch: 'arm64' } as const;

async function flushPromises() {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

it('does not default to a platform with only update files', () => {
  const target = { os: 'windows', arch: 'x64' } as const;
  const assets = ['tool-windows-64-update.zip', 'tool-linux-x64.deb'].map((name) => ({
    name, href: '/org/app/releases/download/v1/' + name, size: '1 MB',
  }));
  expect(pickDefaultTab(organizeAssets(assets, target), target)).toBe('linux');
  expect(pickDefaultTab(organizeAssets(assets.slice(0, 1), target), target)).toBe('all');
});

describe('ReleasePageController DOM integration', () => {
  beforeEach(() => {
    clearAssetCache();
    window.history.pushState({}, '', '/alacritty/alacritty/releases');
    setupReleasesDOM();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => MOCK_EXPANDED_HTML,
      })
    );
  });

  it('injects toolbar and pick panel before release notes, hides native assets, and collapses long notes', async () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, layout: 'top', collapseLongNotes: true };
    const ctrl = new ReleasePageController(
      settings,
      { os: 'macos', arch: 'arm64' },
      { os: 'macos', arch: 'arm64' }
    );
    ctrl.mount();
    await flushPromises();

    // Toolbar exists
    const toolbar = document.querySelector('.grp-toolbar');
    expect(toolbar).not.toBeNull();

    // Panel sits before markdown-body inside Box-body
    const boxBody = document.querySelector('.Box-body')!;
    const host = boxBody.querySelector('.grp-panel-host')!;
    const notes = boxBody.querySelector('.markdown-body')!;
    expect(host.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Best match is macOS dmg
    const recPrimary = document.querySelector('.grp-recommended .grp-rec-name');
    expect(recPrimary?.textContent).toBe('Alacritty-v0.17.0.dmg');

    // Native details-toggle hidden
    expect(document.querySelector('details-toggle')?.classList.contains('grp-hidden-native')).toBe(true);

    // Long notes collapsed with expand button
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(true);
    const toggleBtn = document.querySelector<HTMLButtonElement>('.grp-notes-toggle')!;
    expect(toggleBtn.textContent).toContain('Expand');
    toggleBtn.click();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(false);
    expect(toggleBtn.textContent).toContain('Collapse');

    expect(document.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(true);
    document.querySelector<HTMLButtonElement>('.grp-browse')!.click();
    expect(document.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(false);

    // Tab switching & search filtering
    const winTab = document.querySelector<HTMLButtonElement>('.grp-tab[data-tab="windows"]')!;
    winTab.click();
    const visibleRows = Array.from(document.querySelectorAll('.grp-asset-row .grp-asset-name')).map((el) => el.textContent);
    expect(visibleRows).toEqual(['Alacritty-v0.17.0-installer.msi']);

    const searchInput = document.querySelector<HTMLInputElement>('.grp-search-input')!;
    searchInput.value = 'AppImage';
    searchInput.dispatchEvent(new Event('input'));
    const filteredRows = Array.from(document.querySelectorAll('.grp-asset-row .grp-asset-name')).map((el) => el.textContent);
    expect(filteredRows).toEqual(['alacritty-linux-x86_64.AppImage']);

    // Switch to split layout
    ctrl.update(
      { ...settings, layout: 'split' },
      { os: 'macos', arch: 'arm64' },
      { os: 'macos', arch: 'arm64' }
    );
    expect(boxBody.classList.contains('grp-split-layout')).toBe(true);

    // Switch to native layout
    ctrl.update(
      { ...settings, layout: 'native' },
      { os: 'macos', arch: 'arm64' },
      { os: 'macos', arch: 'arm64' }
    );
    expect(boxBody.classList.contains('grp-split-layout')).toBe(false);
    expect(host.classList.contains('grp-hidden')).toBe(true);
    expect(document.querySelector('details-toggle')?.classList.contains('grp-hidden-native')).toBe(false);
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(false);
  });

  it('translates an open release in place and keeps the original tab for Escape', async () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController({ ...DEFAULT_SETTINGS, language: 'en' }, mac, mac);
    ctrl.mount();
    await flushPromises();
    const pageLanguage = document.documentElement.lang;
    const notes = document.querySelector<HTMLButtonElement>('.grp-notes-toggle')!;
    notes.click();
    const search = () => document.querySelector<HTMLInputElement>('.grp-search-input')!;
    search().focus();
    search().value = 'msi';
    search().dispatchEvent(new Event('input'));
    document.querySelector<HTMLButtonElement>('[data-tab=windows]')!.click();
    search().setSelectionRange(1, 2);
    const link = document.querySelector<HTMLAnchorElement>('.grp-download')!.href;

    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-CN' }, mac, mac);
    ctrl.mount(); // A subsequent mutation observer pass must be idempotent.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
    expect(document.querySelector('.grp-toolbar [data-layout=top]')?.textContent).toBe('置顶卡片');
    expect(document.querySelector('.grp-splitter')?.getAttribute('aria-label')).toBe('调整下载面板宽度');
    expect(document.documentElement.lang).toBe(pageLanguage);
    expect(notes.textContent).toBe('收起更新日志');
    expect(notes.getAttribute('aria-expanded')).toBe('true');
    expect(search().value).toBe('msi');
    expect(search().placeholder).toBe('搜索文件…');
    expect(document.activeElement).toBe(search());
    expect([search().selectionStart, search().selectionEnd]).toEqual([1, 2]);
    expect(document.querySelector<HTMLAnchorElement>('.grp-download')!.href).toBe(link);
    expect(document.querySelector('.grp-panel')?.getAttribute('lang')).toBe('zh-CN');
    expect(document.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(false);
    expect(document.querySelector('.grp-tab--active')?.getAttribute('data-tab')).toBe('windows');
    expect(document.querySelector('.grp-asset-row .grp-icon-btn')?.textContent).toBe('校验');
    expect(document.querySelector('.grp-browser [role=status]')?.textContent).toBe('1 个文件');

    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-TW' }, mac, mac);
    expect(notes.textContent).toBe('收合版本資訊');
    expect(search().getAttribute('aria-label')).toBe('篩選版本檔案');
    search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.grp-tab--active')?.getAttribute('data-tab')).toBe('macos');
    expect(document.querySelector('.grp-more-select [value=meta]')?.textContent).toBe('校驗檔和原始碼 (2)');
    expect(search().value).toBe('');
    search().value = '原始碼';
    search().dispatchEvent(new Event('input'));
    expect(document.querySelector('.grp-asset-name')?.textContent).toBe('原始碼 (zip)');
    expect(document.querySelector('.grp-asset-link')?.getAttribute('href')).toContain('/archive/refs/tags/v0.17.0.zip');
  });

  it('uses the new locale when an earlier request finishes after a language change', async () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-TW' }, mac, mac);
    await flushPromises();
    expect(document.querySelector('.grp-download')?.textContent).toBe('下載 macOS 版');
    expect(document.querySelector('.grp-count')?.textContent).toBe('3 個安裝檔');
    expect(document.querySelector('.grp-notes-toggle')?.textContent).toBe('展開版本資訊');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the notes control in view when collapsing a long changelog', async () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();
    const toggle = document.querySelector<HTMLButtonElement>('.grp-notes-toggle')!;
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    try {
      toggle.click();
      expect(scroll).not.toHaveBeenCalled();
      vi.spyOn(toggle, 'getBoundingClientRect')
        .mockReturnValueOnce({ top: 400 } as DOMRect)
        .mockReturnValueOnce({ top: -695 } as DOMRect);
      toggle.click();
      expect(scroll).toHaveBeenCalledWith({ top: -1095, behavior: 'instant' });
    } finally {
      scroll.mockRestore();
    }
  });

  it('falls back to showing native assets when expanded_assets fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => 'Server error',
      })
    );

    const ctrl = new ReleasePageController(
      { ...DEFAULT_SETTINGS },
      { os: 'macos', arch: 'arm64' },
      { os: 'macos', arch: 'arm64' }
    );
    ctrl.mount();
    await flushPromises();

    expect(document.querySelector('details-toggle')?.classList.contains('grp-hidden-native')).toBe(false);
    expect(document.querySelector('.grp-panel-host')?.classList.contains('grp-hidden')).toBe(true);
    expect(document.querySelector('.grp-notes-collapsed')).toBeNull();
    expect(document.querySelector('.grp-notes-toggle:not(.grp-hidden)')).toBeNull();
  });

  it('uses the current single-release tag even after native assets replace the fragment', async () => {
    setupSingleReleaseDOM('v2/rebuild', false);
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(MOCK_EXPANDED_HTML.replaceAll('v0.17.0', 'v2/rebuild'))
    );
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' }, { os: 'macos', arch: 'arm64' });
    ctrl.mount();
    await flushPromises();

    expect(fetch).toHaveBeenCalledWith('/alacritty/alacritty/releases/expanded_assets/v2/rebuild', expect.any(Object));
    expect(document.querySelector<HTMLAnchorElement>('.grp-download')?.pathname).toContain('/releases/download/v2/rebuild/');
    expect(document.querySelector('details-toggle')?.classList.contains('grp-hidden-native')).toBe(true);
  });

  it('does not treat links in release notes or another repository as list-page release headers', async () => {
    setupReleasesDOM();
    const body = document.querySelector('.markdown-body')!;
    body.innerHTML = '<a href="/other/tool/releases/tag/v99">Foreign tag</a><a href="/alacritty/alacritty/releases/tag/v1">Old tag</a>';
    // The native fragment is the one valid list-page source and remains authoritative.
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' }, { os: 'macos', arch: 'arm64' });
    ctrl.mount();
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith('/alacritty/alacritty/releases/expanded_assets/v0.17.0', expect.any(Object));
  });

  it('uses only the matching release header when a list item has no asset fragment yet', async () => {
    window.history.pushState({}, '', '/alacritty/alacritty/releases');
    document.body.innerHTML = `
      <section data-release-anchor="v2"><div class="Box"><div class="Box-body">
        <div><a href="/alacritty/alacritty/releases/tag/v2">Release v2</a></div>
        <div class="markdown-body"><a href="/alacritty/alacritty/releases/tag/v1">Old release</a><a href="/other/tool/releases/tag/v9">Foreign release</a></div>
      </div><div class="Box-footer"><details-toggle><details><summary>Assets</summary></details></details-toggle></div></div></section>`;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, { os: 'macos', arch: 'arm64' }, { os: 'macos', arch: 'arm64' });
    ctrl.mount();
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith('/alacritty/alacritty/releases/expanded_assets/v2', expect.any(Object));
  });

  it('leaves a list entry native if the only tags are foreign or inside the notes', async () => {
    document.querySelector('include-fragment')!.setAttribute(
      'data-deferred-src', 'https://example.org/alacritty/alacritty/releases/expanded_assets/unrelated'
    );
    document.querySelector('.Box-body a')!.setAttribute('href', '/other/tool/releases/tag/v1');
    document.querySelector('.markdown-body')!.innerHTML = '<a href="/alacritty/alacritty/releases/tag/v1">Old tag</a>';
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();
    expect(fetch).not.toHaveBeenCalled();
    ctrl.update({ ...DEFAULT_SETTINGS, language: 'zh-CN' }, mac, mac);
    // Without a panel there is nothing for a toolbar to control.
    expect(document.querySelector('.grp-panel-host, .grp-hidden-native, .grp-toolbar')).toBeNull();
  });

  it.each(['fragment', 'header'])('finds releases by their %s under another spelling of the repository', async (source) => {
    window.history.pushState({}, '', '/Alacritty/ALACRITTY/releases');
    const fragment = document.querySelector('include-fragment')!;
    document.querySelector('.Box-body a')!.setAttribute('href', '/alacritty/alacritty/releases/tag/V0.17.0-RC');
    fragment.setAttribute('data-deferred-src', '/alacritty/alacritty/releases/expanded_assets/V0.17.0-RC');
    if (source === 'header') fragment.remove();
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();
    // The request keeps the spelling GitHub uses, and the case of the tag.
    expect(fetch).toHaveBeenCalledWith('/alacritty/alacritty/releases/expanded_assets/V0.17.0-RC', expect.any(Object));
    expect(document.querySelectorAll('.grp-toolbar, .grp-panel')).toHaveLength(2);
  });

  it('removes the toolbar when GitHub replaces the releases with others it cannot read', async () => {
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
    for (const html of ['<div class="Box"><div class="Box-body"><h2>Unknown</h2></div></div>', '']) {
      setupReleasesDOM();
      ctrl.mount();
      expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
      document.querySelector('section')!.innerHTML = html;
      ctrl.mount();
      expect(document.querySelector('.grp-toolbar')).toBeNull();
    }
  });

  it('folds long notes when they appear, but never notes that grow while they may be read', () => {
    const notes = document.querySelector('.markdown-body')!;
    const height = (value: number) => Object.defineProperty(notes, 'scrollHeight', { value, configurable: true });
    const toggle = () => document.querySelector<HTMLButtonElement>('.grp-notes-toggle')!;
    const top = vi.spyOn(notes, 'getBoundingClientRect');

    height(180); // Its images have not loaded yet.
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    expect(toggle()).toBeNull();
    height(1200);
    top.mockReturnValue({ top: 200 } as DOMRect);
    ctrl.mount();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(false);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    toggle().click();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(true);
    ctrl.cleanup();

    // Further down the page nobody is reading yet.
    height(180);
    ctrl.mount();
    height(1200);
    top.mockReturnValue({ top: window.innerHeight + 50 } as DOMRect);
    ctrl.mount();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(true);
    ctrl.cleanup();

    // Turning the setting on is a request to fold what is there now.
    top.mockReturnValue({ top: 200 } as DOMRect);
    height(180);
    ctrl.mount();
    ctrl.update({ ...DEFAULT_SETTINGS, collapseLongNotes: false }, mac, mac);
    height(1200);
    ctrl.mount();
    expect(toggle()).toBeNull();
    ctrl.update(DEFAULT_SETTINGS, mac, mac);
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(true);
  });

  it('carries the search and open notes over to a release that GitHub draws again', async () => {
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    const search = () => document.querySelector<HTMLInputElement>('.grp-search-input')!;
    const notesOpen = () => document.querySelector('.grp-notes-toggle')?.getAttribute('aria-expanded');
    const redraw = async () => {
      setupReleasesDOM();
      ctrl.mount();
      await flushPromises();
    };
    ctrl.mount();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('.grp-notes-toggle')!.click();
    search().value = 'msi';
    search().dispatchEvent(new Event('input'));

    await redraw();
    expect([search().value, notesOpen()]).toEqual(['msi', 'true']);
    expect(document.querySelectorAll('.grp-asset-row')).toHaveLength(2);
    // The result belongs to the platform it was searched for, and to this visit.
    ctrl.update(DEFAULT_SETTINGS, mac, { os: 'windows', arch: 'x64' });
    await redraw();
    expect(search().value).toBe('');
    search().value = 'msi';
    search().dispatchEvent(new Event('input'));
    // Both also end while GitHub has taken the release away and not drawn it again yet.
    const takeAway = () => {
      document.body.replaceChildren();
      ctrl.mount();
    };
    takeAway();
    ctrl.update(DEFAULT_SETTINGS, mac, mac);
    await redraw();
    expect(search().value).toBe('');
    search().value = 'msi';
    search().dispatchEvent(new Event('input'));
    takeAway();
    ctrl.cleanup();
    await redraw();
    expect([search().value, notesOpen()]).toEqual(['', 'false']);
    ctrl.cleanup();

    // Notes that were shown in full are not folded by a redraw either.
    Object.defineProperty(document.querySelector('.markdown-body')!, 'scrollHeight', { value: 180, configurable: true });
    ctrl.mount();
    expect(notesOpen()).toBeUndefined();
    await redraw();
    expect(notesOpen()).toBe('true');
  });

  it('restores a copied page to its native state, also while the extension is off', async () => {
    const ctrl = new ReleasePageController({ ...DEFAULT_SETTINGS, layout: 'split' }, mac, mac);
    const native = document.body.innerHTML;
    ctrl.mount();
    await flushPromises();
    const copy = document.body.cloneNode(true) as HTMLElement;
    expect(copy.querySelector('.grp-split-layout .grp-panel')).not.toBeNull();
    ctrl.update({ ...DEFAULT_SETTINGS, enabled: false }, mac, mac);
    document.body.replaceWith(copy);
    ctrl.mount();
    expect(document.querySelector('[class*="grp-"]')).toBeNull();
    const plain = (html: string) => html.replace(/ (?:style|class)=""/g, '');
    expect(plain(document.body.innerHTML)).toBe(plain(native));
  });

  it('keeps a mounted release after GitHub has replaced the element it was found by', async () => {
    document.body.innerHTML = `<main><div class="Box"><div class="Box-body"><h1>v0.17.0</h1></div>
      <div class="Box-footer"><include-fragment src="/alacritty/alacritty/releases/expanded_assets/v0.17.0"></include-fragment></div>
    </div></main>`;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();
    const panel = document.querySelector('.grp-panel')!;
    document.querySelector('include-fragment')!.replaceWith(document.createElement('ul'));
    document.querySelector('.grp-toolbar')!.remove();
    // A dead copy inside the release goes, the working panel stays.
    document.querySelector('.Box')!.append(document.querySelector('.grp-panel-host')!.cloneNode(true));
    ctrl.mount();
    expect([...document.querySelectorAll('.grp-panel')]).toEqual([panel]);
    expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
    expect(document.querySelector('.Box')!.classList.contains('grp-box-enhanced')).toBe(true);
  });

  it('leaves the interface of another copy of the extension alone', async () => {
    const other = document.createElement('div');
    other.className = 'grp-toolbar';
    other.dataset.grpOwner = 'another-copy';
    document.querySelector('section')!.before(other);
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();
    ctrl.mount();
    expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(2);
    ctrl.cleanup();
    expect([...document.querySelectorAll('.grp-toolbar')]).toEqual([other]);
  });

  it('offers no commands for the files of a draft', async () => {
    document.head.innerHTML = '<meta name="octolytics-dimension-repository_nwo" content="alacritty/alacritty">' +
      '<meta name="octolytics-dimension-repository_public" content="true">';
    try {
      for (const [label, count] of [['Latest', 1], ['Draft', 0]] as const) {
        setupReleasesDOM();
        document.querySelector('.Box-body > div')!.insertAdjacentHTML('beforeend', `<span class="Label">${label}</span>`);
        const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, { os: 'linux', arch: 'x64' });
        ctrl.mount();
        await flushPromises();
        expect(document.querySelectorAll('.grp-recommended .grp-curl'), label).toHaveLength(count);
        ctrl.cleanup();
      }
    } finally {
      document.head.replaceChildren();
    }
  });

  it('restores native assets and full notes when a successful response has no assets', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<div>Sign in required</div>', { status: 200 })));
    const ctrl = new ReleasePageController(
      { ...DEFAULT_SETTINGS, layout: 'split', collapseLongNotes: true },
      { os: 'macos', arch: 'arm64' },
      { os: 'macos', arch: 'arm64' }
    );
    ctrl.mount();
    await flushPromises();

    const details = document.querySelector('details-toggle')!;
    const notes = document.querySelector('.markdown-body')!;
    expect(details.classList.contains('grp-hidden-native')).toBe(false);
    expect(document.querySelector('.grp-panel-host')?.classList.contains('grp-hidden')).toBe(true);
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(false);
    ctrl.update({ ...DEFAULT_SETTINGS, layout: 'top' }, { os: 'macos', arch: 'arm64' }, { os: 'macos', arch: 'arm64' });
    expect(details.classList.contains('grp-hidden-native')).toBe(false);
  });

  it('updates the file and copy action when returning to a rebuilt nightly in the same document', async () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    for (const build of ['100', '200']) {
      setupSingleReleaseDOM('nightly');
      const html = MOCK_EXPANDED_HTML.replaceAll('/download/v0.17.0/', '/download/nightly/')
        .replaceAll('Alacritty-v0.17.0.dmg', 'Alacritty-' + build + '.dmg')
        .replace('sha256:abc123', 'sha256:' + build);
      vi.mocked(fetch).mockResolvedValueOnce(new Response(html));
      ctrl.mount();
      await flushPromises();
      expect(document.querySelector<HTMLAnchorElement>('.grp-download')?.pathname)
        .toBe('/alacritty/alacritty/releases/download/nightly/Alacritty-' + build + '.dmg');
      expect(document.querySelector<HTMLButtonElement>('.grp-rec-controls .grp-icon-btn')?.title)
        .toContain('sha256:' + build);
      ctrl.cleanup();
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('separates supporting files from installers and leaves them searchable', async () => {
    const extra = '<li class="Box-row"><a href="/alacritty/alacritty/releases/download/v0.17.0/alacritty.1.gz">alacritty.1.gz</a></li>';
    vi.mocked(fetch).mockResolvedValueOnce(new Response(MOCK_EXPANDED_HTML.replace('</ul>', extra + '</ul>')));
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    await flushPromises();

    expect(document.querySelector('.grp-count')?.textContent).toBe('3 installable');
    expect(document.querySelector('.grp-meta-note')?.textContent).toContain('1 supporting file');
    expect(document.querySelector('[data-tab="meta"] .grp-tab-count')?.textContent).toBe('2');
    expect(document.querySelector('[data-tab="all"] .grp-tab-count')?.textContent).toBe('6');
    const search = document.querySelector<HTMLInputElement>('.grp-search-input')!;
    search.value = '.1.gz';
    search.dispatchEvent(new Event('input'));
    expect(document.querySelector('.grp-asset-link')?.getAttribute('href')).toMatch(/alacritty\.1\.gz$/);
    expect(document.querySelector('.grp-asset-row--recommended')).toBeNull();
  });

  it('reveals a keyboard-focused link that would be hidden below the notes fade', () => {
    const notes = document.querySelector<HTMLElement>('.markdown-body')!;
    notes.innerHTML = '<a href="#intro">Visible</a><a href="#details">Clipped</a>';
    const [visible, clipped] = Array.from(notes.querySelectorAll('a'));
    vi.spyOn(notes, 'getBoundingClientRect').mockReturnValue({ bottom: 520 } as DOMRect);
    vi.spyOn(visible, 'getBoundingClientRect').mockReturnValue({ bottom: 320 } as DOMRect);
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue({ bottom: 780 } as DOMRect);
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const ctrl = new ReleasePageController(DEFAULT_SETTINGS, mac, mac);
    ctrl.mount();
    visible.focus();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(true);
    clipped.focus();
    expect(notes.classList.contains('grp-notes-collapsed')).toBe(false);
    expect(document.querySelector('.grp-notes-toggle')?.getAttribute('aria-expanded')).toBe('true');
    ctrl.cleanup();
  });
});
