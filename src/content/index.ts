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
  let lastHref = window.location.href;

  const releaseCtrl = new ReleasePageController(settings, detected, target);
  const sidebarCtrl = new RepoSidebarController(settings, target);

  const runForCurrentPage = (forceReset = false) => {
    const pathname = window.location.pathname;
    if (forceReset) {
      releaseCtrl.cleanup();
      sidebarCtrl.cleanup();
    }

    if (releaseCtrl.isReleasesUrl(pathname)) {
      sidebarCtrl.cleanup();
      releaseCtrl.mount();
    } else if (sidebarCtrl.isRepoHomeUrl(pathname)) {
      releaseCtrl.cleanup();
      sidebarCtrl.tryInject();
    } else {
      releaseCtrl.cleanup();
      sidebarCtrl.cleanup();
    }
  };

  let debounceTimer: number | undefined;
  const scheduleCheck = () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      const urlChanged = window.location.href !== lastHref;
      if (urlChanged) {
        lastHref = window.location.href;
        runForCurrentPage(true);
      } else {
        runForCurrentPage(false);
      }
    }, 150);
  };

  // Initial mount
  runForCurrentPage(false);

  // GitHub Turbo / PJAX navigation events
  const navEvents = ['turbo:load', 'turbo:render', 'turbo:frame-load', 'pjax:end', 'popstate'];
  for (const evt of navEvents) {
    document.addEventListener(evt, () => {
      lastHref = window.location.href;
      runForCurrentPage(evt === 'turbo:load' || evt === 'popstate');
    });
  }

  // Catch streamed React sidebar content and SPA route transitions
  const mo = new MutationObserver(() => {
    scheduleCheck();
  });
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
