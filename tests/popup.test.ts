/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import popupHtml from '../src/popup/popup.html?raw';
import { DEFAULT_SETTINGS, type Settings } from '../src/types';

const mocks = vi.hoisted(() => ({
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
  detectUserPlatform: vi.fn(),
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
  });

  afterEach(() => {
    document.body.replaceChildren();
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
    expect(document.querySelector('#detected-platform')?.textContent).toBe('已检测到：macOS · Apple Silicon (arm64)');
    expect(document.querySelector('#enabled-toggle')?.getAttribute('aria-label')).toBe('启用 GitHub Release Pick');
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
    expect(document.querySelector('#layout-label')?.textContent).toBe('預設版面配置');
    document.querySelector<HTMLInputElement>('#enabled-toggle')!.click();
    await settle();
    expect(document.getElementById('controls-body')?.inert).toBe(false);
  });
});
