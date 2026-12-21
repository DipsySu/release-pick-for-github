import './styles.css';
import { detectUserPlatform, resolveTargetPlatform } from '../core/platform';
import { loadSettings, onSettingsChanged } from '../core/storage';
import type { PlatformInfo, Settings } from '../types';
import { ReleasePageController } from './release-page';
import { RepoSidebarController } from './repo-sidebar';

async function init(): Promise<void> {
  const [initialSettings, detected] = await Promise.all([loadSettings(), detectUserPlatform()]);

  let settings: Settings = initialSettings;
  let target: PlatformInfo = resolveTargetPlatform(detected, settings);
  let lastRoute = window.location.pathname + window.location.search;

  const releaseCtrl = new ReleasePageController(settings, detected, target);
  const sidebarCtrl = new RepoSidebarController(settings, target);

  const cleanup = () => {
    releaseCtrl.cleanup();
    sidebarCtrl.cleanup();
  };

  const runForCurrentPage = () => {
    const { pathname, search } = window.location;
    // Turbo fires render and load for one visit. An anchor click within a
    // changelog should also keep the same panels, queries and split width.
    const route = pathname + search;
    if (route !== lastRoute) {
      lastRoute = route;
      cleanup();
    }

    if (releaseCtrl.isReleasesUrl(pathname)) {
      releaseCtrl.mount();
    } else if (sidebarCtrl.isRepoHomeUrl(pathname)) {
      sidebarCtrl.tryInject();
    }
  };

  let debounceTimer: number | undefined;
  const scheduleCheck = () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(runForCurrentPage, 150);
  };

  // Initial mount
  runForCurrentPage();

  // GitHub Turbo / PJAX navigation events
  const navEvents = ['turbo:load', 'turbo:render', 'turbo:frame-load', 'pjax:end'];
  for (const evt of navEvents) {
    document.addEventListener(evt, runForCurrentPage);
  }
  document.addEventListener('turbo:before-cache', cleanup);
  window.addEventListener('popstate', scheduleCheck);

  // Catch streamed React sidebar content and SPA route transitions
  const mo = new MutationObserver(scheduleCheck);
  mo.observe(document.documentElement, { childList: true, subtree: true });

  // Live settings updates from popup or inline toolbar
  onSettingsChanged((next) => {
    settings = next;
    target = resolveTargetPlatform(detected, settings);
    releaseCtrl.update(settings, detected, target);
    sidebarCtrl.update(settings, target);
  });
}

// Guard against duplicate injection
const win = window as Window & { __GRP_INITIALIZED__?: boolean };
if (!win.__GRP_INITIALIZED__) {
  win.__GRP_INITIALIZED__ = true;
  void init();
}
