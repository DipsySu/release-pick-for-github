import type { AssetItem, GroupKey, LayoutMode, PlatformInfo, Settings } from '../types';
import { organizeAssets } from '../core/classifier';
import { fetchExpandedAssets } from '../core/fetcher';
import { createToolbar, syncToolbar } from './toolbar';
import { createSplitter } from './splitter';
import { getReleaseChannel } from './release-channel';
import { ICONS } from './icons';
import { createSkeletonPanel, pickDefaultTab, renderReleasePanel } from './release-card';

interface ReleaseEntry {
  box: HTMLElement;
  boxBody: HTMLElement;
  notesEl: HTMLElement | null;
  nativeDetails: HTMLElement | null;
  expandedUrl: string;
  panelContainer: HTMLElement;
  splitter: HTMLElement;
  notesToggleBtn: HTMLButtonElement | null;
  userExpandedNotes: boolean;
  assets: AssetItem[] | null;
  loading: boolean;
  failed: boolean;
  activeTab: GroupKey | 'all' | null;
}

const LONG_NOTES_THRESHOLD_PX = 360;
const ASSET_FRAGMENT = 'include-fragment[src*="/releases/expanded_assets/"], include-fragment[data-deferred-src*="/releases/expanded_assets/"]';

export class ReleasePageController {
  private entries = new Map<HTMLElement, ReleaseEntry>();
  private observer: IntersectionObserver | null = null;
  private toolbar: HTMLElement | null = null;
  private isSingleRelease = false;
  private settings: Settings;
  private detected: PlatformInfo;
  private target: PlatformInfo;

  constructor(settings: Settings, detected: PlatformInfo, target: PlatformInfo) {
    this.settings = settings;
    this.detected = detected;
    this.target = target;
  }

  public isReleasesUrl(pathname: string): boolean {
    return /^\/[^/]+\/[^/]+\/releases(?:\/|$)/.test(pathname) && !/\/releases\/(?:new|edit)\b/.test(pathname);
  }

  public isSingleReleaseUrl(pathname: string): boolean {
    return /^\/[^/]+\/[^/]+\/releases\/tag\//.test(pathname);
  }

  public mount(): void {
    this.isSingleRelease = this.isSingleReleaseUrl(window.location.pathname);

    const boxes = this.findReleaseBoxes();
    if (boxes.length === 0) return;

    if (!this.settings.enabled) {
      this.cleanup();
      return;
    }

    for (const box of this.entries.keys()) {
      if (!box.isConnected) {
        this.observer?.unobserve(box);
        this.entries.delete(box);
      }
    }
    this.ensureToolbar(boxes[0]);
    this.updateToolbarState();
    this.setupObserver();

    let immediateCount = 0;
    for (const box of boxes) {
      if (this.entries.has(box)) {
        this.applyLayoutToEntry(this.entries.get(box)!);
        continue;
      }

      const expandedUrl = this.findExpandedAssetsUrl(box);
      if (!expandedUrl) continue;

      const entry = this.registerBox(box, expandedUrl);
      if (!entry) continue;

      this.applyLayoutToEntry(entry);

      if (immediateCount < 2 || this.isSingleRelease || !this.observer) {
        immediateCount++;
        void this.loadEntry(entry);
      } else {
        this.observer.observe(box);
      }
    }
  }

  public update(settings: Settings, detected: PlatformInfo, target: PlatformInfo): void {
    const targetChanged = this.target.os !== target.os || this.target.arch !== target.arch;
    this.settings = settings;
    this.detected = detected;
    this.target = target;

    if (!this.settings.enabled) {
      this.cleanup();
      return;
    }

    if (this.entries.size === 0) {
      this.mount();
      return;
    }

    this.updateToolbarState();

    for (const entry of this.entries.values()) {
      if (targetChanged && entry.assets) {
        entry.activeTab = null; // Re-select default tab for new platform
        this.renderEntryPanel(entry);
      }
      this.applyLayoutToEntry(entry);
    }
  }

  public cleanup(): void {
    this.observer?.disconnect();
    this.observer = null;

    for (const entry of this.entries.values()) {
      entry.panelContainer.remove();
      entry.splitter.remove();
      entry.boxBody.style.removeProperty('--grp-body-row');
      entry.boxBody.style.removeProperty('--grp-header-rows');
      entry.boxBody.querySelectorAll(':scope > .grp-release-header').forEach((el) => el.classList.remove('grp-release-header'));
      entry.box.classList.remove('grp-box-enhanced');
      entry.boxBody.classList.remove('grp-split-layout');
      if (entry.nativeDetails) {
        entry.nativeDetails.classList.remove('grp-hidden-native');
      }
      if (entry.notesEl) {
        entry.notesEl.classList.remove('grp-notes-collapsed');
      }
      entry.notesToggleBtn?.remove();
    }
    this.entries.clear();
    document.documentElement.style.removeProperty('--grp-split-width');

    this.toolbar?.remove();
    this.toolbar = null;
  }

  private findReleaseBoxes(): HTMLElement[] {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('section[data-release-anchor]'));
    if (sections.length > 0) {
      return sections
        .map((sec) => sec.querySelector<HTMLElement>('.Box'))
        .filter((el): el is HTMLElement => Boolean(el && el.querySelector('.Box-body')));
    }

    // Single release page fallback
    const hpcBoxes = Array.from(document.querySelectorAll<HTMLElement>('[data-hpc] .Box'));
    const valid = hpcBoxes.filter((box) => {
      if (!box.querySelector(':scope > .Box-body')) return false;
      return Boolean(box.querySelector(ASSET_FRAGMENT + ', details-toggle, .Box-footer a[href*="/releases/download/"]'));
    });
    if (valid.length > 0) return valid;

    // Generic fallback
    const allBoxes = Array.from(document.querySelectorAll<HTMLElement>('.Box'));
    return allBoxes.filter((box) => {
      if (!box.querySelector('.Box-body')) return false;
      return Boolean(box.querySelector(ASSET_FRAGMENT));
    });
  }

  private findExpandedAssetsUrl(box: HTMLElement): string | null {
    const { pathname, origin } = window.location;
    const releases = pathname.match(/^\/[^/]+\/[^/]+\/releases(?=\/|$)/)?.[0];
    if (!releases) return null;
    const expandedPrefix = releases + '/expanded_assets/';
    const tagPrefix = releases + '/tag/';

    // On a single release the URL remains authoritative after GitHub replaces
    // the native fragment. Its release notes may link to a previous version.
    if (this.isSingleRelease) {
      const tag = pathname.slice(tagPrefix.length).replace(/\/$/, '');
      return tag ? expandedPrefix + tag : null;
    }

    const fragment = box.querySelector<HTMLElement>(ASSET_FRAGMENT);
    const src = fragment?.getAttribute('src') || fragment?.getAttribute('data-deferred-src');
    if (src && !fragment?.closest('.markdown-body')) {
      try {
        const url = new URL(src, origin);
        if (url.origin === origin && url.pathname.startsWith(expandedPrefix) && url.pathname.length > expandedPrefix.length) {
          return url.pathname + url.search;
        }
      } catch {
        // The header below may still provide a usable tag.
      }
    }

    // Only use this repository's header links, never links in the changelog.
    for (const link of box.querySelectorAll<HTMLAnchorElement>('.Box-body a[href*="/releases/tag/"]')) {
      if (link.closest('.markdown-body, .grp-panel-host') || link.origin !== origin) continue;
      if (!link.pathname.startsWith(tagPrefix)) continue;
      const tag = link.pathname.slice(tagPrefix.length).replace(/\/$/, '');
      if (tag) return expandedPrefix + tag;
    }
    return null;
  }

  private findNativeAssetsBlock(box: HTMLElement): HTMLElement | null {
    const toggle = box.querySelector<HTMLElement>('details-toggle');
    if (toggle) return toggle;
    const footer = box.querySelector<HTMLElement>('.Box-footer');
    if (footer && footer.querySelector('include-fragment[src*="expanded_assets"], include-fragment[data-deferred-src*="expanded_assets"]')) {
      return footer;
    }
    return null;
  }

  private registerBox(box: HTMLElement, expandedUrl: string): ReleaseEntry | null {
    const boxBody = box.querySelector<HTMLElement>(':scope > .Box-body') ?? box.querySelector<HTMLElement>('.Box-body');
    if (!boxBody) return null;

    const notesEl = boxBody.querySelector<HTMLElement>('[data-test-selector="body-content"].markdown-body, .markdown-body');
    const nativeDetails = this.findNativeAssetsBlock(box);

    // Tag header siblings so CSS grid in split layout places them cleanly across top row
    for (const child of Array.from(boxBody.children)) {
      const htmlChild = child as HTMLElement;
      if (htmlChild !== notesEl) {
        htmlChild.classList.add('grp-release-header');
      }
    }

    const panelContainer = document.createElement('div');
    panelContainer.className = 'grp-panel-host';
    panelContainer.dataset.grpHost = 'true';
    panelContainer.appendChild(createSkeletonPanel());

    if (notesEl) {
      boxBody.insertBefore(panelContainer, notesEl);
    } else {
      boxBody.appendChild(panelContainer);
    }

    // GitHub can render separate title and author rows before the notes.
    const row = Array.from(boxBody.children).indexOf(panelContainer) + 1;
    boxBody.style.setProperty('--grp-body-row', String(row));
    boxBody.style.setProperty('--grp-header-rows', 'auto '.repeat(row - 1));
    const splitter = createSplitter(boxBody);
    panelContainer.before(splitter);
    box.classList.add('grp-box-enhanced');

    const entry: ReleaseEntry = {
      box,
      boxBody,
      notesEl,
      nativeDetails,
      expandedUrl,
      panelContainer,
      splitter,
      notesToggleBtn: null,
      userExpandedNotes: false,
      assets: null,
      loading: false,
      failed: false,
      activeTab: null,
    };

    this.entries.set(box, entry);
    return entry;
  }

  private setupObserver(): void {
    if (this.observer || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(
      (records) => {
        for (const rec of records) {
          if (!rec.isIntersecting) continue;
          const box = rec.target as HTMLElement;
          const entry = this.entries.get(box);
          if (entry && !entry.assets && !entry.loading && !entry.failed) {
            this.observer?.unobserve(box);
            void this.loadEntry(entry);
          }
        }
      },
      { rootMargin: '400px 0px' }
    );
  }

  private async loadEntry(entry: ReleaseEntry): Promise<void> {
    if (entry.loading || entry.assets || entry.failed) return;
    entry.loading = true;
    try {
      const assets = await fetchExpandedAssets(entry.expandedUrl);
      if (this.entries.get(entry.box) !== entry) return;
      entry.assets = assets;
      entry.loading = false;
      this.renderEntryPanel(entry);
      this.applyLayoutToEntry(entry);
    } catch {
      if (this.entries.get(entry.box) !== entry) return;
      entry.loading = false;
      entry.failed = true;
      // Graceful fallback: never leave native assets hidden
      entry.panelContainer.replaceChildren();
      this.applyLayoutToEntry(entry);
    }
  }

  private renderEntryPanel(entry: ReleaseEntry): void {
    if (!entry.assets) return;
    const organized = organizeAssets(entry.assets, this.target);
    const activeTab = entry.activeTab ?? pickDefaultTab(organized, this.target);
    entry.activeTab = activeTab;

    const panel = renderReleasePanel({
      organized,
      channel: getReleaseChannel(entry.box, entry.expandedUrl),
      target: this.target,
      activeTab,
      onTabChange: (tab) => {
        entry.activeTab = tab;
      },
    });

    entry.panelContainer.innerHTML = '';
    entry.panelContainer.appendChild(panel);
  }

  private applyLayoutToEntry(entry: ReleaseEntry): void {
    const mode: LayoutMode = this.settings.layout;
    const showEnhanced = mode !== 'native' && !entry.failed;

    entry.panelContainer.classList.toggle('grp-hidden', !showEnhanced);
    entry.boxBody.classList.toggle('grp-split-layout', mode === 'split' && showEnhanced);

    if (entry.nativeDetails) {
      entry.nativeDetails.classList.toggle('grp-hidden-native', showEnhanced);
    }

    this.applyNotesCollapse(entry, showEnhanced);
  }

  private applyNotesCollapse(entry: ReleaseEntry, showEnhanced: boolean): void {
    const notes = entry.notesEl;
    if (!notes) return;

    const shouldConsider =
      showEnhanced && !this.isSingleRelease && this.settings.collapseLongNotes;

    if (!shouldConsider) {
      notes.classList.remove('grp-notes-collapsed');
      if (entry.notesToggleBtn) {
        entry.notesToggleBtn.classList.add('grp-hidden');
      }
      return;
    }

    const isLong = notes.scrollHeight > LONG_NOTES_THRESHOLD_PX;
    if (!isLong && !entry.notesToggleBtn) {
      return;
    }

    if (!entry.notesToggleBtn && isLong) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'grp-notes-toggle';
      btn.addEventListener('click', () => {
        entry.userExpandedNotes = !entry.userExpandedNotes;
        this.syncNotesToggle(entry);
      });
      notes.insertAdjacentElement('afterend', btn);
      entry.notesToggleBtn = btn;
    }

    if (entry.notesToggleBtn) {
      entry.notesToggleBtn.classList.remove('grp-hidden');
      this.syncNotesToggle(entry);
    }
  }

  private syncNotesToggle(entry: ReleaseEntry): void {
    if (!entry.notesEl || !entry.notesToggleBtn) return;
    const collapsed = !entry.userExpandedNotes;
    entry.notesEl.classList.toggle('grp-notes-collapsed', collapsed);
    if (entry.notesToggleBtn.getAttribute('aria-expanded') === String(!collapsed)) return;
    entry.notesToggleBtn.innerHTML = collapsed
      ? `${ICONS.chevronDown}<span>Expand release notes</span>`
      : `${ICONS.chevronUp}<span>Collapse release notes</span>`;
    entry.notesToggleBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  private ensureToolbar(firstBox: HTMLElement): void {
    if (this.toolbar?.isConnected) return;
    const bar = createToolbar(this.detected, this.isSingleRelease);
    const anchor = firstBox.closest('section[data-release-anchor]') ?? firstBox;
    anchor.before(bar);
    this.toolbar = bar;
  }

  private updateToolbarState(): void {
    if (this.toolbar) syncToolbar(this.toolbar, this.settings, this.target);
  }
}
