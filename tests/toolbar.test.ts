import { afterEach, describe, expect, it, vi } from 'vitest';
import { createToolbar, syncToolbar } from '../src/content/toolbar';
import { DEFAULT_SETTINGS } from '../src/types';
import { saveSettings } from '../src/core/storage';
import { getMessages } from '../src/core/i18n';

vi.mock('../src/core/storage', () => ({ saveSettings: vi.fn() }));

const mac = { os: 'macos', arch: 'arm64' } as const;
afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe('release toolbar', () => {
  it('renders the compact static brand icon', () => {
    const bar = createToolbar(mac, false);
    const icon = bar.querySelector<SVGElement>('.grp-brand svg')!;
    expect(icon.querySelector('.rp-parcel')).not.toBeNull();
    expect(icon.querySelector('.rp-eye')).toBeNull();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
  });

  it('selects a temporary platform without changing the global default', () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const bar = createToolbar(mac, false, getMessages('en'), apply);
    document.body.append(bar);
    syncToolbar(bar, DEFAULT_SETTINGS, mac);
    const select = (os: string) => bar.querySelector<HTMLButtonElement>('[data-os=' + os + '][aria-pressed]')!;
    expect(select('auto').getAttribute('aria-pressed')).toBe('true');
    const windows = bar.querySelector<HTMLButtonElement>('[data-os=windows][data-arch=x64]')!;
    windows.click();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledWith({ os: 'windows', arch: 'x64' });
    expect(document.activeElement).toBe(bar.querySelector('.grp-platform-toggle'));
    syncToolbar(bar, { ...DEFAULT_SETTINGS, osOverride: 'windows', archOverride: 'x64' }, { os: 'windows', arch: 'x64' });
    expect(windows.getAttribute('aria-pressed')).toBe('true');
    expect(bar.querySelector('.grp-platform-toggle')?.textContent).toBe('Windows · x64');
    select('auto').click();
    expect(apply).toHaveBeenLastCalledWith('auto');
    const target = { os: 'windows', arch: 'x64' } as const;
    syncToolbar(bar, DEFAULT_SETTINGS, target, getMessages('en'),
      { repo: 'org/app', source: 'temporary', pinned: mac, target, automatic: false });
    expect(bar.querySelector('.grp-platform-toggle')?.textContent).toContain('Temp');
    expect(bar.querySelector('.grp-reset')?.textContent).toBe('Back to pinned');
    bar.querySelector<HTMLButtonElement>('.grp-pin')!.click();
    expect(apply).toHaveBeenLastCalledWith('pin');
    syncToolbar(bar, DEFAULT_SETTINGS, target, getMessages('en'),
      { repo: 'org/app', source: 'pinned', pinned: target, target, automatic: false });
    expect(bar.querySelector('.grp-pin')?.hasAttribute('hidden')).toBe(true);
    bar.querySelector<HTMLButtonElement>('.grp-reset')!.click();
    expect(apply).toHaveBeenLastCalledWith('reset');
    expect(saveSettings).not.toHaveBeenCalled();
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

  it('takes back a preference that could not be saved', async () => {
    const bar = createToolbar(mac, false);
    document.body.append(bar);
    syncToolbar(bar, DEFAULT_SETTINGS, mac);
    vi.mocked(saveSettings).mockRejectedValue(new Error('Extension context invalidated.'));
    const inputs = [...bar.querySelectorAll<HTMLInputElement>('.grp-settings-menu input')];
    const before = inputs.map((input) => input.checked);
    for (const input of inputs) input.click();
    bar.querySelector<HTMLButtonElement>('[data-layout=native]')!.click();
    expect(inputs.map((input) => input.checked)).toEqual(before.map((checked) => !checked));
    await new Promise((resolve) => setTimeout(resolve, 0)); // An unhandled rejection would fail this run.
    expect(inputs.map((input) => input.checked)).toEqual(before);
    for (const input of [...inputs, ...inputs]) input.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(inputs.map((input) => input.checked)).toEqual(before);
    vi.mocked(saveSettings).mockReset();
  });

  it('reports a failed platform change in the open menu and clears the report on the next choice', async () => {
    const apply = vi.fn().mockRejectedValueOnce(new Error('quota')).mockResolvedValue(undefined);
    const m = getMessages('en');
    const bar = createToolbar(mac, false, m, apply);
    document.body.append(bar);
    const hint = bar.querySelector('.grp-scope-hint')!;
    const menu = bar.querySelector<HTMLElement>('.grp-platform-menu')!;
    let whenOpened: string | null = null;
    menu.hidePopover = vi.fn();
    menu.showPopover = vi.fn(() => { whenOpened = hint.textContent; });
    expect(hint.textContent).toBe(m.scopeHint);

    bar.querySelector<HTMLButtonElement>('.grp-pin')!.click();
    await vi.waitFor(() => expect(hint.textContent).toBe(m.pinFailed));
    // A live region only speaks up when its text changes while it is shown.
    expect(whenOpened).toBe(m.scopeHint);
    bar.querySelector<HTMLButtonElement>('.grp-pin')!.click();
    expect(hint.textContent).toBe(m.scopeHint);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hint.textContent).toBe(m.scopeHint);
    expect(menu.showPopover).toHaveBeenCalledTimes(1);
  });

  it('uses the shared matrix for every platform choice', () => {
    const bar = createToolbar(mac, false);
    expect(bar.querySelectorAll('.grp-platform-option[data-os=macos]')).toHaveLength(2);
    expect(bar.querySelectorAll('.grp-platform-option[data-os=windows]')).toHaveLength(3);
    expect(bar.querySelectorAll('.grp-platform-option[data-os=linux]')).toHaveLength(4);
    expect(bar.querySelectorAll('.grp-platform-option[data-os=android]')).toHaveLength(4);
    expect(bar.querySelectorAll('.grp-platform-option[data-os=ios]')).toHaveLength(1);
  });

  it('shows the detected compatible architecture for an explicit OS with Auto architecture', () => {
    const bar = createToolbar(mac, false);
    syncToolbar(bar, { ...DEFAULT_SETTINGS, osOverride: 'macos', archOverride: 'auto' }, mac);
    expect(bar.querySelector('[data-os=macos][data-arch=arm64]')?.getAttribute('aria-pressed')).toBe('true');
    expect(bar.querySelectorAll('[aria-pressed=true][data-os=macos]')).toHaveLength(1);
  });

  it('uses translated labels and accessible names when a locale is selected', () => {
    const bar = createToolbar(mac, false, getMessages('zh-CN'));
    document.body.append(bar);
    syncToolbar(bar, { ...DEFAULT_SETTINGS, language: 'zh-CN' }, mac);

    expect(bar.lang).toBe('zh-CN');
    expect(bar.querySelector('[data-layout=top]')?.textContent).toContain('置顶卡片');
    expect(bar.querySelector('[data-layout=split]')?.textContent).toContain('分栏');
    expect(bar.querySelector('.grp-platform-toggle')?.getAttribute('aria-label')).toBe('目标平台：macOS · Apple Silicon');
    expect(bar.querySelector('.grp-options')?.getAttribute('aria-label')).toBe('Release Pick 设置');
  });
});
