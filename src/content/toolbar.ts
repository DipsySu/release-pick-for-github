import type { Arch, LayoutMode, OS, PlatformInfo, Settings } from '../types';
import { getArchLabel, getOsLabel, normalizeArchitectureOverride, PLATFORM_ARCHITECTURES, type SupportedOS } from '../core/platform';
import { saveSettings } from '../core/storage';
import { getMessages, type Messages } from '../core/i18n';
import { ICONS, getOsIcon } from './icons';
import { createPopover } from './popover';

export function platformName({ os, arch }: PlatformInfo, m: Messages = getMessages()): string {
  const chip = os === 'macos' && arch === 'arm64' ? 'Apple Silicon'
    : os === 'macos' && arch === 'x64' ? 'Intel' : getArchLabel(arch, undefined, m);
  return getOsLabel(os, m) + (chip ? ' · ' + chip : '');
}

function button(className: string, label: string, icon?: string) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  if (icon) btn.innerHTML = icon;
  const text = document.createElement('span');
  text.textContent = label;
  btn.append(text);
  return btn;
}

function platformPicker(detected: PlatformInfo, m: Messages) {
  const wrapper = document.createElement('div');
  wrapper.className = 'grp-platform';
  const trigger = button('grp-platform-toggle', '');
  trigger.dataset.grpControl = 'platform';
  const menu = createPopover(trigger, m.targetPlatform, 'left');
  menu.classList.add('grp-platform-menu');
  function option(os: OS | 'auto', arch: Arch | 'auto', name: string) {
    const btn = button('grp-platform-option', name);
    btn.dataset.os = os;
    btn.dataset.arch = arch;
    btn.setAttribute('aria-label', os === 'auto' ? name : getOsLabel(os, m) + ' ' + name);
    btn.addEventListener('click', () => {
      void saveSettings({ osOverride: os, archOverride: arch });
      menu.hidePopover?.();
      trigger.focus({ preventScroll: true });
    });
    return btn;
  }
  const auto = option('auto', 'auto', m.autoPlatform(platformName(detected, m)));
  menu.append(auto);
  for (const [os, chips] of Object.entries(PLATFORM_ARCHITECTURES) as Array<[SupportedOS, readonly Arch[]]>) {
    const line = document.createElement('div');
    line.className = 'grp-platform-line';
    const label = document.createElement('span');
    label.innerHTML = getOsIcon(os);
    label.append(getOsLabel(os, m));
    line.append(label);
    for (const arch of chips) {
      const name = os === 'macos' ? (arch === 'arm64' ? 'Apple Silicon' : 'Intel') : arch;
      line.append(option(os, arch, name));
    }
    menu.append(line);
  }
  wrapper.append(trigger, menu);
  return wrapper;
}

export function createToolbar(detected: PlatformInfo, singleRelease: boolean, m: Messages = getMessages()) {
  const bar = document.createElement('div');
  bar.className = 'grp-toolbar';
  bar.dataset.grpRole = 'toolbar';
  bar.lang = m.lang;
  const brand = document.createElement('span');
  brand.className = 'grp-brand';
  brand.innerHTML = ICONS.spark + '<span>Release Pick</span>';
  const layouts = document.createElement('div');
  layouts.className = 'grp-segmented';
  layouts.setAttribute('role', 'group');
  layouts.setAttribute('aria-label', m.releaseLayout);
  const choices: [LayoutMode, string, string?][] = [
    ['top', m.topCard, ICONS.layoutTop], ['split', m.splitView, ICONS.layoutSplit], ['native', m.native],
  ];
  for (const [layout, name, icon] of choices) {
    const control = button('grp-seg-btn', name, icon);
    control.dataset.layout = layout;
    control.addEventListener('click', () => void saveSettings({ layout }));
    layouts.append(control);
  }
  const settings = button('grp-options', m.releasePickSettings, ICONS.settings);
  settings.title = m.releasePickSettings;
  settings.setAttribute('aria-label', m.releasePickSettings);
  const menu = createPopover(settings, m.releasePickSettings);
  menu.classList.add('grp-settings-menu');
  const addSetting = (key: 'collapseLongNotes' | 'repoSidebarQuickPick', title: string) => {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.dataset.grpControl = key;
    check.addEventListener('change', () => void saveSettings({ [key]: check.checked }));
    label.append(check, title);
    menu.append(label);
  };
  if (!singleRelease) addSetting('collapseLongNotes', m.collapseLongNotes);
  addSetting('repoSidebarQuickPick', m.quickPickOnHome);
  const actions = document.createElement('div');
  actions.className = 'grp-toolbar-right';
  actions.append(layouts, settings, menu);
  bar.append(brand, platformPicker(detected, m), actions);
  return bar;
}

export function syncToolbar(bar: HTMLElement, settings: Settings, target: PlatformInfo, m = getMessages(settings.language)) {
  bar.lang = m.lang;
  const trigger = bar.querySelector<HTMLButtonElement>('.grp-platform-toggle')!;
  const label = platformName(target, m);
  if (trigger.dataset.label !== label) {
    trigger.dataset.label = label;
    trigger.setAttribute('aria-label', m.targetPlatformLabel(label));
    trigger.innerHTML = getOsIcon(target.os) + '<span></span>' + ICONS.chevronDown;
    trigger.querySelector('span')!.textContent = label;
  }
  const automatic = settings.osOverride === 'auto'
    && normalizeArchitectureOverride(target.os, settings.archOverride) === 'auto';
  for (const btn of bar.querySelectorAll<HTMLButtonElement>('.grp-platform-option')) {
    const selected = automatic
      ? btn.dataset.os === 'auto'
      : btn.dataset.os === target.os && btn.dataset.arch === target.arch;
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const btn of bar.querySelectorAll<HTMLButtonElement>('.grp-seg-btn')) {
    const active = btn.dataset.layout === settings.layout;
    btn.classList.toggle('grp-seg-btn--active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const input of bar.querySelectorAll<HTMLInputElement>('.grp-settings-menu input')) {
    input.checked = input.dataset.grpControl === 'collapseLongNotes' ? settings.collapseLongNotes : settings.repoSidebarQuickPick;
  }
}
