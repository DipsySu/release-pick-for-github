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
});
