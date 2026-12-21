import type { Arch, LayoutMode, OS, PlatformInfo, Settings } from '../types';
import { getOsLabel, normalizeArchitectureOverride, PLATFORM_ARCHITECTURES, type SupportedOS } from '../core/platform';
import { saveSettings } from '../core/storage';
import { ICONS, getOsIcon } from './icons';
import { createPopover } from './popover';

export function platformName({ os, arch }: PlatformInfo): string {
  const chip = os === 'macos' && arch === 'arm64' ? 'Apple Silicon'
    : os === 'macos' && arch === 'x64' ? 'Intel' : arch;
  return getOsLabel(os) + (chip === 'unknown' ? '' : ' · ' + chip);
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

function platformPicker(detected: PlatformInfo) {
  const wrapper = document.createElement('div');
  wrapper.className = 'grp-platform';
  const trigger = button('grp-platform-toggle', '');
  trigger.dataset.grpControl = 'platform';
  const menu = createPopover(trigger, 'Target platform', 'left');
  menu.classList.add('grp-platform-menu');
  function option(os: OS | 'auto', arch: Arch | 'auto', name: string) {
    const btn = button('grp-platform-option', name);
    btn.dataset.os = os;
    btn.dataset.arch = arch;
    btn.setAttribute('aria-label', os === 'auto' ? name : getOsLabel(os) + ' ' + name);
    btn.addEventListener('click', () => {
      void saveSettings({ osOverride: os, archOverride: arch });
      menu.hidePopover?.();
      trigger.focus({ preventScroll: true });
    });
    return btn;
  }
  const auto = option('auto', 'auto', 'Auto · ' + platformName(detected));
  menu.append(auto);
  for (const [os, chips] of Object.entries(PLATFORM_ARCHITECTURES) as Array<[SupportedOS, readonly Arch[]]>) {
    const line = document.createElement('div');
    line.className = 'grp-platform-line';
    const label = document.createElement('span');
    label.innerHTML = getOsIcon(os);
    label.append(getOsLabel(os));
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

export function createToolbar(detected: PlatformInfo, singleRelease: boolean) {
  const bar = document.createElement('div');
  bar.className = 'grp-toolbar';
  bar.dataset.grpRole = 'toolbar';
  const brand = document.createElement('span');
  brand.className = 'grp-brand';
  brand.innerHTML = ICONS.spark + '<span>Release Pick</span>';
  const layouts = document.createElement('div');
  layouts.className = 'grp-segmented';
  layouts.setAttribute('role', 'group');
  layouts.setAttribute('aria-label', 'Release layout');
  const choices: [LayoutMode, string, string?][] = [
    ['top', 'Top Card', ICONS.layoutTop], ['split', 'Split View', ICONS.layoutSplit], ['native', 'Native'],
  ];
  for (const [layout, name, icon] of choices) {
    const control = button('grp-seg-btn', name, icon);
    control.dataset.layout = layout;
    control.addEventListener('click', () => void saveSettings({ layout }));
    layouts.append(control);
  }
  const settings = button('grp-options', 'Release Pick settings', ICONS.settings);
  settings.title = 'Release Pick settings';
  const menu = createPopover(settings, 'Release Pick settings');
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
  if (!singleRelease) addSetting('collapseLongNotes', 'Collapse long release notes');
  addSetting('repoSidebarQuickPick', 'Quick pick on repository home');
  const actions = document.createElement('div');
  actions.className = 'grp-toolbar-right';
  actions.append(layouts, settings, menu);
  bar.append(brand, platformPicker(detected), actions);
  return bar;
}

export function syncToolbar(bar: HTMLElement, settings: Settings, target: PlatformInfo) {
  const trigger = bar.querySelector<HTMLButtonElement>('.grp-platform-toggle')!;
  const label = platformName(target);
  if (trigger.dataset.label !== label) {
    trigger.dataset.label = label;
    trigger.setAttribute('aria-label', 'Target platform, ' + label);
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
