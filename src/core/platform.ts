import type { Arch, OS, PlatformInfo, Settings } from '../types';
import { getMessages } from './i18n';

export const PLATFORM_ARCHITECTURES = {
  macos: ['arm64', 'x64'],
  windows: ['x64', 'arm64', 'x86'],
  linux: ['x64', 'arm64', 'armv7', 'x86'],
  android: ['arm64', 'armv7', 'x64', 'x86'],
  ios: ['arm64'],
} as const satisfies Record<Exclude<OS, 'other'>, readonly Arch[]>;

export type SupportedOS = keyof typeof PLATFORM_ARCHITECTURES;

export function getSupportedArchitectures(os: OS): readonly Arch[] {
  return os === 'other' ? [] : PLATFORM_ARCHITECTURES[os];
}

export function normalizeArchitectureOverride(os: OS, arch: Arch | 'auto'): Arch | 'auto' {
  return arch !== 'auto' && getSupportedArchitectures(os).includes(arch) ? arch : 'auto';
}

interface NavigatorUAData {
  platform?: string;
  getHighEntropyValues?(hints: string[]): Promise<{
    platform?: string;
    architecture?: string;
    bitness?: string;
  }>;
}

const OS_LABELS: Record<SupportedOS, string> = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
};

export function getOsLabel(os: OS, m = getMessages()): string {
  return os === 'other' ? m.other : OS_LABELS[os];
}

export function getArchLabel(arch: Arch, os?: OS, m = getMessages()): string {
  if (arch === 'arm64' && os === 'macos') {
    return 'Apple Silicon (arm64)';
  }
  if (arch === 'x64' && os === 'macos') {
    return 'Intel (x64)';
  }
  if (arch === 'unknown') return '';
  return arch === 'universal' ? m.universal : arch;
}

export function formatPlatformLabel(platform: PlatformInfo, m = getMessages()): string {
  const osLabel = getOsLabel(platform.os, m);
  const archLabel = getArchLabel(platform.arch, platform.os, m);
  return archLabel ? `${osLabel} · ${archLabel}` : osLabel;
}

function mapPlatformName(raw: string): OS | null {
  const p = raw.toLowerCase();
  if (p.includes('mac') || p.includes('darwin')) return 'macos';
  if (p.includes('win')) return 'windows';
  if (p.includes('android')) return 'android';
  if (p.includes('ios') || p.includes('iphone') || p.includes('ipad')) return 'ios';
  if (p.includes('linux') || p.includes('cros') || p.includes('x11')) return 'linux';
  return null;
}

function detectFromUA(): PlatformInfo {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const ua = nav?.userAgent ?? '';
  const platform = nav?.platform ?? '';
  const combined = `${platform} ${ua}`.toLowerCase();

  let os: OS = 'other';
  if (/iphone|ipad|ipod/.test(combined)) {
    os = 'ios';
  } else if (/android/.test(combined)) {
    os = 'android';
  } else if (/mac os x|macintosh|macintel|macppc|mac68k/.test(combined)) {
    os = 'macos';
  } else if (/win64|win32|wow64|windows/.test(combined)) {
    os = 'windows';
  } else if (/linux|x11|cros/.test(combined)) {
    os = 'linux';
  }

  let arch: Arch = 'unknown';
  if (/arm64|aarch64/.test(combined)) {
    arch = 'arm64';
  } else if (/armv7|armhf/.test(combined)) {
    arch = 'armv7';
  } else if (/x86_64|x64|win64|wow64|amd64/.test(combined)) {
    arch = 'x64';
  } else if (/i386|i686|win32/.test(combined) && os !== 'macos') {
    arch = 'x86';
  } else if (os === 'macos') {
    // Chrome/Safari often freeze macOS UA string to "Intel Mac OS X".
    // Leave unknown unless high-entropy Client Hints or explicit ARM token gives certainty.
    arch = 'unknown';
  }

  return { os, arch };
}

export async function detectUserPlatform(): Promise<PlatformInfo> {
  const fallback = detectFromUA();
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { userAgentData?: NavigatorUAData }) : undefined;
  const uaData = nav?.userAgentData;

  if (!uaData?.getHighEntropyValues) {
    return fallback;
  }

  try {
    const hints = await uaData.getHighEntropyValues(['platform', 'architecture', 'bitness']);
    const mappedOs = hints.platform ? mapPlatformName(hints.platform) : null;
    const os: OS = mappedOs ?? fallback.os;

    const rawArch = (hints.architecture ?? '').toLowerCase();
    const bitness = (hints.bitness ?? '').trim();

    let arch: Arch = fallback.arch;
    if (rawArch === 'arm') {
      if (bitness === '64' || os === 'macos' || os === 'ios') {
        arch = 'arm64';
      } else if (bitness === '32') {
        arch = 'armv7';
      } else {
        arch = 'arm64';
      }
    } else if (rawArch === 'x86') {
      if (bitness === '64') {
        arch = 'x64';
      } else if (bitness === '32') {
        arch = 'x86';
      } else {
        arch = fallback.arch;
      }
    }

    return { os, arch };
  } catch {
    return fallback;
  }
}

export function resolveTargetPlatform(detected: PlatformInfo, settings: Settings): PlatformInfo {
  const os: OS = settings.osOverride === 'auto' ? detected.os : settings.osOverride;
  let arch: Arch;
  const archOverride = normalizeArchitectureOverride(os, settings.archOverride);
  if (archOverride !== 'auto') {
    arch = archOverride;
  } else if (settings.osOverride !== 'auto' && settings.osOverride !== detected.os) {
    // Switching OS manually without specifying arch: do not leak host arch into another OS
    // unless it's clearly compatible; neutral 'unknown' shows all common installers fairly.
    arch = 'unknown';
  } else {
    arch = detected.arch;
  }
  return { os, arch };
}
