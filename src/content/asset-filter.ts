import { el } from './dom';
import type { ClassifiedAsset, GroupKey, OrganizedAssets } from '../types';
import { ICONS, getOsIcon } from './icons';

type Tab = GroupKey | 'all';

export function createAssetFilter(
  organized: OrganizedAssets,
  initialTab: Tab,
  onChange: (tab: Tab, items: ClassifiedAsset[], query: string) => void
): { search: HTMLElement; tabs: HTMLElement } {
  const sources: Array<{ key: Tab; label: string; items: ClassifiedAsset[] }> = [
    ...organized.groups,
    { key: 'all', label: 'All', items: organized.all },
  ];
  let active: Tab = sources.some((s) => s.key === initialTab) ? initialTab : 'all';
  // Last selected platform tab; stays visible next to "All" on narrow layouts.
  let pinned: GroupKey | undefined =
    active !== 'all' ? active : (organized.groups.find((g) => g.key !== 'meta') ?? organized.groups[0])?.key;
  let restoreTab = active;
  let query = '';

  const search = el('div', 'grp-search-wrap');
  const searchIcon = el('span', 'grp-search-icon');
  searchIcon.innerHTML = ICONS.search;
  const input = el('input', 'grp-search-input');
  input.type = 'search';
  input.placeholder = 'Search files…';
  input.setAttribute('aria-label', 'Filter release assets');
  search.append(searchIcon, input);

  const root = el('div', 'grp-tabs-bar');
  const list = el('div', 'grp-tabs');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Asset platforms');

  const more = el('div', 'grp-more');
  const moreLabel = el('span', 'grp-more-label', 'More');
  moreLabel.setAttribute('aria-hidden', 'true');
  const moreSelect = el('select', 'grp-more-select');
  moreSelect.setAttribute('aria-label', 'More platforms');
  const placeholder = el('option', undefined, 'More');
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
    const needle = query.toLowerCase();
    let current: ClassifiedAsset[] = [];
    for (const entry of entries) {
      const items = needle ? entry.items.filter((a) => a.name.toLowerCase().includes(needle)) : entry.items;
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
    active = tab;
    if (tab !== 'all') pinned = tab;
    update();
  }

  function setQuery(value: string): void {
    const previous = query;
    query = value.trim();
    if (!previous && query) {
      restoreTab = active;
      choose('all');
    } else if (previous && !query) {
      choose(restoreTab);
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
    entries.find((e) => e.key === active)?.btn.focus();
  });

  update();
  return { search, tabs: root };
}
