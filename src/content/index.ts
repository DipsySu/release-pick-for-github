import './styles.css';
import { detectUserPlatform } from '../core/platform';
import { RepoPlatform, repositoryKey, type PlatformHandler } from '../core/repo-platform';
import { isOrphaned, loadSettings, onSettingsChanged } from '../core/storage';
import { ReleasePageController } from './release-page';
import { RepoSidebarController } from './repo-sidebar';

const routeOf = ({ pathname, search }: Location | URL) => pathname + search;

async function init(): Promise<void> {
  const platforms = new RepoPlatform();
  const [initialSettings, detected] = await Promise.all([
    loadSettings(), detectUserPlatform(), platforms.load().catch(() => undefined),
  ]);
  let settings = initialSettings;
  let lastRoute = routeOf(window.location);
  let leaving = false;
  let retired = false;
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
    const { pathname } = window.location;
    // Turbo fires render and load for one visit. An anchor click within a
    // changelog should also keep the same panels, queries and split width.
    const route = routeOf(window.location);
    const moved = route !== lastRoute;
    lastRoute = route;
    if (moved) {
      leaving = false;
      // Without its extension this script cannot save anything. What is on screen
      // still works, but the next pages are left as GitHub made them.
      retired ||= isOrphaned();
    }
    if (moved || retired) cleanup();
    if (retired) {
      mo.disconnect();
      return;
    }
    if (moved && platforms.visit(pathname)) {
      refresh();
      return;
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

  // Catch streamed React sidebar content and SPA route transitions
  const mo = new MutationObserver(scheduleCheck);

  // Initial mount
  runForCurrentPage();

  // GitHub Turbo / PJAX navigation events
  const navEvents = ['turbo:load', 'turbo:render', 'turbo:frame-load', 'pjax:end'];
  for (const evt of navEvents) {
    document.addEventListener(evt, runForCurrentPage);
  }
  // Turbo announces a visit before it copies the page it leaves. It also copies the
  // page when an anchor on it is followed, but does not announce that: the page stays.
  document.addEventListener('turbo:visit', (event) => {
    const url = (event as CustomEvent<{ url?: string } | null>).detail?.url;
    leaving = !url || routeOf(new URL(url, window.location.href)) !== lastRoute;
  });
  document.addEventListener('turbo:before-cache', () => {
    if (leaving) cleanup();
  });
  window.addEventListener('popstate', scheduleCheck);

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
