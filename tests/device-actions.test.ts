import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderReleasePanel } from '../src/content/release-card';
import { organizeAssets } from '../src/core/classifier';
import { getMessages } from '../src/core/i18n';
import type { AssetItem } from '../src/types';

const target = { os: 'macos', arch: 'arm64' } as const;
const base = '/org/app/releases/download/v1/';
const writeText = vi.fn();
const file = (name: string, href = base + encodeURIComponent(name)): AssetItem => ({ name, href, size: '2 MB' });
const apk = file('app arm64.apk');
const linux = file('app-linux-arm64.tar.gz');
function panel(items: AssetItem[]) {
  const element = renderReleasePanel({
    organized: organizeAssets(items, target), target,
    browserState: { activeTab: 'all', expanded: true }, messages: getMessages('zh-TW'),
  });
  document.body.append(element);
  return element;
}

beforeEach(() => {
  history.replaceState({}, '', '/Org/App/releases/tag/v1');
  document.head.innerHTML = '<meta name="octolytics-dimension-repository_nwo" content="org/app">' +
    '<meta name="octolytics-dimension-repository_public" content="true">';
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  vi.stubGlobal('CSS', { supports: () => true });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  document.head.replaceChildren();
});

describe('cross-device actions', () => {
  it('offers one action only on Linux package and Android APK rows, without changing the Mac pick', () => {
    const el = panel([linux, apk, ...['tool.dmg', 'linux.tar.gz.sig', 'app.apk.sha256', 'app.aab',
      'app.ipa', 'tool.exe', 'tool-linux.AppImage.zsync', 'tool-alpine.apk'].map(n => file(n))]);
    expect(el.querySelector('.grp-rec-name')?.textContent).toBe('tool.dmg');
    expect(el.querySelector('.grp-recommended :is(.grp-curl, .grp-qr)')).toBeNull();
    expect(el.querySelectorAll('.grp-qr')).toHaveLength(1);
    expect(el.querySelector('.grp-qr')?.closest<HTMLElement>('.grp-asset-row')?.dataset.filename).toBe('app arm64.apk');
    expect(el.querySelector('.grp-curl')?.closest<HTMLElement>('.grp-asset-row')?.dataset.filename).toBe(linux.name);
    expect(el.querySelector('.grp-asset-row[data-filename$="zsync"] .grp-curl')).toBeNull();
  });

  it('draws a local QR on demand and copies only the absolute GitHub asset URL', async () => {
    const el = panel([apk]);
    const trigger = el.querySelector<HTMLButtonElement>('.grp-qr')!;
    const menu = el.querySelector<HTMLElement>('.grp-qr-menu')!;
    expect(trigger.title).toContain('掃碼下載');
    expect(menu.querySelector('svg path[fill=black]')).toBeNull();
    menu.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu.querySelector('.grp-qr-code svg path')?.getAttribute('d')?.length).toBeGreaterThan(300);
    expect(menu.querySelector('img')).toBeNull();
    menu.querySelector('button')!.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('https://github.com' + apk.href);
    menu.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'closed' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps a menu inside a narrow window where the browser cannot anchor it to its button', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    vi.stubGlobal('innerWidth', 390);
    const menu = panel([apk]).querySelector<HTMLElement>('.grp-qr-menu')!;
    document.querySelector('.grp-qr')!.getBoundingClientRect = () => new DOMRect(300, 100, 32, 32);
    menu.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open' }));
    expect(menu.style.left).toBe('52px'); // Its right edge is 330 px further, within the window.
    expect(menu.style.top).toBe('137px');
  });

  it('copies a command for exactly the selected result, with optional integrity verification', async () => {
    const digest = 'f'.repeat(64);
    const el = panel([linux, { ...file('tool-linux-x64.deb'), digest: 'sha256:' + digest }]);
    const btn = el.querySelector<HTMLButtonElement>('[data-filename$=".deb"] .grp-curl')!;
    expect(btn.title).toContain('SHA-256');
    btn.click();
    await Promise.resolve();
    const cmd = writeText.mock.calls[0][0];
    expect(cmd).toContain('https://github.com' + base + 'tool-linux-x64.deb');
    expect(cmd).toContain(digest);
    expect(cmd).toContain('sha256sum');
    expect(el.querySelector('.grp-copy-status')?.textContent).toContain('驗證');
    el.querySelector<HTMLButtonElement>('[data-filename$=".gz"] .grp-curl')!.click();
    expect(writeText.mock.calls[1][0]).not.toContain('sha256sum');
  });

  it.each(['false', '', 'unknown'])('hides both actions when public metadata is %s', value => {
    document.head.querySelector<HTMLMetaElement>('meta[name$="_public"]')!.content = value;
    expect(panel([apk, linux]).querySelector('.grp-qr, .grp-curl')).toBeNull();
  });

  it('offers no draft files to other devices', () => {
    const untagged = '/org/app/releases/download/untagged-0a1b2c3d4e5f60718293/';
    expect(panel([file('app.apk', untagged + 'app.apk'), file('app-linux.deb', untagged + 'app-linux.deb')])
      .querySelector('.grp-qr, .grp-curl')).toBeNull();
    // Only GitHub's own placeholder is excluded, not a tag that a publisher named alike.
    expect(panel([file('app.apk', '/org/app/releases/download/untagged-build/app.apk')]).querySelector('.grp-qr')).not.toBeNull();
    const draft = (value: boolean) => renderReleasePanel({
      organized: organizeAssets([apk, linux], target), target, draft: value,
      browserState: { activeTab: 'all', expanded: true }, messages: getMessages('en'),
    }).querySelectorAll('.grp-qr, .grp-curl').length;
    expect([draft(false), draft(true)]).toEqual([2, 0]);
  });

  it('excludes stale Turbo metadata, cross-repo URLs, signed links and filename mismatches', () => {
    expect(panel([
      file('one.apk', 'https://example.org' + base + 'one.apk'),
      file('two.apk', '/another/app/releases/download/v1/two.apk'),
      file('three.apk', base + 'three.apk?signature=abc'),
      file('four.apk', base + 'other.apk'),
      file('five.apk', base + '%GG.apk'),
      file('six-\u202ekpa.apk'),
      file('seven-\u009b.apk'),
    ]).querySelector('.grp-qr')).toBeNull();
    history.replaceState({}, '', '/someone/app/releases');
    expect(panel([file('linux.deb', '/someone/app/releases/download/v1/linux.deb')]).querySelector('.grp-curl')).toBeNull();
  });

  it('keeps the card controls on one row and hides their text only while the download would wrap', async () => {
    const observers: { fit: ResizeObserverCallback; targets: Element[] }[] = [];
    vi.stubGlobal('ResizeObserver', class {
      private record: { fit: ResizeObserverCallback; targets: Element[] };
      constructor(fit: ResizeObserverCallback) {
        this.record = { fit, targets: [] };
        observers.push(this.record);
      }
      observe(target: Element) { this.record.targets.push(target); }
      unobserve() {}
      disconnect() {}
    });
    const digest = 'sha256:' + 'a'.repeat(64);
    const card = (items: AssetItem[], os: 'linux' | 'android') => {
      const pick = { os, arch: 'arm64' } as const;
      const element = renderReleasePanel({
        organized: organizeAssets(items, pick), target: pick,
        browserState: { activeTab: os, expanded: false }, messages: getMessages('en'),
      });
      document.body.append(element);
      return element.querySelector<HTMLElement>('.grp-rec-controls')!;
    };
    const rows = [card([{ ...linux, digest }, apk], 'linux'), card([{ ...apk, digest }, linux], 'android')];
    expect(observers.map(({ targets }) => targets))
      .toEqual(rows.map((row) => [row.parentElement!.querySelector(':scope > .grp-rec-sizer')]));

    // Emulate the card's width. A row can wrap only while measured with every
    // label shown: a second line makes it 38px tall, more than one rounding
    // pixel over its 36px items, while a row that fits may still be 37px.
    let narrow = true;
    let reads = 0;
    for (const row of rows) {
      Object.defineProperty(row, 'offsetHeight', {
        configurable: true,
        get: () => {
          reads++;
          if (!row.classList.contains('grp-measuring') || row.classList.contains('grp-compact')) return 36;
          // A failed copy's label is wider than the one it replaces.
          return narrow || row.querySelector(':scope > .grp-copy-failed') ? 38 : 37;
        },
      });
      row.querySelectorAll(':scope > :is(.grp-icon-btn, .grp-primary-action)')
        .forEach((item) => Object.defineProperty(item, 'offsetHeight', { configurable: true, value: 36 }));
    }
    const resize = () => observers.forEach(({ fit }) => fit([], {} as ResizeObserver));
    const state = () => rows.map((row) => [...row.classList].filter((name) => name !== 'grp-rec-controls').sort().join(' '));

    resize();
    expect(state()).toEqual(['grp-compact grp-fit', 'grp-compact grp-fit']);
    resize();
    expect(state()).toEqual(['grp-compact grp-fit', 'grp-compact grp-fit']);
    narrow = false;
    resize();
    expect(state()).toEqual(['grp-fit', 'grp-fit']);

    // Copy feedback never refits the row, even when its text would no longer fit.
    const measured = reads;
    writeText.mockRejectedValueOnce(new Error('Denied'));
    rows[0].querySelector<HTMLButtonElement>(':scope > .grp-icon-btn:not(.grp-curl)')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(rows[0].querySelector(':scope > .grp-copy-failed')).not.toBeNull();
    expect(state()).toEqual(['grp-fit', 'grp-fit']);
    expect(reads).toBe(measured);

    // A removed card is left alone, and desktop picks keep their layout.
    rows[1].closest('.grp-panel')!.remove();
    narrow = true;
    resize();
    expect(state()).toEqual(['grp-compact grp-fit', 'grp-fit']);
    expect(panel([file('tool.dmg'), linux]).querySelector('.grp-rec-sizer, .grp-fit')).toBeNull();
  });

  it('exposes curl or QR directly on the recommended hero card when Linux or Android is targeted', () => {
    const linuxTarget = { os: 'linux', arch: 'arm64' } as const;
    const linuxPanel = renderReleasePanel({
      organized: organizeAssets([linux, apk], linuxTarget),
      target: linuxTarget,
      browserState: { activeTab: 'linux', expanded: false },
      messages: getMessages('zh-CN'),
    });
    expect(linuxPanel.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(true);
    expect(linuxPanel.querySelector('.grp-recommended .grp-curl')).not.toBeNull();
    expect(linuxPanel.querySelector('.grp-recommended .grp-qr')).toBeNull();

    const androidTarget = { os: 'android', arch: 'arm64' } as const;
    const androidPanel = renderReleasePanel({
      organized: organizeAssets([linux, apk], androidTarget),
      target: androidTarget,
      browserState: { activeTab: 'android', expanded: false },
      messages: getMessages('zh-CN'),
    });
    expect(androidPanel.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(true);
    expect(androidPanel.querySelector('.grp-recommended .grp-qr')).not.toBeNull();
    expect(androidPanel.querySelector('.grp-recommended .grp-curl')).toBeNull();
  });
});
