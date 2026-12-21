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
});
