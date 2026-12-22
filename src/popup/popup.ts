import {
  detectUserPlatform,
  formatPlatformLabel,
  getSupportedArchitectures,
  normalizeArchitectureOverride,
} from '../core/platform';
import { getMessages, type Messages } from '../core/i18n';
import type { PlatformState } from '../core/repo-platform';
import { loadSettings, saveSettings } from '../core/storage';
import type { Arch, Language, LayoutMode, OS, Settings } from '../types';

function isPlatformState(value: unknown): value is PlatformState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<PlatformState>;
  return typeof state.repo === 'string'
    && (state.source === 'temporary' || state.source === 'pinned' || state.source === 'global')
    && !!state.target && typeof state.target.os === 'string' && typeof state.target.arch === 'string';
}

function activeTabId(): Promise<number | null> {
  const tabs = globalThis.chrome?.tabs;
  if (!tabs) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      tabs.query({ active: true, currentWindow: true }, (items) => {
        if (chrome.runtime.lastError) return resolve(null);
        resolve(items[0]?.id ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

function sendPlatformMessage(tabId: number, message: object): Promise<PlatformState | null> {
  const tabs = globalThis.chrome?.tabs;
  if (!tabs) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      tabs.sendMessage(tabId, message, (response: unknown) => {
        if (chrome.runtime.lastError || !isPlatformState(response)) return resolve(null);
        resolve(response);
      });
    } catch {
      resolve(null);
    }
  });
}

async function initPopup(): Promise<void> {
  const [settings, detected] = await Promise.all([loadSettings(), detectUserPlatform()]);

  const platformEl = document.getElementById('detected-platform');
  const enabledToggle = document.getElementById('enabled-toggle') as HTMLInputElement;
  const controlsBody = document.getElementById('controls-body') as HTMLElement;
  const osSelect = document.getElementById('os-select') as HTMLSelectElement;
  const archSelect = document.getElementById('arch-select') as HTMLSelectElement;
  const collapseToggle = document.getElementById('collapse-toggle') as HTMLInputElement;
  const sidebarToggle = document.getElementById('sidebar-toggle') as HTMLInputElement;
  const repoPlatform = document.getElementById('repo-platform') as HTMLElement;
  const repoPlatformStatus = document.getElementById('repo-platform-status') as HTMLElement;
  const repoPlatformAction = document.getElementById('repo-platform-action') as HTMLButtonElement;
  const platformAnnouncement = document.getElementById('platform-announcement') as HTMLElement;
  const languageSelect = document.getElementById('language-select') as HTMLSelectElement;
  const layoutButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));
  const saveBadge = document.getElementById('save-badge') as HTMLElement;
  const enabledLabel = document.getElementById('enabled-label') as HTMLLabelElement;
  const labels = document.querySelectorAll<HTMLElement>('[data-i18n]');
  let platformState: PlatformState | null = null;
  let platformTabId: number | null = null;

  let badgeTimer: number | undefined;
  const flashSaved = () => {
    saveBadge.classList.add('save-badge--visible');
    if (badgeTimer) window.clearTimeout(badgeTimer);
    badgeTimer = window.setTimeout(() => {
      saveBadge.classList.remove('save-badge--visible');
    }, 1100);
  };

  const renderArchitectureOptions = (os: OS | 'auto', selected: Arch | 'auto', autoLabel: string) => {
    const platform = os === 'auto' ? detected.os : os;
    archSelect.replaceChildren(new Option(autoLabel, 'auto'));
    for (const arch of getSupportedArchitectures(platform)) {
      archSelect.add(new Option(arch, arch));
    }
    archSelect.value = normalizeArchitectureOverride(platform, selected);
  };

  const applyUI = (s: Settings) => {
    const m = getMessages(s.language);
    document.documentElement.lang = m.lang;
    for (const label of labels) {
      const key = label.dataset.i18n as keyof Messages;
      const text = m[key];
      if (typeof text === 'string') label.textContent = text;
    }
    if (platformEl) platformEl.textContent = m.detected(formatPlatformLabel(detected, m));
    enabledLabel.title = m.enableExtension;
    enabledToggle.setAttribute('aria-label', m.enableReleasePick);
    languageSelect.value = s.language;
    if (!languageSelect.value) languageSelect.value = 'auto';
    enabledToggle.checked = s.enabled;
    controlsBody.classList.toggle('section--disabled', !s.enabled);
    controlsBody.inert = !s.enabled;
    osSelect.value = s.osOverride;
    renderArchitectureOptions(s.osOverride, s.archOverride, m.auto);
    collapseToggle.checked = s.collapseLongNotes;
    sidebarToggle.checked = s.repoSidebarQuickPick;
    for (const btn of layoutButtons) {
      const active = btn.dataset.layout === s.layout;
      btn.classList.toggle('seg-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    renderPlatformNotice(m);
  };

  function renderPlatformNotice(m: Messages) {
    if (!platformState || platformState.source === 'global') {
      repoPlatform.hidden = true;
      return;
    }
    const platform = formatPlatformLabel(platformState.target, m);
    repoPlatformStatus.textContent = platformState.source === 'temporary'
      ? m.temporaryPlatform(platform)
      : m.pinnedPlatform(platform);
    repoPlatformAction.textContent = platformState.source === 'pinned'
      ? m.unpinPlatform
      : platformState.pinned ? m.restorePinned : m.restoreDefault;
    repoPlatform.hidden = false;
  }

  const commit = async (partial: Partial<Settings>) => {
    const next = await saveSettings(partial);
    platformAnnouncement.textContent = ''; // Another platform may apply now.
    applyUI(next);
    flashSaved();
  };

  applyUI(settings);
  document.body.hidden = false;

  void activeTabId().then(async (tabId) => {
    if (tabId === null) return;
    const state = await sendPlatformMessage(tabId, { type: 'grp:platform' });
    if (!state) return;
    platformTabId = tabId;
    platformState = state;
    renderPlatformNotice(getMessages(languageSelect.value as Language));
  });

  enabledToggle.addEventListener('change', () => {
    void commit({ enabled: enabledToggle.checked });
  });

  for (const btn of layoutButtons) {
    btn.addEventListener('click', () => {
      void commit({ layout: btn.dataset.layout as LayoutMode });
    });
  }

  osSelect.addEventListener('change', () => {
    const os = osSelect.value as OS | 'auto';
    const arch = os === 'auto' ? 'auto' : normalizeArchitectureOverride(os, archSelect.value as Arch | 'auto');
    renderArchitectureOptions(os, arch, getMessages(languageSelect.value as Language).auto);
    void commit({ osOverride: os, archOverride: arch });
  });

  archSelect.addEventListener('change', () => {
    const os = osSelect.value as OS | 'auto';
    const arch = normalizeArchitectureOverride(os === 'auto' ? detected.os : os, archSelect.value as Arch | 'auto');
    void commit({ archOverride: arch });
  });

  collapseToggle.addEventListener('change', () => {
    void commit({ collapseLongNotes: collapseToggle.checked });
  });

  sidebarToggle.addEventListener('change', () => {
    void commit({ repoSidebarQuickPick: sidebarToggle.checked });
  });

  languageSelect.addEventListener('change', () => {
    void commit({ language: languageSelect.value as Language });
  });

  // Disabling the button instead would drop the keyboard focus it holds.
  let resetting = false;
  repoPlatformAction.addEventListener('click', async ({ detail }) => {
    const state = platformState;
    // The second half of a double click finds the button's next action, which would unpin the platform as well.
    if (!state || platformTabId === null || resetting || detail > 1) return;
    resetting = true;
    const next = await sendPlatformMessage(platformTabId, { type: 'grp:reset', repo: state.repo, source: state.source });
    resetting = false;
    if (!next) return;
    platformState = next;
    const m = getMessages(languageSelect.value as Language);
    renderPlatformNotice(m);
    if (!repoPlatform.hidden) return;
    // The button is gone. Continue at the setting that applies now, and say which platform that is.
    osSelect.focus();
    platformAnnouncement.textContent = m.targetPlatformLabel(formatPlatformLabel(next.target, m));
  });
}

void initPopup();
