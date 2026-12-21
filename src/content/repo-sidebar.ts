import type { PlatformInfo, Settings } from '../types';
import { organizeAssets } from '../core/classifier';
import { fetchExpandedAssets } from '../core/fetcher';
import { formatPlatformLabel } from '../core/platform';
import { ICONS } from './icons';

export class RepoSidebarController {
  private settings: Settings;
  private target: PlatformInfo;
  private pendingUrl: string | null = null;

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
    if (this.pendingUrl === expandedUrl) return;
    this.pendingUrl = expandedUrl;

    void fetchExpandedAssets(expandedUrl)
      .then((assets) => {
        if (this.pendingUrl !== expandedUrl) return;
        this.pendingUrl = null;
        if (!this.settings.enabled || !this.settings.repoSidebarQuickPick) return;
        if (!this.isRepoHomeUrl(window.location.pathname)) return;

        // React may have replaced the entire section while the request was in flight.
        const current = this.findReleasesSidebarSection();
        if (!current) return;
        if (current.expandedUrl !== expandedUrl) {
          this.tryInject();
          return;
        }
        if (current.section.querySelector('.grp-sidebar-pick')) return;

        const organized = organizeAssets(assets, this.target);
        const top = organized.recommended[0];
        if (!top) return;

        const card = document.createElement('div');
        card.className = 'grp-sidebar-pick';

        const label = document.createElement('div');
        label.className = 'grp-sidebar-pick-label';
        label.innerHTML = `${ICONS.spark}<span>Quick pick · ${formatPlatformLabel(this.target)}</span>`;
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
        metaEl.textContent = [top.format, top.arch !== 'unknown' ? top.arch : '', top.size]
          .filter(Boolean)
          .join(' · ');
        textWrap.appendChild(metaEl);

        dl.appendChild(textWrap);
        card.appendChild(dl);

        const more = document.createElement('a');
        more.className = 'grp-sidebar-pick-more';
        more.href = tagUrl;
        more.textContent = `View all ${organized.installableCount} installable assets →`;
        card.appendChild(more);

        current.section.appendChild(card);
      })
      .catch(() => {
        if (this.pendingUrl === expandedUrl) this.pendingUrl = null;
      });
  }

  public cleanup(): void {
    this.pendingUrl = null;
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
