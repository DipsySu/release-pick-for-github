import type { Arch, AssetGroup, AssetItem, ClassifiedAsset, GroupKey, OS, OrganizedAssets, PlatformInfo } from '../types';

const GROUP_META: Array<{ key: GroupKey; label: string }> = [
  { key: 'macos', label: 'macOS' },
  { key: 'windows', label: 'Windows' },
  { key: 'linux', label: 'Linux' },
  { key: 'android', label: 'Android' },
  { key: 'ios', label: 'iOS' },
  { key: 'other', label: 'Other' },
  { key: 'meta', label: 'Checksums & Source' },
];

const META_EXTENSIONS = [
  '.sha256sum',
  '.sha512sum',
  '.sha256sums',
  '.sha512sums',
  '.sha256.txt',
  '.sha512.txt',
  '.sha256',
  '.sha512',
  '.sha1',
  '.md5',
  '.sums',
  '.sum',
  '.minisig',
  '.sig',
  '.asc',
  '.gpg',
  '.pem',
  '.pub',
  '.blockmap',
  '.cdx.json',
  '.spdx.json',
  '.spdx',
  '.sbom',
  '.intoto.jsonl',
  '.dsym.zip',
  '.pdb',
  '.nupkg',
];

const FORMAT_LIST: Array<{ suffix: string; label: string }> = [
  { suffix: '.pkg.tar.zst', label: 'pkg.tar.zst' },
  { suffix: '.pkg.tar.xz', label: 'pkg.tar.xz' },
  { suffix: '.msixbundle', label: 'msixbundle' },
  { suffix: '.app.tar.gz', label: 'app.tar.gz' },
  { suffix: '.appimage', label: 'AppImage' },
  { suffix: '.tar.zst', label: 'tar.zst' },
  { suffix: '.tar.gz', label: 'tar.gz' },
  { suffix: '.tar.xz', label: 'tar.xz' },
  { suffix: '.tar.bz2', label: 'tar.bz2' },
  { suffix: '.flatpak', label: 'flatpak' },
  { suffix: '.dmg', label: 'dmg' },
  { suffix: '.pkg', label: 'pkg' },
  { suffix: '.exe', label: 'exe' },
  { suffix: '.msi', label: 'msi' },
  { suffix: '.msix', label: 'msix' },
  { suffix: '.appx', label: 'appx' },
  { suffix: '.deb', label: 'deb' },
  { suffix: '.rpm', label: 'rpm' },
  { suffix: '.snap', label: 'snap' },
  { suffix: '.apk', label: 'apk' },
  { suffix: '.aab', label: 'aab' },
  { suffix: '.ipa', label: 'ipa' },
  { suffix: '.zip', label: 'zip' },
  { suffix: '.7z', label: '7z' },
  { suffix: '.tgz', label: 'tgz' },
  { suffix: '.gz', label: 'gz' },
  { suffix: '.jar', label: 'jar' },
  { suffix: '.whl', label: 'whl' },
];

const CHECKSUM_SUFFIX_RE = /\.(sha256sum|sha512sum|sha256|sha512|sha1|md5|minisig|sig|asc|gpg|blockmap)$/i;

/**
 * Matches token bounded by start/end or non-alphanumeric separators (including camelCase boundaries avoided via lookaround).
 */
function hasToken(name: string, pattern: string): boolean {
  const re = new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?:[^a-z0-9]|$)`, 'i');
  return re.test(name);
}

function detectSource(asset: AssetItem): boolean {
  return asset.href.includes('/archive/refs/tags/') || /^source\s+code\b/i.test(asset.name.trim());
}

function detectMeta(name: string, isSource: boolean): boolean {
  if (isSource) return true;
  const lower = name.toLowerCase();

  if (META_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return true;
  }

  if (
    /^(?:latest(?:-[a-z0-9-]+)?\.ya?ml|releases|checksums?(?:\.[a-z0-9]+)?|sha\d+sums?(?:\.[a-z0-9]+)?|shasums(?:\.[a-z0-9]+)?)$/i.test(
      lower
    )
  ) {
    return true;
  }

  if (hasToken(lower, 'checksums?|sha256sums?|sha512sums?|shasums|sbom|spdx|cyclonedx')) {
    return true;
  }

  // .json files that look like updater/manifest metadata
  if (lower.endsWith('.json') && hasToken(lower, 'latest|update|updater|manifest|checksums?')) {
    return true;
  }

  return false;
}

function detectFormat(name: string, isSource: boolean): string {
  const lower = name.toLowerCase();
  if (isSource) {
    if (lower.includes('tar.gz')) return 'tar.gz';
    if (lower.includes('zip')) return 'zip';
    return 'source';
  }
  for (const entry of FORMAT_LIST) {
    if (lower.endsWith(entry.suffix)) {
      return entry.label;
    }
  }
  // Check trailing double-check extensions like ".sig"
  const lastDot = lower.lastIndexOf('.');
  if (lastDot > 0 && lastDot < lower.length - 1) {
    const ext = lower.slice(lastDot + 1);
    if (ext.length <= 8 && /^[a-z0-9]+$/.test(ext)) {
      return ext;
    }
  }
  return 'file';
}

function detectOS(name: string): OS {
  const lower = name.toLowerCase();

  // Strip trailing checksum/sig extension so "app.dmg.sha256" keeps macOS hint if needed
  const baseName = lower.replace(CHECKSUM_SUFFIX_RE, '');

  // 1. Strong installer/package extension checks first
  if (baseName.endsWith('.dmg') || baseName.endsWith('.pkg') || baseName.endsWith('.app.tar.gz')) {
    return 'macos';
  }
  if (
    baseName.endsWith('.exe') ||
    baseName.endsWith('.msi') ||
    baseName.endsWith('.msix') ||
    baseName.endsWith('.msixbundle') ||
    baseName.endsWith('.appx') ||
    baseName.endsWith('.appxbundle')
  ) {
    return 'windows';
  }
  if (
    baseName.endsWith('.appimage') ||
    baseName.endsWith('.deb') ||
    baseName.endsWith('.rpm') ||
    baseName.endsWith('.flatpak') ||
    baseName.endsWith('.snap') ||
    baseName.endsWith('.pkg.tar.zst') ||
    baseName.endsWith('.pkg.tar.xz')
  ) {
    return 'linux';
  }
  if ((baseName.endsWith('.apk') || baseName.endsWith('.aab')) && !hasToken(baseName, 'alpine')) {
    return 'android';
  }
  if (baseName.endsWith('.ipa')) {
    return 'ios';
  }

  // 2. Token-based checks (specific before generic; avoids "darwin" matching "win" or "emacs" matching "mac")
  if (hasToken(baseName, 'darwin|macos|mac-os|mac_os|macosx|osx|apple-darwin|apple-silicon|apple_silicon')) {
    return 'macos';
  }
  if (hasToken(baseName, 'android|apk-universal|arm64-v8a|armeabi-v7a|armeabi')) {
    return 'android';
  }
  if (hasToken(baseName, 'ios|iphoneos|iphonesimulator')) {
    return 'ios';
  }
  if (hasToken(baseName, 'windows|win64|win32|win-x64|win-arm64|win-x86|msvc|mingw|pc-windows')) {
    return 'windows';
  }
  if (hasToken(baseName, 'linux|ubuntu|debian|fedora|archlinux|alpine|appimage|musl|gnu|unknown-linux')) {
    return 'linux';
  }
  if (hasToken(baseName, 'mac|apple|macOS')) {
    return 'macos';
  }
  if (hasToken(baseName, 'win|winnt')) {
    return 'windows';
  }

  return 'other';
}

function detectArch(name: string): Arch {
  const lower = name.toLowerCase().replace(CHECKSUM_SUFFIX_RE, '');

  if (hasToken(lower, 'universal2?|fat|lipo|all-arch|all_arch')) {
    return 'universal';
  }
  if (hasToken(lower, 'arm64e?|arm64v8a?|arm[-_]64|aarch64|apple-silicon|apple_silicon|silicon')) {
    return 'arm64';
  }
  if (hasToken(lower, 'x86_64|x86-64|x86\\.64|x64|amd64|win64|intel|64bit|64-bit|x86_64-v[234]')) {
    return 'x64';
  }
  // Only interpret bare numbers in a platform suffix (including v2rayN's linux-rhel-64).
  const numeric = lower.match(/(?:^|[^a-z0-9])(?:windows|macos|linux(?:[-_]rhel)?)[-_](64|86)(?=[-_.]|$)/);
  if (numeric) return numeric[1] === '64' ? 'x64' : 'x86';
  if (hasToken(lower, 'arm[-_]?v7[al]?|armhf|armeabi-v7a|armeabi|armv6l?|arm[-_]?32(?:v7a?)?')) {
    return 'armv7';
  }
  if (hasToken(lower, 'i386|i486|i586|i686|ia32|x86|win32|32bit|32-bit')) {
    return 'x86';
  }
  return 'unknown';
}

function detectAuxiliary(name: string, os: OS): boolean {
  // Extensionless zsh completion functions, man pages and desktop integration files.
  if (os === 'other' && /^_[a-z][a-z0-9_-]*$/i.test(name)) return true;
  if (/\.[1-8]\.gz$/i.test(name) || /\.(?:bash|fish|zsh|info|desktop|svg|zsync|terminfo|admx|adml)$/i.test(name)) return true;

  // Symbol archives and Group Policy templates are useful alongside an installer.
  if (/\.(?:zip|7z|tar\.(?:gz|xz|zst)|tgz)$/i.test(name) &&
      hasToken(name, 'symbols|debug[-_]?symbols|group[-_]?policy[-_]?object[-_]?files|admx')) return true;

  // Restrict update markers to archive suffixes. Names like "delta-linux-x64"
  // and "system-update-helper.exe" can themselves be full applications.
  return /[-_.](?:update(?:-only)?|delta|patch)\.(?:zip|7z|tar\.(?:gz|xz|zst)|tgz)$/i.test(name);
}

export function classifyAsset(asset: AssetItem): ClassifiedAsset {
  const isSource = detectSource(asset);
  const isMeta = detectMeta(asset.name, isSource);
  const format = detectFormat(asset.name, isSource);
  const os = isSource ? 'other' : detectOS(asset.name);
  const arch = isSource ? 'unknown' : detectArch(asset.name);

  return {
    ...asset,
    os,
    arch,
    format,
    isSource,
    isMeta,
    isAuxiliary: !isMeta && detectAuxiliary(asset.name, os),
    isRecommended: false,
    score: 0,
  };
}

function getFormatBonus(os: OS, format: string, lowerName: string): number {
  const fmt = format.toLowerCase();
  let bonus = 0;

  switch (os) {
    case 'macos':
      if (fmt === 'dmg') bonus += 30;
      else if (fmt === 'pkg') bonus += 24;
      else if (fmt === 'zip' || fmt === 'tar.gz' || fmt === 'tgz') bonus += 12;
      break;
    case 'windows':
      if (fmt === 'msi' || fmt === 'exe') bonus += 30;
      else if (fmt === 'msix' || fmt === 'msixbundle' || fmt === 'appx') bonus += 20;
      else if (fmt === 'zip' || fmt === '7z') bonus += 14;
      if (hasToken(lowerName, 'setup|installer|install')) bonus += 6;
      if (hasToken(lowerName, 'portable')) bonus += 2;
      break;
    case 'linux':
      if (fmt === 'appimage') bonus += 28;
      else if (fmt === 'deb') bonus += 24;
      else if (fmt === 'rpm') bonus += 20;
      else if (fmt === 'flatpak') bonus += 18;
      else if (fmt === 'snap') bonus += 15;
      else if (fmt === 'tar.gz' || fmt === 'tar.xz' || fmt === 'tar.zst' || fmt === 'tgz') bonus += 14;
      break;
    case 'android':
      if (fmt === 'apk') bonus += 30;
      else if (fmt === 'aab') bonus += 12;
      break;
    case 'ios':
      if (fmt === 'ipa') bonus += 30;
      break;
    default:
      if (fmt === 'zip' || fmt === 'tar.gz') bonus += 6;
  }

  return bonus;
}

function isCli(name: string): boolean {
  return hasToken(name, 'cli') && !hasToken(name, 'gui');
}

function getAuxiliaryPenalty(lowerName: string): number {
  let penalty = 0;
  if (hasToken(lowerName, 'debug|dbg|symbols|dsym')) penalty += 35;
  if (hasToken(lowerName, 'updater|update-only|delta|patch')) penalty += 30;
  if (hasToken(lowerName, 'headless|server|daemon|service')) penalty += 15;
  if (hasToken(lowerName, 'manpage|completions?|terminfo|bindings|metainfo|appdata')) penalty += 30;
  if (isCli(lowerName)) penalty += 8;
  if (hasToken(lowerName, 'webapi')) penalty += 18;
  if (hasToken(lowerName, 'aot')) penalty += 8;
  // Desktop archives are valid applications. Keep them close to the generic
  // archive while allowing the unqualified full package to win a tie.
  if (hasToken(lowerName, 'desktop')) penalty += 2;
  // Slightly deprioritize self-contained .NET variants when standard installer exists, keep reasonable
  if (hasToken(lowerName, 'core|lite|minimal|slim')) penalty += 4;
  return penalty;
}

function computeScore(asset: ClassifiedAsset, target: PlatformInfo): number {
  if (asset.isSource || asset.isMeta || asset.isAuxiliary) return -1;
  if (target.os === 'other') return -1;
  if (asset.os !== target.os) return -1;

  let score = 100;
  const lower = asset.name.toLowerCase();
  // A plain installer may omit the CPU entirely. A named CPU we cannot match
  // must never be treated as an architecture-neutral download.
  if (asset.arch === 'unknown' && hasToken(lower,
    'arm(?:v?\\d+[a-z0-9]*)?|aarch\\d+|riscv\\d*[a-z]*|(?:ppc|powerpc)\\d*(?:le)?|s390x?|loong(?:arch)?64|mips(?:64)?(?:el)?|sparc(?:64)?'
  )) return 0;

  if (target.arch === 'unknown') {
    if (asset.arch === 'universal') score += 35;
    else if (asset.arch === 'unknown') score += 20;
    else if (asset.arch === 'x64' || asset.arch === 'arm64') score += 15;
  } else if (asset.arch === target.arch) {
    score += 50;
  } else if (asset.arch === 'universal') {
    score += 45;
  } else if (asset.arch === 'unknown') {
    score += 25;
  } else if (
    (target.os === 'macos' && target.arch === 'arm64' && asset.arch === 'x64') ||
    (target.os === 'windows' && target.arch === 'x64' && asset.arch === 'x86')
  ) {
    // Compatible via Rosetta 2 / WoW64
    score += 5;
  } else {
    // Incompatible architecture (e.g., arm64 binary on x64 host, armv7 on x64)
    return 0;
  }

  score += getFormatBonus(asset.os, asset.format, lower);
  score -= getAuxiliaryPenalty(lower);

  return score;
}

export function organizeAssets(assets: AssetItem[], target: PlatformInfo): OrganizedAssets {
  const classified = assets.map((a) => classifyAsset(a));

  // Map base filename -> checksum file href for pairing standalone checksum/sig assets
  const metaByLowerName = new Map<string, ClassifiedAsset>();
  for (const item of classified) {
    if (item.isMeta && !item.isSource) {
      metaByLowerName.set(item.name.toLowerCase(), item);
    }
  }

  for (const item of classified) {
    if (item.isMeta || item.isSource) continue;
    const base = item.name.toLowerCase();
    for (const ext of ['.sha256', '.sha256sum', '.sha512', '.sha1', '.asc', '.sig', '.minisig']) {
      const candidate = metaByLowerName.get(base + ext);
      if (candidate) {
        item.checksumAssetUrl = candidate.href;
        break;
      }
    }
  }

  // Score every item for the target platform
  for (const item of classified) {
    item.score = computeScore(item, target);
  }

  // Select top 1..3 recommended items (score >= 100, within 35 points of max score)
  const eligible = classified.filter((item) => item.score >= 100);
  // Prefer the ordinary app over a same-architecture CLI even when only the
  // CLI ships as an executable. CLI-only releases keep their original scores.
  const bestApp = new Map<Arch, number>();
  for (const item of eligible) {
    if (!isCli(item.name)) bestApp.set(item.arch, Math.max(bestApp.get(item.arch) ?? 0, item.score));
  }
  for (const item of eligible) {
    const appScore = bestApp.get(item.arch);
    if (appScore !== undefined && isCli(item.name)) item.score = Math.min(item.score, appScore - 1);
  }
  eligible.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  const recommended: ClassifiedAsset[] = [];
  if (eligible.length > 0) {
    const maxScore = eligible[0].score;
    for (const item of eligible) {
      if (recommended.length >= 3) break;
      if (item.score >= 100 && maxScore - item.score <= 35) {
        item.isRecommended = true;
        recommended.push(item);
      }
    }
  }

  // Bucket into ordered groups
  const buckets = new Map<GroupKey, ClassifiedAsset[]>();
  for (const meta of GROUP_META) {
    buckets.set(meta.key, []);
  }

  for (const item of classified) {
    const key: GroupKey = item.isMeta || item.isSource ? 'meta' : item.os;
    buckets.get(key)!.push(item);
  }

  const groups: AssetGroup[] = [];
  for (const meta of GROUP_META) {
    const items = buckets.get(meta.key)!;
    if (items.length === 0) continue;

    if (meta.key !== 'meta') {
      const sortTarget: PlatformInfo =
        meta.key === target.os
          ? target
          : {
              os: meta.key === 'other' ? 'other' : meta.key,
              arch: 'unknown',
            };
      items.sort((a, b) => {
        if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1;
        const sa = sortTarget === target ? a.score : computeScore(a, sortTarget);
        const sb = sortTarget === target ? b.score : computeScore(b, sortTarget);
        if (sa !== sb) return sb - sa;
        return a.name.localeCompare(b.name);
      });
    } else {
      // Put Source code last inside meta group
      items.sort((a, b) => {
        if (a.isSource !== b.isSource) return a.isSource ? 1 : -1;
        return a.name.localeCompare(b.name);
      });
    }

    groups.push({ key: meta.key, label: meta.label, items });
  }

  const metaCount = buckets.get('meta')!.length;
  const auxiliaryCount = classified.filter((a) => a.isAuxiliary).length;

  return {
    all: classified,
    recommended,
    groups,
    installableCount: classified.length - metaCount - auxiliaryCount,
    metaCount,
    auxiliaryCount,
  };
}
