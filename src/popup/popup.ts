import {
  detectUserPlatform,
  formatPlatformLabel,
  getSupportedArchitectures,
  normalizeArchitectureOverride,
} from '../core/platform';
import { getMessages, type Messages } from '../core/i18n';
import { loadSettings, saveSettings } from '../core/storage';
import type { Arch, Language, LayoutMode, OS, Settings } from '../types';

async function initPopup(): Promise<void> {
  const [settings, detected] = await Promise.all([loadSettings(), detectUserPlatform()]);

  const platformEl = document.getElementById('detected-platform');
  const enabledToggle = document.getElementById('enabled-toggle') as HTMLInputElement;
  const controlsBody = document.getElementById('controls-body') as HTMLElement;
  const osSelect = document.getElementById('os-select') as HTMLSelectElement;
  const archSelect = document.getElementById('arch-select') as HTMLSelectElement;
  const collapseToggle = document.getElementById('collapse-toggle') as HTMLInputElement;
  const sidebarToggle = document.getElementById('sidebar-toggle') as HTMLInputElement;
  const languageSelect = document.getElementById('language-select') as HTMLSelectElement;
  const layoutButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));
  const saveBadge = document.getElementById('save-badge') as HTMLElement;
  const enabledLabel = document.getElementById('enabled-label') as HTMLLabelElement;
  const labels = document.querySelectorAll<HTMLElement>('[data-i18n]');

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
  };

  const commit = async (partial: Partial<Settings>) => {
    const next = await saveSettings(partial);
    applyUI(next);
    flashSaved();
  };

  applyUI(settings);
  document.body.hidden = false;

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
}

void initPopup();
