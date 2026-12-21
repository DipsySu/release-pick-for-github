import type { PlatformInfo, Settings } from '../types';
import { organizeAssets } from '../core/classifier';
import { fetchExpandedAssets } from '../core/fetcher';
import { formatPlatformLabel } from '../core/platform';
import { getMessages, type Messages } from '../core/i18n';
import { assetDetails } from './asset-labels';
import { ICONS } from './icons';

const RETRY_COOLDOWN_MS = 30_000;

interface SidebarAttempt {
  expandedUrl: string;
  retryAt: number;
}

export class RepoSidebarController {
  private settings: Settings;
  private target: PlatformInfo;
  private attempt: SidebarAttempt | null = null;
  private translatePick?: (messages: Messages) => void;

  constructor(settings: Settings, target: PlatformInfo) {
    this.settings = settings;
    this.target = target;
  }

  public isRepoHomeUrl(pathname: string): boolean {
    const clean = pathname.replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts.length !== 2) return false;
    const reserved = new Set([
      'settings',
      'organizations',
      'orgs',
      'explore',
      'marketplace',
      'notifications',
      'new',
      'topics',
      'collections',
      'events',
      'sponsors',
      'features',
      'enterprise',
      'pricing',
      'login',
      'signup',
      'search',
      'about',
      'pulls',
      'issues',
      'codespaces',
      'discussions',
    ]);
    return !reserved.has(parts[0].toLowerCase());
  }

  public update(settings: Settings, target: PlatformInfo): void {
    const changed = this.target.os !== target.os || this.target.arch !== target.arch;
    this.settings = settings;
    this.target = target;

    if (!this.settings.enabled || !this.settings.repoSidebarQuickPick) {
      this.cleanup();
      return;
    }

    if (changed) {
      this.cleanup();
    } else {
      this.translatePick?.(getMessages(settings.language));
    }
    this.tryInject();
  }

  public tryInject(): void {
    if (!this.settings.enabled || !this.settings.repoSidebarQuickPick) return;
    if (!this.isRepoHomeUrl(window.location.pathname)) return;
    const found = this.findReleasesSidebarSection();
    if (!found) return;

    const { section, expandedUrl, tagUrl } = found;
    const existing = section.querySelector('.grp-sidebar-pick');
    if (existing?.querySelector('.grp-sidebar-pick-more')?.getAttribute('href') === tagUrl) return;
    existing?.remove();
    if (this.attempt?.expandedUrl === expandedUrl && this.attempt.retryAt > Date.now()) return;
    const attempt: SidebarAttempt = { expandedUrl, retryAt: Infinity };
    this.attempt = attempt;

    void fetchExpandedAssets(expandedUrl)
      .then((assets) => {
        if (this.attempt !== attempt) return;
        if (!this.settings.enabled || !this.settings.repoSidebarQuickPick) return;
        if (!this.isRepoHomeUrl(window.location.pathname)) return;

        // React may have replaced the entire section while the request was in flight.
        const current = this.findReleasesSidebarSection();
        if (!current) {
          this.attempt = null;
          return;
        }
        if (current.expandedUrl !== expandedUrl) {
          this.attempt = null;
          this.tryInject();
          return;
        }
        if (current.section.querySelector('.grp-sidebar-pick')) {
          this.attempt = null;
          return;
        }

        const organized = organizeAssets(assets, this.target);
        const top = organized.recommended[0];
        if (!top) {
          attempt.retryAt = Date.now() + RETRY_COOLDOWN_MS;
          return;
        }

        const card = document.createElement('div');
        card.className = 'grp-sidebar-pick';

        const label = document.createElement('div');
        label.className = 'grp-sidebar-pick-label';
        label.innerHTML = ICONS.spark;
        const caption = document.createElement('span');
        label.append(caption);
        card.appendChild(label);

        const dl = document.createElement('a');
        dl.className = 'grp-sidebar-pick-btn';
        dl.href = top.href;
        dl.setAttribute('rel', 'nofollow');
        dl.setAttribute('data-turbo', 'false');

        const iconSpan = document.createElement('span');
        iconSpan.className = 'grp-sidebar-pick-icon';
        iconSpan.innerHTML = ICONS.download;
        dl.appendChild(iconSpan);

        const textWrap = document.createElement('span');
        textWrap.className = 'grp-sidebar-pick-text';

        const nameEl = document.createElement('span');
        nameEl.className = 'grp-sidebar-pick-name';
        nameEl.textContent = top.name;
        textWrap.appendChild(nameEl);

        const metaEl = document.createElement('span');
        metaEl.className = 'grp-sidebar-pick-meta';
        textWrap.appendChild(metaEl);

        dl.appendChild(textWrap);
        card.appendChild(dl);

        const more = document.createElement('a');
        more.className = 'grp-sidebar-pick-more';
        more.href = tagUrl;
        card.appendChild(more);

        const count = organized.installableCount;
        this.translatePick = (m) => {
          if (card.lang === m.lang) return;
          card.lang = m.lang;
          caption.textContent = m.quickPick(formatPlatformLabel(this.target, m));
          metaEl.textContent = assetDetails(top, m);
          more.textContent = m.viewInstallers(count);
        };
        this.translatePick(getMessages(this.settings.language));
        current.section.appendChild(card);
        this.attempt = null;
      })
      .catch(() => {
        if (this.attempt === attempt) {
          attempt.retryAt = Date.now() + RETRY_COOLDOWN_MS;
        }
      });
  }

  public cleanup(): void {
    this.attempt = null;
    this.translatePick = undefined;
    document.querySelectorAll('.grp-sidebar-pick').forEach((node) => node.remove());
  }

  private findReleasesSidebarSection(): { section: HTMLElement; tagUrl: string; expandedUrl: string } | null {
    const releases = window.location.pathname.replace(/\/+$/, '') + '/releases';
    const tagPrefix = releases + '/tag/';
    // GitHub renders visible and screen-reader copies of the release count.
    // Match the repository link rather than the heading's combined text.
    const sections = document.querySelectorAll<HTMLElement>('[class*="sidebarSection"], .BorderGrid-cell');
    for (const section of sections) {
      const links = Array.from(section.querySelectorAll<HTMLAnchorElement>('a[href*="/releases"]'))
        .filter((link) => link.origin === window.location.origin);
      const hasReleaseLink = links.some((link) => link.pathname === releases);
      const legacyHeading = section.querySelector('h2')?.textContent?.trim() ?? '';
      if (!hasReleaseLink && !/^Releases(?:\s+\d+)?$/i.test(legacyHeading)) continue;

      const tagUrl = links.find((link) => link.pathname.startsWith(tagPrefix) && link.pathname.length > tagPrefix.length)?.pathname;
      if (!tagUrl) continue;
      const expandedUrl = releases + '/expanded_assets/' + tagUrl.slice(tagPrefix.length);
      return { section, tagUrl, expandedUrl };
    }
    return null;
  }
}
