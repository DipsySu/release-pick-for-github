import { detectUserPlatform, formatPlatformLabel } from '../core/platform';
import { loadSettings, saveSettings } from '../core/storage';
import type { Arch, LayoutMode, OS, Settings } from '../types';

async function initPopup(): Promise<void> {
  const [settings, detected] = await Promise.all([loadSettings(), detectUserPlatform()]);

  const platformEl = document.getElementById('detected-platform');
  const enabledToggle = document.getElementById('enabled-toggle') as HTMLInputElement;
  const controlsBody = document.getElementById('controls-body') as HTMLElement;
  const osSelect = document.getElementById('os-select') as HTMLSelectElement;
  const archSelect = document.getElementById('arch-select') as HTMLSelectElement;
  const collapseToggle = document.getElementById('collapse-toggle') as HTMLInputElement;
  const sidebarToggle = document.getElementById('sidebar-toggle') as HTMLInputElement;
  const layoutButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));
  const saveBadge = document.getElementById('save-badge') as HTMLElement;

  let badgeTimer: number | undefined;
  const flashSaved = () => {
    saveBadge.classList.add('save-badge--visible');
    if (badgeTimer) window.clearTimeout(badgeTimer);
    badgeTimer = window.setTimeout(() => {
      saveBadge.classList.remove('save-badge--visible');
    }, 1100);
  };

  if (platformEl) {
    platformEl.textContent = `Detected: ${formatPlatformLabel(detected)}`;
  }

  const applyUI = (s: Settings) => {
    enabledToggle.checked = s.enabled;
    controlsBody.classList.toggle('section--disabled', !s.enabled);
    osSelect.value = s.osOverride;
    archSelect.value = s.archOverride;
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

  enabledToggle.addEventListener('change', () => {
    void commit({ enabled: enabledToggle.checked });
  });

  for (const btn of layoutButtons) {
    btn.addEventListener('click', () => {
      void commit({ layout: btn.dataset.layout as LayoutMode });
    });
  }

  osSelect.addEventListener('change', () => {
    void commit({ osOverride: osSelect.value as OS | 'auto' });
  });

  archSelect.addEventListener('change', () => {
    void commit({ archOverride: archSelect.value as Arch | 'auto' });
  });

  collapseToggle.addEventListener('change', () => {
    void commit({ collapseLongNotes: collapseToggle.checked });
  });

  sidebarToggle.addEventListener('change', () => {
    void commit({ repoSidebarQuickPick: sidebarToggle.checked });
  });
}

void initPopup();
