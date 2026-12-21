import './styles.css';
import { detectUserPlatform } from '../core/platform';
import { RepoPlatform, repositoryKey, type PlatformHandler } from '../core/repo-platform';
import { loadSettings, onSettingsChanged } from '../core/storage';
import { ReleasePageController } from './release-page';
import { RepoSidebarController } from './repo-sidebar';

async function init(): Promise<void> {
  const platforms = new RepoPlatform();
  const [initialSettings, detected] = await Promise.all([
    loadSettings(), detectUserPlatform(), platforms.load().catch(() => undefined),
  ]);
  let settings = initialSettings;
  let lastRoute = window.location.pathname + window.location.search;
  platforms.visit(window.location.pathname);
  const state = () => platforms.resolve(detected, settings);
  const refresh = () => {
    const { target } = state();
    releaseCtrl.update(settings, detected, target);
    sidebarCtrl.update(settings, target);
  };
  const apply: PlatformHandler = async (action) => {
    if (state().repo !== repositoryKey(location.pathname)) return;
    await platforms.apply(action, state());
    refresh();
  };
  const releaseCtrl = new ReleasePageController(settings, detected, state().target, { state, apply });
  const sidebarCtrl = new RepoSidebarController(settings, state().target);

  // The popup can address the active tab without requesting access to its URL.
  globalThis.chrome?.runtime?.onMessage?.addListener((message, _sender, respond) => {
    const current = state();
    if (!current.repo || current.repo !== repositoryKey(location.pathname)) return;
    if (message?.type === 'grp:platform') respond(current);
    if (message?.type === 'grp:reset' && message.repo === current.repo && message.source === current.source) {
      void apply('reset').then(() => respond(state()), () => respond(state()));
      return true;
    }
  });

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
      if (platforms.visit(pathname)) {
        refresh();
        return;
      }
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

  platforms.listen(refresh);
  // Live settings updates from popup or inline toolbar
  onSettingsChanged((next) => {
    settings = next;
    refresh();
  });
}

// Guard against duplicate injection
const win = window as Window & { __GRP_INITIALIZED__?: boolean };
if (!win.__GRP_INITIALIZED__) {
  win.__GRP_INITIALIZED__ = true;
  void init();
}
