/// <reference types="vite/client" />
import { renderSVG } from 'uqr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import english from '../site/index.html?raw';
import chinese from '../site/zh/index.html?raw';
import readmeEn from '../README.md?raw';
import readmeZh from '../README.zh-CN.md?raw';
import brand from '../site/icon.svg?raw';
import peek from '../site/peek.svg?raw';
import releaseWorkflow from '../.github/workflows/release.yml?raw';
import packageJson from '../package.json';
import { fillPage, files, repo, tag } from '../site/content';
import { organizeAssets } from '../src/core/classifier';
import { createDownloadCommand } from '../src/core/download-command';
import { getMessages } from '../src/core/i18n';

const parse = (html: string) => new DOMParser().parseFromString(fillPage(html, brand + peek), 'text/html');
const store = 'https://chromewebstore.google.com/detail/release-pick-for-github/lfnincdjmciffdhhnpbmkeidibnhohch';
const project = `https://github.com/DipsySu/${packageJson.name}`;
const zip = `${project}/releases/latest/download/${releaseWorkflow.match(/release\/(\S+\.zip)$/m)![1]}`;
const pages = [
  { language: 'en', html: english, folder: '/' },
  { language: 'zh-CN', html: chinese, folder: '/zh/' },
] as const;
const licenses = {
  code: 'https://github.com/DipsySu/release-pick-for-github/blob/main/LICENSE',
  documentation: 'https://creativecommons.org/licenses/by/4.0/',
  trademarks: 'https://github.com/DipsySu/release-pick-for-github/blob/main/TRADEMARKS.md',
} as const;
const texts = (root: ParentNode, selector: string) => [...root.querySelectorAll(selector)].map((node) => node.textContent!.trim());

describe('website content', () => {
  it('has the same structure in both languages', () => {
    const outline = (html: string) => [...parse(html).body.querySelectorAll('*')].map((node) =>
      [node.tagName, node.id, node.getAttribute('class')].filter(Boolean).join('.'));
    // Two headings are split into phrases only where a language needs it.
    const withoutPhrases = (html: string) => outline(html.replace(/<(h[12])>.*<\/\1>/g, '<$1></$1>'));
    expect(withoutPhrases(chinese)).toEqual(withoutPhrases(english));
  });

  it.each(pages)('fills the $language page with the files of the demo release', ({ language, html }) => {
    const page = parse(html);
    expect(page.documentElement.lang).toBe(language);
    expect(page.documentElement.innerHTML).not.toContain('fill:');
    expect(texts(page, '.wall li')).toEqual(files.map((file) => file.name));
    expect(page.querySelector('h1')!.textContent).toContain(`${files.length} `);
    expect(page.querySelector('.demo-title')!.textContent).toBe(`LocalSend ${tag}`);
    expect(page.querySelector('.legend')!.textContent).toContain(`LocalSend ${tag.slice(1)}`);
    expect(texts(page, '.states small').filter(Boolean)).toEqual([getMessages(language).temporary]);
    expect(page.querySelector('.try b:last-child')!.textContent).toBe(getMessages(language).browse);
    expect(page.querySelector('.split b')!.textContent).toBe(getMessages(language).native);
  });

  it.each(pages)('keeps the $language favicon static and exposes both interactive icons as buttons', ({ html }) => {
    const page = parse(html);
    expect(page.querySelector('link[rel=icon]')?.getAttribute('href')).toMatch(/\/icon\.svg$/);
    for (const place of ['.brand', '.inspection']) {
      const button = page.querySelector(`${place} button.specimen[type=button]`)!;
      expect(button.getAttribute('aria-label')).toBeTruthy();
      expect(button.querySelector('svg .rp-parcel')).not.toBeNull();
      expect(button.querySelector('.rp-peek .rp-lid')).not.toBeNull();
      expect(button.querySelector('.rp-peek .rp-eye')).not.toBeNull();
    }
  });

  it.each([
    ['en', english, 'Still scrolling for the download?', '../docs/screenshots/compare-before.png', '../docs/screenshots/compare-after-en.png'],
    ['zh-CN', chinese, '还在往下翻，找下载按钮？', '../../docs/screenshots/compare-before.png', '../../docs/screenshots/compare-after-zh.png'],
  ] as const)('uses localized, responsive comparison screenshots (%s)',
    (_language, html, heading, before, after) => {
      const comparison = parse(html).querySelector<HTMLElement>('.compare')!;
      expect(comparison.querySelector('h2')?.textContent?.trim()).toBe(heading);
      expect(comparison.innerHTML).not.toMatch(/incognito|无痕/i);
      expect(comparison.querySelector('figcaption')?.textContent).toContain(tag);
      const pictures = comparison.querySelectorAll('picture');
      expect(pictures).toHaveLength(2);
      for (const [index, picture] of pictures.entries()) {
        const image = picture.querySelector('img')!;
        const src = index === 0 ? before : after;
        expect(image.getAttribute('src')).toBe(src);
        expect(image.alt).toBeTruthy();
        expect(image.width).toBe(1920);
        expect(image.height).toBe(960);
        const source = picture.querySelector('source')!;
        expect(source.media).toBe('(max-width: 700px)');
        expect(source.srcset).toBe(src.replace('.png', '-mobile.png'));
        expect(source.getAttribute('width')).toBe('720');
        expect(source.getAttribute('height')).toBe('992');
      }
    });

  it.each([
    ['en', readmeEn],
    ['zh', readmeZh],
  ])('links the %s README button and install steps to the store, with the release ZIP as a fallback', (lang, readme) => {
    const button = parse(readme).querySelector(`a[href="${store}"] img`);
    expect(button?.getAttribute('src')).toBe(`docs/install-chrome-${lang}.svg`);
    expect(button?.getAttribute('alt')).toContain('Chrome');
    expect(readme).toContain(`](${store})`);
    expect(readme).toContain(`href="${zip}"`);
    expect(parse(readme).querySelector('details')?.textContent).toContain(`](${zip})`);
  });

  // Developer mode and manual updates only apply to the unpacked ZIP.
  it.each([
    ['en', english, 'Add to Chrome', ['Developer mode', 'Load unpacked', 'Reload']],
    ['zh-CN', chinese, '添加至 Chrome', ['开发者模式', '加载未打包的扩展程序', '重新加载']],
  ] as const)('offers the store first and keeps the ZIP instructions separate (%s)', (_, html, label, names) => {
    const page = parse(html);
    for (const selector of ['.actions', '.install']) {
      const link = page.querySelector(`${selector} a.button`)!;
      expect(link.getAttribute('href')).toBe(store);
      expect(link.textContent).toBe(label);
      expect(link.closest('details')).toBeNull();
    }
    const manual = page.querySelector('.install details')!;
    expect(manual.hasAttribute('open')).toBe(false);
    expect(page.querySelector('.actions a[href="#zip"]')).not.toBeNull();
    expect(manual.querySelector('#zip')?.getAttribute('href')).toBe(zip);
    expect(texts(manual, 'b')).toEqual(names);
  });

  it('shows the files that the extension picks for the other devices', () => {
    const pick = (os: 'android' | 'linux' | 'windows', arch: 'arm64' | 'x64') => organizeAssets(files, { os, arch }).recommended[0];
    const picks = [pick('android', 'arm64'), pick('linux', 'x64'), pick('windows', 'x64')];
    for (const { html } of pages) {
      const page = parse(html);
      expect(texts(page, '.device .file')).toEqual(picks.map((file) => file.name));
      expect(page.querySelector('.command')!.textContent).toBe(createDownloadCommand(picks[1].href, picks[1].name, picks[1].digest));
      expect(texts(page, '.command .whole')).toContain('--output'); // Not "--" at the end of a line and "output" on the next.
      // Nobody can read a QR code, so compare it with the one for the file above it.
      const code = parse(renderSVG(picks[0].href, { border: 4, ecc: 'M', pixelSize: 1 })).body.innerHTML;
      expect(page.querySelector('.qr')!.innerHTML).toBe(code);
    }
  });

  it.each(pages)('links from the $language page only to approved addresses', ({ html, folder }) => {
    const page = parse(html);
    const site = `https://dipsysu.github.io/${packageJson.name}`;
    const links = [...page.querySelectorAll<HTMLAnchorElement>('body a')].map((link) => link.getAttribute('href')!);
    for (const link of links) {
      if (link.startsWith('#')) expect(page.querySelector(link), link).not.toBeNull();
      else if (link.startsWith('.')) expect(link).toBe(folder === '/' ? './zh/' : '../');
      else expect(link === store || link === `https://github.com/${repo}/releases` || link === project || link.startsWith(`${project}/`) || link === licenses.documentation, link).toBe(true);
    }
    expect(links.filter((link) => link.endsWith('.zip'))).toEqual([zip]);
    expect(page.querySelector('link[rel=canonical]')!.getAttribute('href')).toBe(site + folder);
    expect(page.querySelector('meta[property="og:url"]')!.getAttribute('content')).toBe(site + folder);
    expect([...page.querySelectorAll('link[hreflang]')].map((link) => link.getAttribute('href')))
      .toEqual([`${site}/`, `${site}/zh/`, `${site}/`]);
    // Nothing on the page may come from another server.
    for (const node of page.querySelectorAll('[src], link[rel=stylesheet], link[rel=icon]')) {
      expect(node.getAttribute('src') ?? node.getAttribute('href')).toMatch(/^\.\.?\//);
    }
  });

  it.each([
    ['en', english, ['MPL-2.0', 'CC BY 4.0', 'brand use policy']],
    ['zh-CN', chinese, ['MPL-2.0', 'CC BY 4.0', '品牌使用规范']],
  ] as const)('shows the licensing links in the %s footer', (language, html, labels) => {
    const footer = parse(html).querySelector('footer')!;
    expect(texts(footer, '.licensing a')).toEqual(labels);
    expect([...footer.querySelectorAll('.licensing a')].map((link) => link.getAttribute('href'))).toEqual([
      licenses.code,
      licenses.documentation,
      licenses.trademarks + (language === 'zh-CN' ? '#品牌使用规范' : ''),
    ]);
  });

  it('refuses to build a page with an unknown part, icon or file', () => {
    expect(() => fillPage('<!-- fill:toString -->')).toThrow('Cannot fill "toString"');
    expect(() => fillPage('<!-- fill:icon constructor -->')).toThrow('no icon named "constructor"');
    expect(() => fillPage('<!-- fill:qr missing.apk -->')).toThrow('no file named "missing.apk"');
    // The download command only accepts release files, not GitHub's source archives.
    expect(() => fillPage('<!-- fill:command Source code (zip) -->')).toThrow('no command for "Source code (zip)"');
    expect(fillPage('<!-- An ordinary comment -->')).toBe('<!-- An ordinary comment -->');
  });
});

describe('website demo', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const marked = (fate: string) => texts(document, `.wall [data-fate=${fate}]`);

  async function open(html: string, device: { userAgent: string; platform?: string; architecture?: string; bitness?: string }) {
    document.documentElement.lang = html === english ? 'en' : 'zh-CN';
    document.body.replaceChildren(...parse(html).body.children);
    vi.stubGlobal('navigator', {
      userAgent: device.userAgent, platform: '', clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      ...(device.platform ? { userAgentData: { getHighEntropyValues: async () => device } } : {}),
    });
    await import('../site/main');
    await vi.waitFor(() => expect($('.grp-panel')).not.toBeNull());
  }
  const windows = { userAgent: 'Windows NT 10.0; Win64; x64', platform: 'Windows', architecture: 'x86', bitness: '64' };
  const choose = async (os: string, arch: string) => {
    $(`.grp-platform-option[data-os=${os}][data-arch=${arch}]`).click();
    await settle();
  };

  function mockScreen() {
    const query = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', () => query);
    return (matches: boolean) => {
      query.matches = matches;
      query.dispatchEvent(new Event('change'));
    };
  }

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('chrome', undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('briefly opens one package on tap, restarts on a second tap and closes on blur', async () => {
    await open(english, windows);
    expect(document.querySelector('.grp-toolbar .rp-peek')).toBeNull();
    const box = $('.inspection .specimen');
    vi.useFakeTimers();
    try {
      box.click();
      expect(box.classList.contains('peeking')).toBe(true);
      expect($('.brand .specimen').classList.contains('peeking')).toBe(false);
      vi.advanceTimersByTime(1000);
      box.click();
      vi.advanceTimersByTime(1000);
      expect(box.classList.contains('peeking')).toBe(true);
      vi.advanceTimersByTime(800);
      expect(box.classList.contains('peeking')).toBe(false);
      box.focus();
      box.click();
      box.blur();
      expect(box.classList.contains('peeking')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('compares native and enhanced releases with keyboard controls and a mobile tap', async () => {
    const resize = mockScreen();
    await open(english, windows);
    const comparison = $('.compare');
    const range = $<HTMLInputElement>('.compare-range');
    const before = $('.compare-before');
    const after = $('.compare-after');
    const reset = $('.compare-reset');
    const toggle = $('.compare-toggle');
    const percentage = () => comparison.style.getPropertyValue('--before');

    expect(range).toMatchObject({ min: '0', max: '100', value: '40' });
    expect(percentage()).toBe('40%');
    expect(before.getAttribute('aria-pressed')).toBe('false');
    expect(after.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBeTruthy();

    range.value = '67';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(percentage()).toBe('67%');
    expect(range.getAttribute('aria-valuetext')).toContain('67');

    before.click();
    expect(percentage()).toBe('100%');
    expect(before.getAttribute('aria-pressed')).toBe('true');
    expect(after.getAttribute('aria-pressed')).toBe('false');
    after.click();
    expect(percentage()).toBe('0%');
    reset.click();
    expect(percentage()).toBe('40%');

    range.value = '58';
    range.dispatchEvent(new Event('input'));
    resize(true);
    expect(percentage()).toBe('0%');
    toggle.click();
    expect(percentage()).toBe('100%');
    expect(before.getAttribute('aria-pressed')).toBe('true');
    toggle.click();
    expect(percentage()).toBe('0%');
    before.click();
    resize(false);
    expect(percentage()).toBe('58%');
    resize(true);
    expect(percentage()).toBe('100%');
    after.click();
    expect(percentage()).toBe('0%');
  });

  it('marks the file for the visitor and follows the platform menu', async () => {
    await open(english, windows);
    const installer = `LocalSend-${tag.slice(1)}-windows-x86-64.exe`;
    expect(marked('pick')).toEqual([installer]);
    expect($('.grp-rec-name').textContent).toBe(installer);
    expect(marked('close')).toHaveLength(4);
    expect($('#legend-pick').textContent).toContain(`For Windows · x64: ${installer}`);
    expect($('#legend-pick').hidden).toBe(false);
    expect($('#legend-none').hidden).toBe(true);

    await choose('linux', 'arm64');
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}-linux-arm-64.deb`]);
    expect($('.grp-platform-toggle').textContent).toContain('Temp');
    expect(document.querySelectorAll('.grp-panel')).toHaveLength(1);
    await choose('linux', 'x64'); // The same system with another processor.
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}-linux-x86-64.AppImage`]);
    expect($('.grp-rec-name').textContent).toBe(marked('pick')[0]);

    await choose('windows', 'x86');
    expect(marked('pick')).toEqual([]);
    expect($('#legend-pick').hidden).toBe(true);
    expect($('#legend-none').hidden).toBe(false);
    expect($('#legend-none').textContent).toBe('Nothing for Windows · x86');
  });

  it('pins and unpins a platform without the storage of an extension', async () => {
    await open(chinese, windows);
    await choose('linux', 'x64');
    expect($('.grp-platform-toggle').textContent).toContain('临时');
    $('.grp-pin').click();
    await settle();
    expect($('.grp-platform-toggle').dataset.source).toBe('pinned');
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}-linux-x86-64.AppImage`]);
    $('.grp-reset').click();
    await settle();
    expect($('.grp-platform-toggle').dataset.source).toBe('global');
    expect($('#legend-pick').textContent).toContain('适合 Windows · x64');
  });

  it('keeps the open list and the search when a platform is pinned', async () => {
    await open(english, windows);
    await choose('linux', 'x64');
    $('.grp-browse').click();
    const search = $<HTMLInputElement>('.grp-search-input');
    search.value = 'deb';
    search.dispatchEvent(new Event('input'));
    $('.grp-pin').click();
    await settle();
    expect($('.grp-platform-toggle').dataset.source).toBe('pinned');
    expect($('.grp-browse').getAttribute('aria-expanded')).toBe('true');
    expect($<HTMLInputElement>('.grp-search-input').value).toBe('deb');
  });

  it('keeps following the platform menu after the browser has translated the page', async () => {
    await open(english, windows);
    const names = [...document.querySelectorAll('.wall li')];
    names.find((item) => item.textContent === 'Source code (zip)')!.innerHTML = '<font>Quellcode (zip)</font>';
    await choose('linux', 'arm64');
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}-linux-arm-64.deb`]);
    expect($('#legend-file').textContent).toBe(`LocalSend-${tag.slice(1)}-linux-arm-64.deb`);
  });

  it('explains a download instead of starting it', async () => {
    await open(english, windows);
    const press = (type: string, button: number, target: Element) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const message = $('#demo-clicked');
    const show = message.scrollIntoView = vi.fn();
    const download = $('.grp-download').firstElementChild!;
    expect(press('auxclick', 2, download)).toBe(false); // A right click only opens the menu of the browser.
    expect(message.textContent).toBe('');
    expect(press('click', 0, download)).toBe(true);
    expect(message.textContent).toBe(`This is only a demo. On GitHub, the link downloads LocalSend-${tag.slice(1)}-windows-x86-64.exe.`);
    expect(show).toHaveBeenCalledWith({ block: 'nearest' });
    // The middle button opens a link without a click event. The address of a source archive does not contain its name.
    $('.grp-browse').click();
    $('.grp-tab[data-tab=all]').click();
    const source = [...document.querySelectorAll('.demo a')].find((link) => link.getAttribute('href')!.endsWith('.zip') && link.getAttribute('href')!.includes('/archive/'))!;
    expect(press('auxclick', 1, source)).toBe(true);
    expect(message.textContent).toBe('This is only a demo. On GitHub, the link downloads Source code (zip).');
  });

  it('copies the extensions address in the manual installation instructions', async () => {
    await open(english, windows);
    $('.install summary').click();
    expect($<HTMLDetailsElement>('.install details').open).toBe(true);
    $('#copy-address button').click();
    await vi.waitFor(() => expect($('#copy-address [role=status]').textContent).toBe('Copied'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('chrome://extensions');
  });

  it.each([
    ['an iPhone', { userAgent: 'iPhone; CPU iPhone OS 18_0 like Mac OS X' }],
    ['an unknown system', { userAgent: 'Mystery' }],
  ])('shows the example for a Mac on %s', async (_name, device) => {
    await open(english, device);
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}.dmg`]);
    expect($('.grp-platform-toggle').textContent).toBe('macOS · Apple Silicon');
  });

  it('expects a 64-bit ARM processor in an Android phone, because Chrome does not name it', async () => {
    await open(english, { userAgent: 'Linux; Android 10; K', platform: 'Android', architecture: '', bitness: '' });
    expect(marked('pick')).toEqual([`LocalSend-${tag.slice(1)}-android-arm64v8.apk`]);
  });

  it('offers a QR code for Android and a command for Linux, but no layouts or settings', async () => {
    await open(english, windows);
    expect(document.querySelector('.grp-toolbar-right')).toBeNull();
    await choose('android', 'arm64');
    expect($('.grp-rec-controls .grp-qr')).not.toBeNull();
    await choose('linux', 'x64');
    expect($('.grp-rec-controls .grp-qr')).toBeNull();
    expect($('.grp-rec-controls .grp-curl').getAttribute('aria-label')).toBe(
      getMessages('en').copyCheckedCommand(`LocalSend-${tag.slice(1)}-linux-x86-64.AppImage`)
    );
  });
});
