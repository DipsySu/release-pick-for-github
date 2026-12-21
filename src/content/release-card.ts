import { el } from './dom';
import type { ClassifiedAsset, GroupKey, OrganizedAssets, PlatformInfo } from '../types';
import { getArchLabel, getOsLabel } from '../core/platform';
import { getMessages, type Messages } from '../core/i18n';
import { platformName } from './toolbar';
import { assetDetails, fileLabel, formatLabel } from './asset-labels';
import { createAssetFilter, type AssetFilterState } from './asset-filter';
import { createPopover } from './popover';
import { ICONS, getOsIcon } from './icons';

export interface FileBrowserState extends AssetFilterState {
  expanded?: boolean;
}

export interface ReleaseCardOptions {
  organized: OrganizedAssets;
  channel?: 'stable' | 'prerelease' | 'nightly';
  target: PlatformInfo;
  browserState: FileBrowserState;
  messages?: Messages;
}

function attachCopyHandler(btn: HTMLButtonElement, value: string, m: Messages): void {
  const initialTitle = btn.title;
  const label = el('span', 'grp-copy-label', 'SHA256');
  const icon = el('span', 'grp-copy-icon');
  icon.innerHTML = ICONS.copy;
  btn.append(icon, label);

  let resetTimer: number | undefined;
  btn.addEventListener('click', async () => {
    if (btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true');
    window.clearTimeout(resetTimer);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      } else {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } finally {
          ta.remove();
          btn.focus({ preventScroll: true });
        }
      }
    } catch {
      // Permission denied: report it on the control, including for keyboard users.
    }
    btn.removeAttribute('aria-busy');
    btn.classList.toggle('grp-copied', copied);
    btn.classList.toggle('grp-copy-failed', !copied);
    icon.innerHTML = copied ? ICONS.check : ICONS.copy;
    label.textContent = copied ? m.copied : m.copyFailed;
    const status = btn.closest('.grp-panel')?.querySelector('.grp-copy-status');
    // A different file can be copied before this button's reset timer fires.
    const announcement = document.createTextNode(label.textContent);
    status?.replaceChildren(announcement);
    btn.title = copied ? m.copiedDigest(value) : m.copyFailed;
    resetTimer = window.setTimeout(() => {
      btn.classList.remove('grp-copied', 'grp-copy-failed');
      icon.innerHTML = ICONS.copy;
      label.textContent = 'SHA256';
      announcement.remove();
      btn.title = initialTitle;
    }, 1600);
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

function verification(asset: ClassifiedAsset, m: Messages): HTMLElement | null {
  if (asset.digest) {
    const button = el('button', 'grp-icon-btn');
    button.type = 'button';
    button.title = m.copyDigest(asset.digest);
    button.setAttribute('aria-label', m.copyForFile(asset.name));
    attachCopyHandler(button, asset.digest, m);
    return button;
  }
  if (!asset.checksumAssetUrl) return null;
  const link = el('a', 'grp-icon-btn');
  link.href = asset.checksumAssetUrl;
  link.rel = 'nofollow';
  link.dataset.turbo = 'false';
  link.title = m.verifyFile(asset.name);
  link.innerHTML = ICONS.shield;
  link.append(el('span', '', m.verify));
  return link;
}

function renderRecommendedSection({ organized, target, channel = 'stable' }: ReleaseCardOptions, m: Messages) {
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
    meta.textContent = assetDetails(best, m);
    info.append(file, meta);

    const verify = verification(best, m);
    if (verify) controls.append(verify);
    const primary = el('div', 'grp-primary-action');
    const download = fileLink(best, 'grp-download');
    const platform = [getOsLabel(target.os, m), getArchLabel(best.arch, undefined, m)].filter(Boolean).join(' ');
    const label = preview
      ? (channel === 'nightly' ? m.downloadNightly : m.downloadPrerelease)
      : m.download(platform);
    download.innerHTML = ICONS.download;
    download.append(el('span', '', label));
    download.setAttribute('aria-label', m.downloadFile(label, best.name));
    download.title = best.name;
    primary.append(download);

    if (alternatives.length) {
      const toggle = el('button', 'grp-alternatives-toggle');
      toggle.innerHTML = ICONS.chevronDown;
      toggle.title = m.otherDownloads(platform);
      toggle.setAttribute('aria-label', toggle.title);
      const menu = createPopover(toggle, toggle.title);
      menu.classList.add('grp-alternatives');
      menu.append(el('strong', 'grp-alternatives-label', toggle.title));
      for (const item of alternatives) {
        const link = fileLink(item, 'grp-alternative');
        link.innerHTML = ICONS.download;
        const details = el('span', '', item.name);
        details.append(el('small', '', assetDetails(item, m)));
        link.append(details);
        link.addEventListener('click', () => menu.hidePopover?.());
        menu.append(link);
      }
      primary.append(toggle, menu);
    }
    controls.append(primary);
  } else {
    info.append(el('span', 'grp-no-pick', m.noMatch(platformName(target, m))));
  }
  if (preview && latest) {
    const stable = el('a', 'grp-stable-link', m.latestStable);
    stable.href = latest + '/latest';
    (info.querySelector('.grp-rec-meta') ?? info).append(stable);
  }
  const icon = el('span', 'grp-platform-icon');
  icon.innerHTML = getOsIcon(target.os);
  section.append(icon, info);
  if (best) section.append(controls);
  return section;
}

function renderAssetRow(asset: ClassifiedAsset, m: Messages): HTMLElement {
  const row = el('div', 'grp-asset-row');
  row.dataset.filename = asset.name.toLowerCase();
  const main = fileLink(asset, 'grp-asset-link');

  const icon = el('span', 'grp-asset-icon');
  icon.innerHTML = asset.isSource ? ICONS.code : asset.isMeta ? ICONS.shield : getOsIcon(asset.os);
  main.appendChild(icon);

  const name = el('span', 'grp-asset-name', fileLabel(asset, m));
  main.appendChild(name);
  row.appendChild(main);

  const right = el('div', 'grp-asset-right');

  const badges = el('div', 'grp-asset-badges');
  badges.appendChild(createBadge(formatLabel(asset.format, m), 'format'));
  if (asset.arch !== 'unknown' && !asset.isSource) {
    badges.appendChild(createBadge(getArchLabel(asset.arch, undefined, m), 'arch'));
  }
  if (asset.size) {
    badges.appendChild(el('span', 'grp-asset-size', asset.size));
  }
  right.appendChild(badges);

  const action = verification(asset, m);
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
  const { organized, browserState, messages: m = getMessages() } = options;
  const panel = el('div', 'grp-panel');
  panel.dataset.grpRole = 'panel';
  panel.lang = m.lang;
  const header = el('div', 'grp-panel-head');
  const browse = el('button', 'grp-browse');
  browse.type = 'button';
  browse.innerHTML = ICONS.chevronDown;
  browse.append(el('span', '', m.browse), el('span', 'grp-total', String(organized.all.length)));

  const summary = el('div', 'grp-panel-title');
  const { auxiliaryCount, metaCount, installableCount } = organized;
  const details = [];
  if (auxiliaryCount) details.push(m.supporting(auxiliaryCount));
  if (metaCount) details.push(m.checksums(metaCount));
  summary.append(el('span', 'grp-count', m.installable(installableCount)));
  if (details.length) summary.append(el('span', 'grp-meta-note', details.join(' · ')));
  const browser = el('div', 'grp-browser');
  const list = el('div', 'grp-asset-list');
  const status = el('span', 'grp-sr-only');
  status.setAttribute('role', 'status');

  function expand(open: boolean) {
    browse.setAttribute('aria-expanded', String(open));
    browserState.expanded = open;
    browser.hidden = !open;
  }

  const { tabs, search } = createAssetFilter(organized, browserState, (_tab, items, query) => {
    list.replaceChildren(...items.map((asset) => renderAssetRow(asset, m)));
    list.scrollTop = 0;
    if (!items.length) {
      list.append(el('div', 'grp-empty', query ? m.emptySearch(query) : m.emptyGroup));
    }
    status.textContent = m.files(items.length);
    if (query) expand(true);
  }, m);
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
  expand(browserState.expanded ?? !organized.recommended.length);
  if (organized.installableCount || options.channel === 'prerelease' || options.channel === 'nightly') {
    panel.append(renderRecommendedSection(options, m));
  }
  const copyStatus = el('span', 'grp-sr-only grp-copy-status');
  copyStatus.setAttribute('role', 'status');
  panel.append(header, browser, copyStatus);
  return panel;
}
