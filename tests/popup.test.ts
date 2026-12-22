/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import popupHtml from '../src/popup/popup.html?raw';
import { DEFAULT_SETTINGS, type Settings } from '../src/types';

const mocks = vi.hoisted(() => ({
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
  detectUserPlatform: vi.fn(),
  tabsQuery: vi.fn(),
  tabsSendMessage: vi.fn(),
}));

vi.mock('../src/core/storage', () => ({
  loadSettings: mocks.loadSettings,
  saveSettings: mocks.saveSettings,
}));

vi.mock('../src/core/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/core/platform')>()),
  detectUserPlatform: mocks.detectUserPlatform,
}));

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('popup platform selection', () => {
  let settings: Settings;
  let platformState: {
    repo: string;
    source: 'temporary' | 'pinned' | 'global';
    target: { os: 'macos' | 'windows' | 'linux'; arch: 'arm64' | 'x64' };
    pinned?: { os: 'macos' | 'windows' | 'linux'; arch: 'arm64' | 'x64' };
  };

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    const popup = new DOMParser().parseFromString(popupHtml, 'text/html');
    document.body.replaceChildren(...popup.body.children);
    settings = { ...DEFAULT_SETTINGS, osOverride: 'android', archOverride: 'armv7' };
    mocks.loadSettings.mockImplementation(async () => settings);
    mocks.saveSettings.mockImplementation(async (partial: Partial<Settings>) => {
      settings = { ...settings, ...partial };
      return settings;
    });
    mocks.detectUserPlatform.mockResolvedValue({ os: 'macos', arch: 'arm64' });
    platformState = {
      repo: 'owner/repo',
      source: 'global',
      target: { os: 'macos', arch: 'arm64' },
    };
    mocks.tabsQuery.mockImplementation((_query, callback) => callback([{ id: 42 }]));
    mocks.tabsSendMessage.mockImplementation((_tabId, _message, callback) => callback(platformState));
    vi.stubGlobal('chrome', {
      i18n: { getUILanguage: () => 'en' },
      runtime: {},
      tabs: {
        query: mocks.tabsQuery,
        sendMessage: mocks.tabsSendMessage,
      },
    });
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it('uses the generated 48 px brand icon without exposing decorative text', () => {
    const icon = document.querySelector<HTMLImageElement>('.brand-icon')!;
    expect(icon.getAttribute('src')).toBe('./icons/icon48.png');
    expect(icon.width).toBe(24);
    expect(icon.height).toBe(24);
    expect(icon.alt).toBe('');
  });

  it('changes Android armv7 to macOS with an Auto architecture in one saved setting', async () => {
    await import('../src/popup/popup');
    await settle();
    const os = document.querySelector<HTMLSelectElement>('#os-select')!;
    const arch = document.querySelector<HTMLSelectElement>('#arch-select')!;
    expect(arch.value).toBe('armv7');

    os.value = 'macos';
    os.dispatchEvent(new Event('change'));
    await settle();

    expect(mocks.saveSettings).toHaveBeenCalledWith({ osOverride: 'macos', archOverride: 'auto' });
    expect(arch.value).toBe('auto');
    expect(Array.from(arch.options, (option) => option.value)).toEqual(['auto', 'arm64', 'x64']);
  });

  it('keeps a compatible manual selection when changing OS and clears it on Auto', async () => {
    await import('../src/popup/popup');
    await settle();
    const os = document.querySelector<HTMLSelectElement>('#os-select')!;
    const arch = document.querySelector<HTMLSelectElement>('#arch-select')!;
    os.value = 'linux';
    os.dispatchEvent(new Event('change'));
    await settle();
    expect(arch.value).toBe('armv7');
    expect(mocks.saveSettings).toHaveBeenLastCalledWith({ osOverride: 'linux', archOverride: 'armv7' });

    os.value = 'auto';
    os.dispatchEvent(new Event('change'));
    await settle();
    expect(arch.value).toBe('auto');
    expect(mocks.saveSettings).toHaveBeenLastCalledWith({ osOverride: 'auto', archOverride: 'auto' });
  });

  it('uses detected-system architecture choices while Auto OS is selected', async () => {
    settings = { ...DEFAULT_SETTINGS };
    await import('../src/popup/popup');
    await settle();
    const arch = document.querySelector<HTMLSelectElement>('#arch-select')!;
    expect(arch.disabled).toBe(false);
    expect(Array.from(arch.options, (option) => option.value)).toEqual(['auto', 'arm64', 'x64']);

    arch.value = 'x64';
    arch.dispatchEvent(new Event('change'));
    await settle();
    expect(mocks.saveSettings).toHaveBeenCalledWith({ archOverride: 'x64' });
  });

  it('updates visible text and document language as soon as the language changes', async () => {
    await import('../src/popup/popup');
    await settle();
    const language = document.querySelector<HTMLSelectElement>('#language-select')!;
    language.value = 'zh-CN';
    language.dispatchEvent(new Event('change'));
    await settle();

    expect(mocks.saveSettings).toHaveBeenLastCalledWith({ language: 'zh-CN' });
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(document.querySelector('#layout-label')?.textContent).toBe('默认布局');
    expect(document.querySelector('[data-layout=top]')?.textContent).toBe('置顶卡片');
    expect(document.querySelector('#language-label')?.textContent).toBe('语言');
    expect(document.querySelector('#detected-platform')?.textContent).toBe('当前系统：macOS · Apple Silicon (arm64)');
    expect(document.querySelector('#enabled-toggle')?.getAttribute('aria-label')).toBe('启用 Release Pick for GitHub');
    expect(document.querySelector('#arch-select option')?.textContent).toBe('自动');
    for (const el of document.querySelectorAll('[data-i18n]')) expect(el.textContent?.trim()).toBeTruthy();
  });

  it('keeps the language selector available while the extension is disabled', async () => {
    settings = { ...DEFAULT_SETTINGS, enabled: false };
    await import('../src/popup/popup');
    await settle();
    const language = document.querySelector<HTMLSelectElement>('#language-select')!;
    expect(language.closest('#controls-body')).toBeNull();
    expect(language.disabled).toBe(false);
    expect(document.getElementById('controls-body')?.inert).toBe(true);

    language.value = 'zh-TW';
    language.dispatchEvent(new Event('change'));
    await settle();
    expect(mocks.saveSettings).toHaveBeenLastCalledWith({ language: 'zh-TW' });
    expect(document.querySelector('#layout-label')?.textContent).toBe('預設版面');
    document.querySelector<HTMLInputElement>('#enabled-toggle')!.click();
    await settle();
    expect(document.getElementById('controls-body')?.inert).toBe(false);
  });

  it('shows a temporary repository platform and restores its pinned platform', async () => {
    platformState = {
      repo: 'owner/repo',
      source: 'temporary',
      target: { os: 'linux', arch: 'x64' },
      pinned: { os: 'windows', arch: 'x64' },
    };
    mocks.tabsSendMessage.mockImplementation((_tabId, message, callback) => {
      if ((message as { type: string }).type === 'grp:reset') {
        platformState = { ...platformState, source: 'pinned', target: platformState.pinned! };
      }
      callback(platformState);
    });

    await import('../src/popup/popup');
    await settle();
    await settle();

    const notice = document.getElementById('repo-platform')!;
    const action = document.getElementById('repo-platform-action') as HTMLButtonElement;
    expect(notice.hidden).toBe(false);
    expect(document.getElementById('repo-platform-status')?.textContent).toContain('Linux · x64');
    action.focus();
    action.click();
    action.click(); // A second click while the page answers must not undo the pinned platform as well.
    await settle();
    expect(mocks.tabsSendMessage).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(action);
    expect(document.getElementById('platform-announcement')?.textContent).toBe('');

    expect(mocks.tabsSendMessage).toHaveBeenLastCalledWith(42, {
      type: 'grp:reset', repo: 'owner/repo', source: 'temporary',
    }, expect.any(Function));
    expect(document.getElementById('repo-platform-status')?.textContent).toContain('Windows · x64');

    // In a slower double click, the page has already answered.
    action.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    await settle();
    expect(mocks.tabsSendMessage).toHaveBeenCalledTimes(2);
  });

  it('keeps the repository platform notice while changing language and hides it without a page reply', async () => {
    platformState = {
      repo: 'owner/repo',
      source: 'pinned',
      target: { os: 'windows', arch: 'x64' },
    };
    await import('../src/popup/popup');
    await settle();
    await settle();
    const language = document.querySelector<HTMLSelectElement>('#language-select')!;
    language.value = 'zh-CN';
    language.dispatchEvent(new Event('change'));
    await settle();
    expect(document.getElementById('repo-platform')?.hidden).toBe(false);
    expect(document.getElementById('repo-platform-status')?.textContent).toContain('Windows · x64');

    platformState = { repo: 'owner/repo', source: 'global', target: { os: 'macos', arch: 'arm64' } };
    const action = document.querySelector<HTMLButtonElement>('#repo-platform-action')!;
    action.focus();
    action.click();
    await settle();
    expect(document.getElementById('repo-platform')?.hidden).toBe(true);
    // The focused button is gone, so the popup moves on and says what applies now.
    expect(document.activeElement).toBe(document.getElementById('os-select'));
    const announcement = document.getElementById('platform-announcement')!;
    expect(announcement.closest('[hidden]')).toBeNull();
    expect(announcement.getAttribute('role')).toBe('status');
    expect(announcement.textContent).toBe('目标平台：macOS · Apple Silicon (arm64)');
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(language.value).toBe('zh-CN');

    // A new default can change the platform again.
    const os = document.querySelector<HTMLSelectElement>('#os-select')!;
    os.value = 'windows';
    os.dispatchEvent(new Event('change'));
    await settle();
    expect(announcement.textContent).toBe('');

    vi.resetModules();
    document.body.replaceChildren(...new DOMParser().parseFromString(popupHtml, 'text/html').body.children);
    mocks.tabsSendMessage.mockImplementation((_tabId, _message, callback) => callback(undefined));
    await import('../src/popup/popup');
    await settle();
    await settle();
    expect(document.getElementById('repo-platform')?.hidden).toBe(true);
  });
});
