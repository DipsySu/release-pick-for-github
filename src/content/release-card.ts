import { el } from './dom';
import type { ClassifiedAsset, GroupKey, OrganizedAssets, PlatformInfo } from '../types';
import { getOsLabel } from '../core/platform';
import { platformName } from './toolbar';
import { createAssetFilter } from './asset-filter';
import { createPopover } from './popover';
import { ICONS, getOsIcon } from './icons';

export interface ReleaseCardOptions {
  organized: OrganizedAssets;
  channel?: 'stable' | 'prerelease' | 'nightly';
  target: PlatformInfo;
  activeTab: GroupKey | 'all';
  onTabChange?: (tab: GroupKey | 'all') => void;
}

function attachCopyHandler(btn: HTMLButtonElement, value: string, defaultLabel: string): void {
  let resetTimer: number | undefined;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();

    const doCopy = async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(value);
        } else {
          const ta = document.createElement('textarea');
          ta.value = value;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try {
            if (!document.execCommand('copy')) throw new Error('Copy failed');
          } finally {
            ta.remove();
          }
        }
        btn.classList.add('grp-copied');
        btn.innerHTML = `${ICONS.check}<span>Copied</span>`;
        btn.title = `Copied: ${value}`;
        if (resetTimer) window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          btn.classList.remove('grp-copied');
          btn.innerHTML = `${ICONS.copy}<span>${defaultLabel}</span>`;
          btn.title = value;
        }, 1600);
      } catch {
        btn.title = 'Copy failed';
      }
    };

    void doCopy();
  });
}

function createBadge(text: string, variant: 'format' | 'arch' = 'format'): HTMLElement {
  return el('span', `grp-badge grp-badge--${variant}`, text);
}

function fileLink(asset: ClassifiedAsset, className: string) {
  const link = el('a', className);
  link.href = asset.href;
  link.rel = 'nofollow';
  link.dataset.turbo = 'false';
  return link;
}

function verification(asset: ClassifiedAsset): HTMLElement | null {
  if (asset.digest) {
    const button = el('button', 'grp-icon-btn');
    button.type = 'button';
    button.title = 'Copy digest: ' + asset.digest;
    button.setAttribute('aria-label', 'Copy SHA-256 digest for ' + asset.name);
    button.innerHTML = ICONS.copy + '<span>SHA256</span>';
    attachCopyHandler(button, asset.digest, 'SHA256');
    return button;
  }
  if (!asset.checksumAssetUrl) return null;
  const link = el('a', 'grp-icon-btn');
  link.href = asset.checksumAssetUrl;
  link.rel = 'nofollow';
  link.dataset.turbo = 'false';
  link.title = 'Download checksum or signature for ' + asset.name;
  link.innerHTML = ICONS.shield + '<span>Verify</span>';
  return link;
}

function renderRecommendedSection({ organized, target, channel = 'stable' }: ReleaseCardOptions) {
  const [best, ...alternatives] = organized.recommended;
  const preview = channel !== 'stable';
  const section = el('div', 'grp-recommended');
  section.dataset.channel = channel;

  const info = el('div', 'grp-rec-info');
  const controls = el('div', 'grp-rec-controls');
  const latest = window.location.pathname.match(/^(\/[^/]+\/[^/]+\/releases)\b/)?.[1];
  if (best) {
    const file = fileLink(best, 'grp-rec-name');
    file.textContent = best.name;
    const meta = el('div', 'grp-rec-meta');
    const attributes = [best.format, best.arch !== 'unknown' ? best.arch : '', best.size];
    meta.append(attributes.filter(Boolean).join(' · '));
    info.append(file, meta);

    const verify = verification(best);
    if (verify) controls.append(verify);
    const primary = el('div', 'grp-primary-action');
    const download = fileLink(best, 'grp-download');
    const platform = [getOsLabel(target.os), best.arch !== 'unknown' ? best.arch : ''].filter(Boolean).join(' ');
    const label = preview
      ? 'Download ' + (channel === 'nightly' ? 'nightly' : 'pre-release')
      : 'Download for ' + platform;
    download.innerHTML = ICONS.download;
    download.append(el('span', '', label));
    download.setAttribute('aria-label', label + ', ' + best.name);
    download.title = best.name;
    primary.append(download);

    if (alternatives.length) {
      const toggle = el('button', 'grp-alternatives-toggle');
      toggle.innerHTML = ICONS.chevronDown;
      toggle.title = 'Other downloads for ' + platform;
      toggle.setAttribute('aria-label', toggle.title);
      const menu = createPopover(toggle, toggle.title);
      menu.classList.add('grp-alternatives');
      menu.append(el('strong', 'grp-alternatives-label', toggle.title));
      for (const item of alternatives) {
        const link = fileLink(item, 'grp-alternative');
        link.innerHTML = ICONS.download;
        const details = el('span', '', item.name);
        details.append(el('small', '', [item.format, item.arch === 'unknown' ? '' : item.arch, item.size].filter(Boolean).join(' · ')));
        link.append(details);
        link.addEventListener('click', () => menu.hidePopover?.());
        menu.append(link);
      }
      primary.append(toggle, menu);
    }
    controls.append(primary);
  } else {
    info.append(el('span', 'grp-no-pick', 'No matching download for ' + platformName(target)));
  }
  if (preview && latest) {
    const stable = el('a', 'grp-stable-link', 'Latest stable release');
    stable.href = latest + '/latest';
    (info.querySelector('.grp-rec-meta') ?? info).append(stable);
  }
  const icon = el('span', 'grp-platform-icon');
  icon.innerHTML = getOsIcon(target.os);
  section.append(icon, info);
  if (best) section.append(controls);
  return section;
}

function renderAssetRow(asset: ClassifiedAsset): HTMLElement {
  const row = el('div', 'grp-asset-row');
  row.dataset.filename = asset.name.toLowerCase();
  const main = fileLink(asset, 'grp-asset-link');

  const icon = el('span', 'grp-asset-icon');
  icon.innerHTML = asset.isSource ? ICONS.code : asset.isMeta ? ICONS.shield : getOsIcon(asset.os);
  main.appendChild(icon);

  const name = el('span', 'grp-asset-name', asset.name);
  main.appendChild(name);
  row.appendChild(main);

  const right = el('div', 'grp-asset-right');

  const badges = el('div', 'grp-asset-badges');
  badges.appendChild(createBadge(asset.format, 'format'));
  if (asset.arch !== 'unknown' && !asset.isSource) {
    badges.appendChild(createBadge(asset.arch, 'arch'));
  }
  if (asset.size) {
    badges.appendChild(el('span', 'grp-asset-size', asset.size));
  }
  right.appendChild(badges);

  const action = verification(asset);
  if (action) right.append(action);
  row.append(right);
  return row;
}

export function pickDefaultTab(organized: OrganizedAssets, target: PlatformInfo): GroupKey | 'all' {
  const installableGroups = organized.groups.filter(
    (g) => g.key !== 'meta' && g.items.some((item) => !item.isAuxiliary)
  );
  return installableGroups.find((g) => g.key === target.os)?.key ?? installableGroups[0]?.key ?? 'all';
}

export function createSkeletonPanel(): HTMLElement {
  const panel = el('div', 'grp-panel grp-panel--loading');
  panel.setAttribute('aria-busy', 'true');
  panel.innerHTML = `
    <div class="grp-skeleton-line grp-skeleton-line--title"></div>
    <div class="grp-skeleton-grid">
      <div class="grp-skeleton-box"></div>
      <div class="grp-skeleton-box"></div>
    </div>
    <div class="grp-skeleton-line grp-skeleton-line--tabs"></div>
  `;
  return panel;
}

export function renderReleasePanel(options: ReleaseCardOptions): HTMLElement {
  const { organized, target } = options;
  const activeTab = options.activeTab === 'all' || organized.groups.some((g) => g.key === options.activeTab)
    ? options.activeTab : pickDefaultTab(organized, target);
  const panel = el('div', 'grp-panel');
  panel.dataset.grpRole = 'panel';
  const header = el('div', 'grp-panel-head');
  const browse = el('button', 'grp-browse');
  browse.type = 'button';
  browse.innerHTML = ICONS.chevronDown;
  browse.append(el('span', '', 'Browse files'), el('span', 'grp-total', String(organized.all.length)));

  const summary = el('div', 'grp-panel-title');
  const { auxiliaryCount, metaCount, installableCount } = organized;
  const details = [];
  if (auxiliaryCount) details.push(`${auxiliaryCount} supporting file${auxiliaryCount === 1 ? '' : 's'}`);
  if (metaCount) details.push(`${metaCount} checksums & sources`);
  summary.append(el('span', 'grp-count', installableCount + ' installable'));
  if (details.length) summary.append(el('span', 'grp-meta-note', details.join(' · ')));
  const browser = el('div', 'grp-browser');
  const list = el('div', 'grp-asset-list');
  const status = el('span', 'grp-sr-only');
  status.setAttribute('role', 'status');

  function expand(open: boolean) {
    browse.setAttribute('aria-expanded', String(open));
    browser.hidden = !open;
  }

  const { tabs, search } = createAssetFilter(organized, activeTab, (tab, items, query) => {
    options.onTabChange?.(tab);
    list.replaceChildren(...items.map(renderAssetRow));
    list.scrollTop = 0;
    if (!items.length) {
      list.append(el('div', 'grp-empty', query ? `No matches for “${query}” in this group.` : 'No files in this group.'));
    }
    status.textContent = items.length + (items.length === 1 ? ' file' : ' files');
    if (query) expand(true);
  });
  const input = search.querySelector('input')!;
  input.addEventListener('focus', () => expand(true));
  browse.addEventListener('click', () => {
    if (!browser.hidden && input.value) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    expand(browser.hidden);
  });
  header.append(browse, summary);
  if (organized.all.length > 4) header.append(search);
  browser.append(tabs, list, status);
  expand(!organized.recommended.length);
  if (organized.installableCount || options.channel === 'prerelease' || options.channel === 'nightly') {
    panel.append(renderRecommendedSection(options));
  }
  panel.append(header, browser);
  return panel;
}
