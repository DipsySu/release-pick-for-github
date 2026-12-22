import type { PlatformHandler, PlatformState } from '../core/repo-platform';
import type { AssetItem, LayoutMode, PlatformInfo, Settings } from '../types';
import { organizeAssets } from '../core/classifier';
import { getMessages, type Messages } from '../core/i18n';
import { fetchExpandedAssets } from '../core/fetcher';
import { expandedUrlForTag, isUnder } from '../core/release-tag';
import { createToolbar, syncToolbar } from './toolbar';
import { createSplitter, syncSplitterLabels } from './splitter';
import { getReleaseChannel, isDraft } from './release-channel';
import { ICONS } from './icons';
import { createSkeletonPanel, pickDefaultTab, renderReleasePanel, type FileBrowserState } from './release-card';
import { el } from './dom';

interface ReleaseEntry {
  box: HTMLElement;
  boxBody: HTMLElement;
  notesEl: HTMLElement | null;
  nativeDetails: HTMLElement | null;
  expandedUrl: string;
  panelContainer: HTMLElement;
  splitter: HTMLElement;
  notesToggleBtn: HTMLButtonElement | null;
  onNotesFocus?: (event: FocusEvent) => void;
  notesMeasured: boolean;
  userExpandedNotes: boolean;
  assets: AssetItem[] | null;
  loading: boolean;
  failed: boolean;
  browserState?: FileBrowserState;
}

/** What a visitor did to a release. */
type KeptState = Pick<ReleaseEntry, 'browserState' | 'userExpandedNotes'>;

const LONG_NOTES_THRESHOLD_PX = 360;
const ASSET_FRAGMENT = 'include-fragment[src*="/releases/expanded_assets/"], include-fragment[data-deferred-src*="/releases/expanded_assets/"]';

// Set on every element added here, so that another copy of the extension on the same page is left alone.
const OWNER = Math.random().toString(36).slice(2);
const OWN_ELEMENTS = `[data-grp-owner="${OWNER}"]`;

/** Removes what this script added to a release. */
function restoreNative(box: HTMLElement): void {
  box.querySelectorAll(OWN_ELEMENTS).forEach((node) => node.remove());
  for (const name of ['grp-release-header', 'grp-split-layout', 'grp-hidden-native', 'grp-notes-collapsed']) {
    box.querySelectorAll('.' + name).forEach((node) => node.classList.remove(name));
  }
  for (const body of box.querySelectorAll<HTMLElement>('.Box-body')) {
    body.style.removeProperty('--grp-body-row');
    body.style.removeProperty('--grp-header-rows');
  }
  box.classList.remove('grp-box-enhanced');
}

export class ReleasePageController {
  private entries = new Map<HTMLElement, ReleaseEntry>();
  /** State of releases that GitHub removed from this page and may be about to draw again, by asset list. */
  private kept = new Map<string, KeptState>();
  private observer: IntersectionObserver | null = null;
  private toolbar: HTMLElement | null = null;
  private isSingleRelease = false;
  private settings: Settings;
  private messages: Messages;
  private detected: PlatformInfo;
  private target: PlatformInfo;

  constructor(
    settings: Settings, detected: PlatformInfo, target: PlatformInfo,
    private readonly platform?: { state: () => PlatformState; apply: PlatformHandler },
  ) {
    this.settings = settings;
    this.messages = getMessages(settings.language);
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

    if (!this.settings.enabled || !this.isReleasesUrl(window.location.pathname)) {
      this.cleanup();
      return;
    }

    this.discardStale();
    this.setupObserver();
    const boxes = this.findReleaseBoxes();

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

    // The toolbar controls the panels, so it has no use on a page without any.
    if (this.entries.size) {
      this.ensureToolbar(boxes[0] ?? [...this.entries.keys()][0]);
      this.updateToolbarState();
    } else {
      this.toolbar?.remove();
      this.toolbar = null;
    }
  }

  public update(settings: Settings, detected: PlatformInfo, target: PlatformInfo): void {
    const targetChanged = this.target.os !== target.os || this.target.arch !== target.arch;
    const messages = getMessages(settings.language);
    const languageChanged = messages !== this.messages;
    this.messages = messages;
    this.settings = settings;
    this.detected = detected;
    this.target = target;
    if (targetChanged) this.kept.clear();

    if (!this.settings.enabled || !this.isReleasesUrl(window.location.pathname)) {
      this.cleanup();
      return;
    }

    if (languageChanged && this.toolbar) {
      const bar = this.createToolbar();
      this.toolbar.replaceWith(bar);
      this.toolbar = bar;
    }
    if (this.entries.size === 0) {
      this.mount();
      return;
    }

    this.updateToolbarState();

    for (const entry of this.entries.values()) {
      if (targetChanged) entry.browserState = undefined;
      if (languageChanged) syncSplitterLabels(entry.splitter, messages);
      if (targetChanged || languageChanged) this.renderEntryPanel(entry);
      this.applyLayoutToEntry(entry);
    }
  }

  public cleanup(): void {
    this.observer?.disconnect();
    this.observer = null;

    for (const entry of this.entries.values()) {
      if (entry.onNotesFocus) entry.notesEl?.removeEventListener('focusin', entry.onNotesFocus);
      restoreNative(entry.box);
    }
    this.entries.clear();
    this.toolbar?.remove();
    this.toolbar = null;
    this.discardStale();
    this.kept.clear();
    document.documentElement.style.removeProperty('--grp-split-width');
  }

  /**
   * Turbo brings pages back from copies it made while this interface was in place. A copy looks the same,
   * but none of its controls work. Remove every element that no mounted release uses.
   */
  private discardStale(): void {
    for (const [box, entry] of this.entries) {
      if (box.isConnected) continue;
      this.observer?.unobserve(box);
      this.entries.delete(box);
      this.kept.set(entry.expandedUrl, {
        browserState: entry.browserState,
        // Notes that were short enough to show in full stay open as well, whatever their next measurement says.
        userExpandedNotes: entry.userExpandedNotes || (entry.notesMeasured && !entry.notesToggleBtn),
      });
    }
    const used = new Set<Element | null>([this.toolbar]);
    for (const entry of this.entries.values()) {
      used.add(entry.panelContainer).add(entry.splitter).add(entry.notesToggleBtn);
    }
    for (const node of document.querySelectorAll(OWN_ELEMENTS)) {
      if (used.has(node)) continue;
      const box = node.closest<HTMLElement>('.grp-box-enhanced');
      if (box && !this.entries.has(box)) restoreNative(box);
      node.remove();
    }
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

    // On a single release the URL remains authoritative after GitHub replaces
    // the native fragment. Its release notes may link to a previous version.
    if (this.isSingleRelease) return expandedUrlForTag(pathname, releases);

    const fragment = box.querySelector<HTMLElement>(ASSET_FRAGMENT);
    const src = fragment?.getAttribute('src') || fragment?.getAttribute('data-deferred-src');
    if (src && !fragment?.closest('.markdown-body')) {
      try {
        const url = new URL(src, origin);
        if (url.origin === origin && isUnder(url.pathname, releases + '/expanded_assets/')) {
          return url.pathname + url.search;
        }
      } catch {
        // The header below may still provide a usable tag.
      }
    }

    // Only use this repository's header links, never links in the changelog.
    for (const link of box.querySelectorAll<HTMLAnchorElement>('.Box-body a[href*="/releases/tag/"]')) {
      if (link.closest('.markdown-body, .grp-panel-host') || link.origin !== origin) continue;
      const expandedUrl = expandedUrlForTag(link.pathname, releases);
      if (expandedUrl) return expandedUrl;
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
    panelContainer.dataset.grpOwner = OWNER;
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
    const splitter = createSplitter(boxBody, this.messages);
    splitter.dataset.grpOwner = OWNER;
    panelContainer.before(splitter);
    box.classList.add('grp-box-enhanced');

    const kept = this.kept.get(expandedUrl);
    this.kept.delete(expandedUrl);
    const entry: ReleaseEntry = {
      box,
      boxBody,
      notesEl,
      nativeDetails,
      expandedUrl,
      panelContainer,
      splitter,
      notesToggleBtn: null,
      notesMeasured: false,
      userExpandedNotes: kept?.userExpandedNotes ?? false,
      assets: null,
      loading: false,
      failed: false,
      browserState: kept?.browserState,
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
    const search = entry.browserState && entry.panelContainer.querySelector<HTMLInputElement>('.grp-search-input:focus');
    const organized = organizeAssets(entry.assets, this.target);
    entry.browserState ??= { activeTab: pickDefaultTab(organized, this.target) };

    const panel = renderReleasePanel({
      organized,
      channel: getReleaseChannel(entry.box, entry.expandedUrl),
      draft: isDraft(entry.box),
      target: this.target,
      browserState: entry.browserState,
      messages: this.messages,
    });

    entry.panelContainer.replaceChildren(panel);
    if (search) {
      const input = panel.querySelector<HTMLInputElement>('.grp-search-input');
      input?.focus({ preventScroll: true });
      input?.setSelectionRange(search.selectionStart, search.selectionEnd);
    }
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
      entry.notesToggleBtn?.classList.add('grp-hidden');
      entry.notesMeasured = false;
      return;
    }

    if (!entry.notesToggleBtn) {
      // Images can lengthen the notes long after they appeared. Unless they are still
      // below the screen, only offer to fold them instead of moving what is being read.
      const seen = entry.notesMeasured && notes.getBoundingClientRect().top < window.innerHeight;
      entry.notesMeasured = true;
      if (notes.scrollHeight <= LONG_NOTES_THRESHOLD_PX) return;
      if (seen) entry.userExpandedNotes = true;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'grp-notes-toggle';
      btn.dataset.grpOwner = OWNER;
      btn.addEventListener('click', () => {
        const before = btn.getBoundingClientRect().top;
        entry.userExpandedNotes = !entry.userExpandedNotes;
        this.syncNotesToggle(entry);
        // Without compensation a long collapse can jump several releases ahead.
        if (!entry.userExpandedNotes && before >= 0 && before < window.innerHeight) {
          const shift = btn.getBoundingClientRect().top - before;
          if (shift < 0) window.scrollBy({ top: shift, behavior: 'instant' });
        }
      });
      notes.insertAdjacentElement('afterend', btn);
      entry.notesToggleBtn = btn;
      // The clipped portion can contain keyboard-focusable links and controls.
      entry.onNotesFocus = (event) => {
        if (!notes.classList.contains('grp-notes-collapsed') || !(event.target instanceof HTMLElement)) return;
        const fade = parseFloat(getComputedStyle(notes).getPropertyValue('--grp-notes-fade')) || 0;
        const visibleBottom = notes.getBoundingClientRect().bottom - fade;
        if (notes.scrollTop === 0 && event.target.getBoundingClientRect().bottom <= visibleBottom) return;
        entry.userExpandedNotes = true;
        notes.scrollTop = 0;
        this.syncNotesToggle(entry);
        event.target.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
      };
      notes.addEventListener('focusin', entry.onNotesFocus);
    }

    entry.notesToggleBtn.classList.remove('grp-hidden');
    this.syncNotesToggle(entry);
  }

  private syncNotesToggle(entry: ReleaseEntry): void {
    if (!entry.notesEl || !entry.notesToggleBtn) return;
    const collapsed = !entry.userExpandedNotes;
    entry.notesEl.classList.toggle('grp-notes-collapsed', collapsed);
    if (entry.notesToggleBtn.lang === this.messages.lang &&
        entry.notesToggleBtn.getAttribute('aria-expanded') === String(!collapsed)) return;
    entry.notesToggleBtn.lang = this.messages.lang;
    entry.notesToggleBtn.innerHTML = collapsed ? ICONS.chevronDown : ICONS.chevronUp;
    entry.notesToggleBtn.append(el('span', '', collapsed ? this.messages.expandNotes : this.messages.collapseNotes));
    entry.notesToggleBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  private ensureToolbar(firstBox: HTMLElement): void {
    if (this.toolbar?.isConnected) return;
    const bar = this.createToolbar();
    const anchor = firstBox.closest('section[data-release-anchor]') ?? firstBox;
    anchor.before(bar);
    this.toolbar = bar;
  }

  private createToolbar(): HTMLElement {
    const bar = createToolbar(this.detected, this.isSingleRelease, this.messages, this.platform?.apply);
    bar.dataset.grpOwner = OWNER;
    return bar;
  }

  private updateToolbarState(): void {
    if (this.toolbar) syncToolbar(this.toolbar, this.settings, this.target, this.messages, this.platform?.state());
  }
}
