import { afterEach, describe, expect, it, vi } from 'vitest';
import { createToolbar, syncToolbar } from '../src/content/toolbar';
import { DEFAULT_SETTINGS } from '../src/types';
import { saveSettings } from '../src/core/storage';

vi.mock('../src/core/storage', () => ({ saveSettings: vi.fn() }));

const mac = { os: 'macos', arch: 'arm64' } as const;
afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe('release toolbar', () => {
  it('saves both platform fields together and can restore automatic detection', () => {
    const bar = createToolbar(mac, false);
    document.body.append(bar);
    syncToolbar(bar, DEFAULT_SETTINGS, mac);
    const select = (os: string) => bar.querySelector<HTMLButtonElement>('[data-os=' + os + '][aria-pressed]')!;
    expect(select('auto').getAttribute('aria-pressed')).toBe('true');
    const windows = bar.querySelector<HTMLButtonElement>('[data-os=windows][data-arch=x64]')!;
    windows.click();
    expect(saveSettings).toHaveBeenCalledTimes(1);
    expect(saveSettings).toHaveBeenCalledWith({ osOverride: 'windows', archOverride: 'x64' });
    expect(document.activeElement).toBe(bar.querySelector('.grp-platform-toggle'));
    syncToolbar(bar, { ...DEFAULT_SETTINGS, osOverride: 'windows', archOverride: 'x64' }, { os: 'windows', arch: 'x64' });
    expect(windows.getAttribute('aria-pressed')).toBe('true');
    expect(bar.querySelector('.grp-platform-toggle')?.textContent).toBe('Windows · x64');
    select('auto').click();
    expect(saveSettings).toHaveBeenLastCalledWith({ osOverride: 'auto', archOverride: 'auto' });
  });

  it('reflects layout and preferences from storage and limits note folding to lists', () => {
    const bar = createToolbar(mac, false);
    document.body.append(bar);
    syncToolbar(bar, { ...DEFAULT_SETTINGS, layout: 'split', repoSidebarQuickPick: false }, mac);
    expect(bar.querySelector('[data-layout=split]')?.getAttribute('aria-pressed')).toBe('true');
    const quickPick = bar.querySelector<HTMLInputElement>('[data-grp-control=repoSidebarQuickPick]')!;
    expect(quickPick.checked).toBe(false);
    quickPick.click();
    expect(saveSettings).toHaveBeenCalledWith({ repoSidebarQuickPick: true });
    bar.querySelector<HTMLButtonElement>('[data-layout=native]')!.click();
    expect(saveSettings).toHaveBeenLastCalledWith({ layout: 'native' });
    expect(bar.querySelector('[data-grp-control=collapseLongNotes]')).not.toBeNull();
    expect(createToolbar(mac, true).querySelector('[data-grp-control=collapseLongNotes]')).toBeNull();
  });
});
