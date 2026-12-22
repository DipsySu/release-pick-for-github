export type OS = 'macos' | 'windows' | 'linux' | 'android' | 'ios' | 'other';

export type Arch = 'arm64' | 'x64' | 'x86' | 'armv7' | 'armv6' | 'armv5' | 'universal' | 'unknown';

export type LayoutMode = 'top' | 'split' | 'native';

export type Language = 'auto' | 'en' | 'zh-CN' | 'zh-TW';

export type GroupKey = 'macos' | 'windows' | 'linux' | 'android' | 'ios' | 'other' | 'meta';

export interface PlatformInfo {
  os: OS;
  arch: Arch;
}

export interface Settings {
  enabled: boolean;
  language: Language;
  layout: LayoutMode;
  osOverride: OS | 'auto';
  archOverride: Arch | 'auto';
  collapseLongNotes: boolean;
  repoSidebarQuickPick: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  language: 'auto',
  layout: 'top',
  osOverride: 'auto',
  archOverride: 'auto',
  collapseLongNotes: true,
  repoSidebarQuickPick: true,
};

export interface AssetItem {
  name: string;
  href: string;
  size: string;
  digest?: string;
  updatedAt?: string;
}

export interface ClassifiedAsset extends AssetItem {
  os: OS;
  arch: Arch;
  /** The CPUs a file names when `arch` cannot say it: several of them, or none that a platform here uses. */
  cpus?: Arch[];
  format: string;
  isSource: boolean;
  isMeta: boolean;
  isAuxiliary: boolean;
  isRecommended: boolean;
  score: number;
  checksumAssetUrl?: string;
}

export interface AssetGroup {
  key: GroupKey;
  items: ClassifiedAsset[];
}

export interface OrganizedAssets {
  all: ClassifiedAsset[];
  recommended: ClassifiedAsset[];
  groups: AssetGroup[];
  installableCount: number;
  metaCount: number;
  auxiliaryCount: number;
}
