// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { organizeAssets } from '../src/core/classifier';
import { createAssetFilter } from '../src/content/asset-filter';
import type { AssetItem, ClassifiedAsset, GroupKey } from '../src/types';

type Tab = GroupKey | 'all';

const assets: AssetItem[] = [
  'app-1.2.0-arm64.dmg',
  'app-1.2.0-x64.dmg',
  'app-setup-1.2.0-x64.exe',
  'app-1.2.0-x86_64.AppImage',
  'app_1.2.0_amd64.deb',
  'checksums.txt',
].map((name) => ({ name, href: `https://example.com/${name}`, size: '1 MB' }));

const organized = organizeAssets(assets, { os: 'macos', arch: 'arm64' });

const groupItems = (tab: Tab): ClassifiedAsset[] =>
  tab === 'all' ? organized.all : organized.groups.find((g) => g.key === tab)?.items ?? [];
const matching = (tab: Tab, query: string) =>
  groupItems(tab).filter((a) => a.name.toLowerCase().includes(query.toLowerCase()));
const labels: Record<GroupKey, string> = {
  macos: 'macOS', windows: 'Windows', linux: 'Linux', android: 'Android', ios: 'iOS',
  meta: 'Checksums & Source', other: 'Other',
};

function mount(initial: Tab) {
  const calls: Array<{ tab: Tab; items: ClassifiedAsset[]; query: string }> = [];
  const ui = createAssetFilter(organized, { activeTab: initial }, (tab, items, query) => {
    calls.push({ tab, items, query });
  });
  document.body.append(ui.search, ui.tabs);

  const input = ui.search.querySelector<HTMLInputElement>('.grp-search-input')!;
  const select = ui.tabs.querySelector<HTMLSelectElement>('.grp-more-select')!;
  const tab = (key: Tab) => ui.tabs.querySelector<HTMLButtonElement>(`.grp-tab[data-tab="${key}"]`)!;
  const order = Array.from(ui.tabs.querySelectorAll<HTMLButtonElement>('.grp-tab'), (b) => b.dataset.tab as Tab);
  const count = (key: Tab) => tab(key).querySelector('.grp-tab-count')?.textContent;
  const activeTab = () => ui.tabs.querySelector<HTMLElement>('.grp-tab--active')?.dataset.tab;
  const pinnedTabs = () => Array.from(ui.tabs.querySelectorAll<HTMLElement>('.grp-tab--pinned'), (b) => b.dataset.tab);
  const type = (value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const press = (target: HTMLElement, key: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const last = () => calls[calls.length - 1]!;
  return { ui, calls, input, select, tab, order, count, activeTab, pinnedTabs, type, press, last };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('createAssetFilter', () => {
  it('renders search and tabs markup and reports the initial state synchronously', () => {
    expect(organized.groups.map((g) => g.key)).toEqual(expect.arrayContaining(['macos', 'windows']));
    const m = mount('macos');

    expect(m.calls).toEqual([{ tab: 'macos', items: groupItems('macos'), query: '' }]);
    expect(m.ui.search.classList.contains('grp-search-wrap')).toBe(true);
    expect(m.ui.search.querySelector('.grp-search-icon')).not.toBeNull();
    expect(m.input.type).toBe('search');
    expect(m.ui.tabs.querySelector('.grp-tabs')?.getAttribute('role')).toBe('tablist');
    expect(m.order).toEqual([...organized.groups.map((g) => g.key), 'all']);
    expect(m.activeTab()).toBe('macos');
    expect(m.tab('macos').getAttribute('aria-selected')).toBe('true');
    expect(m.tab('all').getAttribute('aria-selected')).toBe('false');
    expect(m.count('all')).toBe(String(organized.all.length));
    expect(m.count('macos')).toBe(String(groupItems('macos').length));
  });

  it('searches across All, filters platform tabs within matches, and restores the prior tab', () => {
    const m = mount('macos');

    m.type('x64');
    expect(m.last()).toEqual({ tab: 'all', items: matching('all', 'x64'), query: 'x64' });
    for (const key of m.order) expect(m.count(key)).toBe(String(matching(key, 'x64').length));

    m.tab('windows').click();
    expect(m.last()).toEqual({ tab: 'windows', items: matching('windows', 'x64'), query: 'x64' });

    m.type('no-such-asset');
    expect(m.last()).toEqual({ tab: 'windows', items: [], query: 'no-such-asset' });
    for (const key of m.order) expect(m.count(key)).toBe('0');
    expect(m.select.querySelector('option[value="windows"]')?.textContent).toBe(`${labels.windows} (0)`);

    m.type('');
    expect(m.last()).toEqual({ tab: 'macos', items: groupItems('macos'), query: '' });
    expect(m.count('all')).toBe(String(organized.all.length));
  });

  it('clears the search with Escape from the input or the tabs', () => {
    const m = mount('windows');

    m.type('dmg');
    expect(m.activeTab()).toBe('all');
    m.press(m.input, 'Escape');
    expect(m.input.value).toBe('');
    expect(m.last()).toEqual({ tab: 'windows', items: groupItems('windows'), query: '' });

    m.type('dmg');
    m.tab('all').focus();
    m.press(m.tab('all'), 'Escape');
    expect(m.input.value).toBe('');
    expect(m.activeTab()).toBe('windows');
    expect(document.activeElement).toBe(m.tab('windows'));
  });

  it('finds every file in an exact platform group even if the filename omits its OS', () => {
    const m = mount('windows');
    m.type(' LinUX ');
    expect(m.activeTab()).toBe('all');
    expect(m.last().items.map((item) => item.name).sort()).toEqual(['app-1.2.0-x86_64.AppImage', 'app_1.2.0_amd64.deb']);
    expect(m.count('linux')).toBe('2');
    expect(m.count('all')).toBe('2');
    m.type('linu');
    expect(m.last().items).toEqual([]);
    m.press(m.input, 'Escape');
    expect(m.activeTab()).toBe('windows');
  });

  it('supports roving focus with arrows, Home and End', () => {
    const m = mount('macos');
    const first = m.order[0]!;
    const next = m.order[m.order.indexOf('macos') + 1]!;

    m.tab('macos').focus();
    m.press(m.tab('macos'), 'ArrowRight');
    expect(m.activeTab()).toBe(next);
    expect(m.last().tab).toBe(next);
    expect(document.activeElement).toBe(m.tab(next));
    expect(m.order.map((k) => m.tab(k).tabIndex)).toEqual(m.order.map((k) => (k === next ? 0 : -1)));

    m.press(m.tab(next), 'End');
    expect(m.activeTab()).toBe('all');
    expect(document.activeElement).toBe(m.tab('all'));

    m.press(m.tab('all'), 'ArrowRight');
    expect(m.activeTab()).toBe(first);

    m.press(m.tab(first), 'ArrowLeft');
    expect(m.activeTab()).toBe('all');

    m.press(m.tab('all'), 'Home');
    expect(m.activeTab()).toBe(first);
    expect(document.activeElement).toBe(m.tab(first));
  });

  it('offers a More select with counts that selects and pins tabs', () => {
    const m = mount('macos');
    const options = Array.from(m.select.options).filter((o) => o.value);

    expect(m.ui.tabs.querySelector('.grp-more .grp-more-label')?.textContent).toBe('More');
    expect(m.ui.tabs.querySelector('.grp-more .grp-more-chevron svg')).not.toBeNull();
    expect(options.map((o) => o.value)).toEqual(organized.groups.map((g) => g.key));
    expect(options.map((o) => o.textContent)).toEqual(organized.groups.map((g) => `${labels[g.key]} (${g.items.length})`));
    expect(m.select.value).toBe('macos');
    expect(m.pinnedTabs()).toEqual(['macos']);

    m.tab('all').click();
    expect(m.pinnedTabs()).toEqual(['macos']);
    expect(m.select.value).toBe('');

    m.select.value = 'windows';
    m.select.dispatchEvent(new Event('change'));
    expect(m.last()).toEqual({ tab: 'windows', items: groupItems('windows'), query: '' });
    expect(m.pinnedTabs()).toEqual(['windows']);

    m.tab('all').click();
    expect(m.pinnedTabs()).toEqual(['windows']);
  });

  it('pins the first platform when starting on All', () => {
    const m = mount('all');
    const firstPlatform = organized.groups.find((g) => g.key !== 'meta')?.key;

    expect(m.calls).toEqual([{ tab: 'all', items: organized.all, query: '' }]);
    expect(m.pinnedTabs()).toEqual([firstPlatform]);
    expect(m.select.value).toBe('');
  });
});
