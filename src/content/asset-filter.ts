import { el } from './dom';
import type { ClassifiedAsset, GroupKey, OrganizedAssets } from '../types';
import { fileLabel } from './asset-labels';
import { getMessages } from '../core/i18n';
import { getOsLabel } from '../core/platform';
import { ICONS, getOsIcon } from './icons';

type Tab = GroupKey | 'all';

// Owned by the release entry so changing languages keeps the search and Esc behavior.
export interface AssetFilterState {
  activeTab: Tab;
  pinned?: GroupKey;
  restoreTab?: Tab;
  query?: string;
}

export function createAssetFilter(
  organized: OrganizedAssets,
  state: AssetFilterState,
  onChange: (tab: Tab, items: ClassifiedAsset[], query: string) => void,
  m = getMessages()
): { search: HTMLElement; tabs: HTMLElement } {
  const sources: Array<{ key: Tab; label: string; items: ClassifiedAsset[] }> = [
    ...organized.groups.map((group) => ({
      ...group, label: group.key === 'meta' ? m.meta : getOsLabel(group.key, m),
    })),
    { key: 'all', label: m.all, items: organized.all },
  ];
  if (!sources.some((s) => s.key === state.activeTab)) state.activeTab = 'all';
  // Last selected platform tab; stays visible next to "All" on narrow layouts.
  state.pinned ??= state.activeTab !== 'all' ? state.activeTab : organized.groups[0]?.key;

  const search = el('div', 'grp-search-wrap');
  const searchIcon = el('span', 'grp-search-icon');
  searchIcon.innerHTML = ICONS.search;
  const input = el('input', 'grp-search-input');
  input.type = 'search';
  input.value = state.query ?? '';
  input.placeholder = m.search;
  input.setAttribute('aria-label', m.filterAssets);
  search.append(searchIcon, input);

  const root = el('div', 'grp-tabs-bar');
  const list = el('div', 'grp-tabs');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', m.platforms);

  const more = el('div', 'grp-more');
  const moreLabel = el('span', 'grp-more-label', m.more);
  moreLabel.setAttribute('aria-hidden', 'true');
  const moreSelect = el('select', 'grp-more-select');
  moreSelect.setAttribute('aria-label', m.morePlatforms);
  const placeholder = el('option', undefined, m.more);
  placeholder.value = '';
  placeholder.disabled = true;
  placeholder.hidden = true;
  moreSelect.append(placeholder);
  const chevron = el('span', 'grp-more-chevron');
  chevron.innerHTML = ICONS.chevronDown;
  more.append(moreLabel, moreSelect, chevron);
  root.append(list, more);

  const entries = sources.map((source) => {
    const btn = el('button', 'grp-tab');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.tab = source.key;
    if (source.key !== 'all') btn.innerHTML = `<span class="grp-tab-icon">${getOsIcon(source.key)}</span>`;
    const count = el('span', 'grp-tab-count');
    btn.append(el('span', 'grp-tab-label', source.label), count);
    btn.addEventListener('click', () => choose(source.key));
    list.append(btn);

    let option: HTMLOptionElement | undefined;
    if (source.key !== 'all') {
      option = el('option');
      option.value = source.key;
      moreSelect.append(option);
    }
    return { ...source, btn, count, option };
  });

  function update(): void {
    const { activeTab: active, pinned } = state;
    const query = input.value.trim();
    const needle = query.toLowerCase();
    // A distro package often omits "linux" from its filename. An exact group
    // name should find it in both the group and the combined results.
    const group = needle && sources.find((s) => s.key !== 'all' && s.label.toLowerCase() === needle);
    const groupItems = group ? new Set(group.items) : null;
    let current: ClassifiedAsset[] = [];
    for (const entry of entries) {
      const items = needle ? entry.items.filter((a) =>
        groupItems?.has(a) || a.name.toLowerCase().includes(needle) ||
        (a.isSource && fileLabel(a, m).toLowerCase().includes(needle))
      ) : entry.items;
      const selected = entry.key === active;
      if (selected) current = items;
      entry.count.textContent = String(items.length);
      if (entry.option) entry.option.textContent = `${entry.label} (${items.length})`;
      entry.btn.classList.toggle('grp-tab--active', selected);
      entry.btn.classList.toggle('grp-tab--pinned', entry.key === pinned);
      entry.btn.setAttribute('aria-selected', String(selected));
      entry.btn.tabIndex = selected ? 0 : -1;
    }
    moreSelect.value = active === 'all' ? '' : active;
    onChange(active, current, query);
  }

  function choose(tab: Tab): void {
    state.activeTab = tab;
    if (tab !== 'all') state.pinned = tab;
    update();
  }

  function setQuery(value: string): void {
    const previous = state.query?.trim();
    state.query = value;
    const query = value.trim();
    if (!previous && query) {
      state.restoreTab = state.activeTab;
      choose('all');
    } else if (previous && !query) {
      choose(state.restoreTab ?? 'all');
    } else {
      update();
    }
  }

  function clearOnEscape(event: KeyboardEvent): boolean {
    if (event.key !== 'Escape' || !input.value) return false;
    event.preventDefault();
    input.value = '';
    setQuery('');
    return true;
  }

  input.addEventListener('input', () => setQuery(input.value));
  input.addEventListener('keydown', clearOnEscape);

  moreSelect.addEventListener('change', () => {
    const entry = entries.find((e) => e.key === moreSelect.value);
    if (entry) choose(entry.key);
  });

  list.addEventListener('keydown', (event) => {
    const index = entries.findIndex((e) => e.btn === event.target);
    if (index < 0) return;
    const n = entries.length;
    const steps: Record<string, number | undefined> = {
      ArrowRight: index + 1, ArrowLeft: index - 1 + n, Home: 0, End: n - 1,
    };
    const step = steps[event.key];
    const entry = step === undefined ? undefined : entries[step % n];
    if (entry) {
      event.preventDefault();
      choose(entry.key);
    } else if (!clearOnEscape(event)) {
      return;
    }
    entries.find((e) => e.key === state.activeTab)?.btn.focus();
  });

  update();
  return { search, tabs: root };
}
