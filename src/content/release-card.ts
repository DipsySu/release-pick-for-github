import { el } from './dom';
import { copyButton } from './copy-button';
import { appendDeviceAction, publicRepository } from './device-actions';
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
  /** Only maintainers can download the files of a draft, so none are offered to other devices. */
  draft?: boolean;
  /** A repository known to be public, as "owner/name" in lower case. Otherwise GitHub's page has to say so. */
  publicRepo?: string;
  target: PlatformInfo;
  browserState: FileBrowserState;
  messages?: Messages;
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
    const button = copyButton(asset.digest, m, 'SHA256', m.copyDigest(asset.digest), m.copiedDigest(asset.digest));
    button.setAttribute('aria-label', m.copyForFile(asset.name));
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

// Hide the text of the card's secondary buttons only when the download would
// otherwise wrap below them. Measuring holds for every language, label and font.
function fitControls(row: HTMLElement) {
  // The row is allowed to wrap only while it is measured, and is one line again
  // before this task ends. The card's height never changes, so GitHub's own
  // ResizeObservers on the page never see a resize caused by this callback.
  row.classList.remove('grp-compact');
  row.classList.add('grp-measuring');
  const items = row.querySelectorAll<HTMLElement>(':scope > :is(.grp-icon-btn, .grp-primary-action)');
  const wrapped = row.offsetHeight > Math.max(0, ...Array.from(items, (item) => item.offsetHeight)) + 1;
  row.classList.remove('grp-measuring');
  row.classList.toggle('grp-compact', wrapped);
}

function keepControlsOnOneRow(section: HTMLElement, controls: HTMLElement) {
  if (typeof ResizeObserver !== 'function') return;
  controls.classList.add('grp-fit');
  // This out-of-flow sizer changes only with the card's width. A card that is
  // removed and inserted again resizes it too, so the observer can stay.
  const sizer = el('span', 'grp-rec-sizer');
  sizer.setAttribute('aria-hidden', 'true');
  section.append(sizer);
  new ResizeObserver(() => {
    if (sizer.isConnected) fitControls(controls);
  }).observe(sizer);
}

function renderRecommendedSection(
  { organized, target, channel = 'stable' }: ReleaseCardOptions,
  m: Messages,
  repo: string | null,
) {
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
    if (repo) appendDeviceAction(controls, best, repo, m);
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
  if (controls.querySelector(':scope > :is(.grp-curl, .grp-qr)')) keepControlsOnOneRow(section, controls);
  return section;
}

function renderAssetRow(asset: ClassifiedAsset, m: Messages, repo: string | null): HTMLElement {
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
  if (repo) appendDeviceAction(right, asset, repo, m);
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

  const repo = options.draft ? null : options.publicRepo ?? publicRepository();
  const { tabs, search } = createAssetFilter(organized, browserState, (_tab, items, query) => {
    list.replaceChildren(...items.map((asset) => renderAssetRow(asset, m, repo)));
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
    panel.append(renderRecommendedSection(options, m, repo));
  }
  const copyStatus = el('span', 'grp-sr-only grp-copy-status');
  copyStatus.setAttribute('role', 'status');
  panel.append(header, browser, copyStatus);
  return panel;
}
