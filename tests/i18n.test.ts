import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages, resolveLocale } from '../src/core/i18n';
import { formatPlatformLabel } from '../src/core/platform';
import { loadSettings, onSettingsChanged } from '../src/core/storage';
import { DEFAULT_SETTINGS } from '../src/types';

afterEach(() => vi.unstubAllGlobals());

describe('extension language', () => {
  it.each([
    ['en-GB', 'en'], ['ja-JP', 'en'], ['', 'en'], ['not a language', 'en'],
    ['zh', 'zh-CN'], ['zh_CN', 'zh-CN'], ['zh-SG', 'zh-CN'], ['zh-Hans-HK', 'zh-CN'],
    ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-MO', 'zh-TW'], ['zh-Hant-CN', 'zh-TW'],
  ])('maps %s to %s', (tag, locale) => {
    expect(resolveLocale(tag)).toBe(locale);
  });

  it('prefers an explicit selection to Chrome UI language, then falls back to navigator', () => {
    vi.stubGlobal('navigator', { language: 'zh-SG' });
    expect(getMessages().lang).toBe('zh-CN');
    vi.stubGlobal('chrome', { i18n: { getUILanguage: () => 'zh-HK' } });
    expect(getMessages('auto').lang).toBe('zh-TW');
    expect(getMessages('en').lang).toBe('en');
    expect(getMessages('zh-CN').lang).toBe('zh-CN');
    expect(formatPlatformLabel({ os: 'other', arch: 'universal' }, getMessages())).toBe('其他 · 通用');
  });

  it('handles English singular and plural counts independently of Chinese classifiers', () => {
    const en = getMessages('en');
    expect(en.files(0)).toBe('0 files');
    expect(en.files(1)).toBe('1 file');
    expect(en.supporting(2)).toBe('2 supporting files');
    expect(en.viewInstallers(1)).toBe('View 1 installable asset →');
    expect(en.checksums(1)).toBe('1 checksum or source file');
    expect(getMessages('zh-TW').files(2)).toBe('2 個檔案');
    expect(getMessages('zh-CN').files(1)).toBe('1 个文件');
  });

  it('defaults old profiles to auto and notifies existing pages on synced language changes', async () => {
    const profile: Record<string, unknown> = { layout: 'split' };
    const addListener = vi.fn();
    const removeListener = vi.fn();
    vi.stubGlobal('chrome', { storage: {
      sync: { get: (_defaults: unknown, cb: (items: unknown) => void) => cb(profile) },
      onChanged: { addListener, removeListener },
    } });
    expect(await loadSettings()).toEqual({ ...DEFAULT_SETTINGS, layout: 'split', language: 'auto' });
    const listener = vi.fn();
    const dispose = onSettingsChanged(listener);
    const change = addListener.mock.calls[0][0];
    profile.language = 'zh-TW';
    change({ language: { newValue: profile.language } }, 'local');
    change({ language: { newValue: profile.language } }, 'sync');
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
    expect(listener).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, layout: 'split', language: 'zh-TW' });
    dispose();
    expect(removeListener).toHaveBeenCalledWith(change);
  });
});
