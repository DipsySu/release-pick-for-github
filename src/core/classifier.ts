import type { Arch, AssetGroup, AssetItem, ClassifiedAsset, GroupKey, OS, OrganizedAssets, PlatformInfo } from '../types';

const GROUP_ORDER: GroupKey[] = ['macos', 'windows', 'linux', 'android', 'ios', 'other', 'meta'];

/** Extensions added to the name of the file they describe: checksums, signatures and build records. */
const SIDECAR_RE = new RegExp(
  '\\.(?:(?:sha\\d*|md5|b[23])(?:sums?)?|sums?|checksums?|dgst|digest|' +
    'minisig|sig|asc|gpg|gpgsig|pem|crt|cert|pub|proof|cosign\\.bundle|' +
    'sigstore(?:\\.json)?|provenance(?:\\.json)?|intoto\\.jsonl|' +
    'blockmap|buildinfo|changes|dsc)(?:\\.txt)?$',
  'i'
);

const DEBUG_OR_PACKAGE_RE = /\.(?:dsym\.zip|pdb|nupkg)$/;
const DOCUMENT_RE = /\.(?:txt|md|jsonl?|ya?ml|xml|csv|html?|pdf|rdf)$/;

const FORMAT_LIST: Array<{ suffix: string; label: string }> = [
  { suffix: '.pkg.tar.zst', label: 'pkg.tar.zst' },
  { suffix: '.pkg.tar.xz', label: 'pkg.tar.xz' },
  { suffix: '.msixbundle', label: 'msixbundle' },
  { suffix: '.appxbundle', label: 'appxbundle' },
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

/** Matches a whole word, bounded by the start, the end or anything other than a letter or a digit. */
function word(pattern: string, flags = 'i'): RegExp {
  return new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`, flags);
}

function hasToken(name: string, pattern: string): boolean {
  return word(pattern).test(name);
}

const CHECKSUM_LIST = word('checksums?|sha256sums?|sha512sums?|shasums\\d*');
// Programs use these words too, as in "sbom-tool-linux-x64" or "b3sum_linux_x64". They only mark a record
// at the end of a name, such as "tool-sbom.tar.gz" and "MD5SUMS", or anywhere in the name of a document.
const HASH_NAMES = 'sha[-_]?\\d*|md5|b[23]|blake\\d*';
const RECORD_NAME_RE = new RegExp(
  `(?<![a-z0-9])(?:(?:${HASH_NAMES}|sha2-\\d+)[-_]?sums|(?:sha\\d*|md5)sum|sbom|spdx|cyclonedx)` +
    '(?:\\.(?:zip|7z|tgz|gz|tar(?:\\.[a-z0-9]+)?))?$'
);
const RECORD_WORD = word(`hash(?:es)?|(?:${HASH_NAMES})(?:[-_]?sums?)?|sums|attestations?|s?bom|spdx|cyclonedx|cdx`);
const UPDATE_WORD = word('latest|update|updater|manifest|appcast');
// Update manifests of electron-builder, such as latest.yml, beta-mac.yml or oss-latest-linux.yml.
const CHANNEL_MANIFEST_RE =
  /^(?:(?:[a-z0-9]+-)?latest|stable|alpha|beta|rc|dev|canary|nightly|next)(?:-[a-z0-9_-]+)?\.ya?ml$/;

function detectSource(asset: AssetItem): boolean {
  return asset.href.includes('/archive/refs/tags/') || /^source\s+code\b/i.test(asset.name.trim());
}

function detectMeta(name: string, isSource: boolean): boolean {
  if (isSource) return true;
  const lower = name.toLowerCase();
  if (SIDECAR_RE.test(lower) || DEBUG_OR_PACKAGE_RE.test(lower)) return true;
  if (/^(?:releases(?:-[\w-]+)?|cosign\.bundle)$/.test(lower) || CHECKSUM_LIST.test(lower) || CHANNEL_MANIFEST_RE.test(lower)) return true;
  if (RECORD_NAME_RE.test(lower)) return true;
  if (!DOCUMENT_RE.test(lower)) return false;
  // A JSON record named after a download, such as "tool-linux-x64.tar.gz.json".
  const described = lower.replace(/\.jsonl?$/, '');
  if (described !== lower && FORMAT_LIST.some(({ suffix }) => described.endsWith(suffix))) return true;
  return RECORD_WORD.test(lower) || (/\.(?:json|xml)$/.test(lower) && UPDATE_WORD.test(lower));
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

// A bare number after a separator can also start a version, as in "arm-7.5.3" (but not in "arm-7.7z").
const NOT_A_VERSION = '(?!\\.\\d(?!z))';
const OS_NAMES = 'darwin|macosx?|osx|mac|windows|win|mingw|linux|(?:free|open|net)bsd';
// "winx64" and "linuxarmhf" join a CPU to a system. Unmistakable CPU names may follow any word, as in
// "SetupArm64", except where "arm" ends that word: "swarm64" and "pycharm64" are 64-bit builds.
const JOINED_CPU_RE = new RegExp(
  `(?<=(?<![a-z0-9])(?:${OS_NAMES}))(?:x64|x86|arm(?:32|hf|v?[5-7])|i[3-6]86|386)` +
    '|(?<=[a-z])(?:(?<!ch|sw|al|[fhw])arm64|aarch64|amd64|x86_64|x(?:64|86)(?=\\.(?:apk|aab)$))',
  'g'
);

/** Drops a checksum or signature extension and splits joined names: "linuxarm64" becomes "linux-arm64". */
function normalizeName(name: string): string {
  return name.toLowerCase().replace(SIDECAR_RE, '').replace(JOINED_CPU_RE, '-$&');
}

const OTHER_OS = word('(?:free|open|net|dragonfly)bsd\\d*|solaris\\d*|sunos|illumos|aix|qnx|openwrt');
const MACOS = word('darwin(?:64)?|mac[-_]?os(?:x)?(?:64)?|osx(?:64)?|apple[-_]?silicon');
const ANDROID = word('android(?:eabi)?\\d*');
const ANDROID_ABI = word('arm64-v8a|armeabi(?:-v7a)?|apk-universal');
const IOS = word('ios|iphoneos|iphonesimulator');
const WINDOWS = word(
  'windows(?:32|64)?|win(?:32|64|86)|win[-_](?:x?64|x?86|32|amd64|arm64|aarch64)|msvc|mingw(?:32|64)?'
);
const LINUX = word('linux(?:32|64|86)?|ubuntu|debian|fedora|archlinux|alpine|appimage|(?:musl|gnu)(?:eabi(?:hf)?)?');
// Alpine packages share the ".apk" extension with Android apps. An app may have "linux" in its own name.
const ALPINE_PACKAGE = new RegExp(
  `${word('alpine\\d*|musl').source}|(?<![a-z0-9])linux[-_.](?:amd64|x64|x86|i[3-6]86|386|arm|aarch|ppc|powerpc|s390|riscv|loong|mips)|` +
    // No Android device has these CPUs. A version comes before "386", so that it is not one itself.
    '(?:\\d[-_]386|[-_.](?:ppc64le|s390x|loong(?:arch)?64))\\.apk$'
);

const namesAndroid = (name: string) => ANDROID.test(name) || ANDROID_ABI.test(name);

function detectOS(name: string): OS {
  // 1. Installers that exist on one system only
  if (/\.(?:dmg|app\.tar\.gz)$/.test(name)) return 'macos';
  if (/\.(?:exe|msi|(?:msix|appx)(?:bundle)?)$/.test(name)) return 'windows';
  if (/iphoneos.*\.deb$/.test(name)) return 'other'; // Only jailbroken iPhones can install Debian packages.
  if (/\.(?:appimage|deb|flatpak|snap)$/.test(name)) return 'linux';
  if (name.endsWith('.ipa')) return 'ios';
  if (name.endsWith('.aab')) return 'android';

  // 2. Extensions shared by several systems. FreeBSD and Solaris also use ".pkg", OpenWrt also uses ".apk".
  if (OTHER_OS.test(name)) return 'other';
  if (name.endsWith('.apk')) return !namesAndroid(name) && ALPINE_PACKAGE.test(name) ? 'linux' : 'android';
  if (name.endsWith('.pkg')) return 'macos';
  if (/\.(?:rpm|pkg\.tar\.(?:zst|xz))$/.test(name)) return 'linux';

  // 3. Named systems, specific before generic ("aarch64-linux-android", "x86_64-pc-windows-gnu")
  if (MACOS.test(name)) return 'macos';
  if (ANDROID.test(name)) return 'android';
  if (IOS.test(name)) return 'ios';
  if (WINDOWS.test(name)) return 'windows';
  if (LINUX.test(name)) return 'linux';
  if (hasToken(name, 'mac(?:64)?|apple')) return 'macos';
  if (hasToken(name, 'win|winnt')) return 'windows';
  if (/\.app\.(?:.+\.)?zip$/.test(name)) return 'macos'; // A packed app bundle, such as "Maccy.app.zip".

  // 4. Android ABI names say nothing next to a named system, as in "linux-arm64-v8a"
  return ANDROID_ABI.test(name) ? 'android' : 'other';
}

const armVersion = (n: number) =>
  `arm(?:32|hf)?v?${n}[a-z]*|arm(?:32|hf)?[-_]v?${n}(?:[a-z]+|${NOT_A_VERSION})`;

// Each match is removed before the next CPU is tested, so "x86_64" is not read as "x86" as well.
const CPU_NAMES: Array<[Arch, RegExp]> = ([
  // Another word can follow, as in "SetupArm64Preview" and "arm64ec". "arm64be" is a different CPU.
  ['arm64', `arm[-_]?64(?:[-_]?v8a?|[-_]?bit|(?!(?:be|eb)(?![a-z0-9]))[a-z]+)?|armv8a?|arm[-_]v8(?:a|${NOT_A_VERSION})|` +
    'aarch[-_]?64(?!_be)|apple[-_. ]?silicon|woa64'],
  ['x64', 'x86[-_.]?64(?:[-_]?v[1-4]|[-_]?bit)?|(?:x|amd)64(?:v[1-4]|[-_]?bit)?'],
  ['armv6', armVersion(6)],
  ['armv5', armVersion(5)],
  ['armv7', `${armVersion(7)}|armhfp?|arm[-_]hf|arm32|arm[-_]32${NOT_A_VERSION}|armeabi(?:[-_]?v7a?)?`],
  ['x86', 'i[3-6]86|ia32|x86(?:[-_]32)?|x32'],
] as Array<[Arch, string]>).map(([arch, names]) => [arch, word(names, 'g')]);

// CPUs that no supported platform uses, and 32-bit ARM builds that do not say which version they need. Compilers for
// them run on ordinary computers, as in "gcc-toolchain-mips64-win64.zip".
const OTHER_CPU = word(
  '(?:arm(?:el|eb|be\\d*|v?\\d+[a-z0-9]*)?|aarch\\d+|riscv\\d*[a-z]*|(?:ppc|powerpc)(?:64)?(?:le|el)?|s390x?|' +
    'loong(?:arch)?\\d*|mips(?:32|64)?(?:r\\d)?(?:el|le|eb|be)?|sparc(?:64|v9)?|ia64|m68k)(?!.*[-_.]win(?:32|64)(?![a-z0-9]))'
);

const osBits = (bits: string) =>
  `(?:${OS_NAMES})(?:${bits})|(?:${OS_NAMES}|linux[-_]rhel)[-_](?:${bits})${NOT_A_VERSION}`;

// Vague names. "win32-x64" is a 64-bit build, so these only count when no CPU is named.
const VAGUE_CPU_NAMES: Array<[Arch, RegExp]> = [
  ['x64', word(`${osBits('64')}|[a-z]*setup64|64[-_]?bit|intel`)],
  ['x86', word(`${osBits('32|86')}|[a-z]*setup32|32[-_]?bit|(?<=[-_])386${NOT_A_VERSION}`)],
  ['arm64', word('silicon|(?<=mac[-_]?os[-_])apple')],
];
// "macos-13-m1" and "app-m1.dmg" are Apple silicon builds. "app-1.0-m1.dmg" and "macos-1.4-m1" are milestones.
const APPLE_M_SERIES = /(?:(?:mac(?:osx?)?|osx|darwin)[-_.]?(?:\d+[-_.])?|(?<=[a-z])[-_.])m[1-5](?![a-z0-9])/;

function detectArch(name: string, os: OS): Pick<ClassifiedAsset, 'arch' | 'cpus'> {
  if (hasToken(name, 'universal2?|fat|lipo|all-arch|all_arch')) return { arch: 'universal' };

  const cpus: Arch[] = [];
  let rest = name;
  for (const [arch, names] of CPU_NAMES) {
    const next = rest.replace(names, '-');
    // On a Mac, "x86" stands for Intel. Its 32-bit builds are called "i386".
    if (next !== rest) cpus.push(os === 'macos' && arch === 'x86' && hasToken(rest, 'x86') ? 'x64' : arch);
    rest = next;
  }
  if (cpus.length > 1) return { arch: 'universal', cpus };
  if (cpus.length) return { arch: cpus[0] };
  if (OTHER_CPU.test(name)) return { arch: 'unknown', cpus: [] };

  const vague = VAGUE_CPU_NAMES.find(([, names]) => names.test(name))?.[0];
  if (vague) return { arch: vague };
  if (os === 'macos' && APPLE_M_SERIES.test(name)) return { arch: 'arm64' };
  return { arch: /\.(?:msix|appx)bundle$/.test(name) ? 'universal' : 'unknown' };
}

function detectAuxiliary(name: string, os: OS): boolean {
  // Extensionless zsh completion functions, man pages and desktop integration files.
  if (os === 'other' && /^_[a-z][a-z0-9_-]*$/i.test(name)) return true;
  if (/\.[1-8]\.gz$/i.test(name) || /\.(?:bash|fish|zsh|info|desktop|svg|zsync|terminfo|admx|adml)$/i.test(name)) return true;

  // Documents, binary patches and source packages are never the download itself, even if they name a system.
  if (DOCUMENT_RE.test(name.toLowerCase()) || /\.(?:bsdiff|delta|mar|ddeb|src\.rpm|(?:orig|debian)\.tar\.[a-z0-9]+)$/i.test(name)) return true;

  // Debug symbols, libraries for developers and Group Policy templates are useful alongside an installer.
  if (hasToken(name, 'dbgsym|debug[-_]?(?:symbols?|syms?|info|source)')) return true;
  if (/\.(?:zip|7z|tar\.(?:gz|xz|zst)|tgz)$/i.test(name) &&
      hasToken(name, 'symbols|pdbs|pdb(?=\\.(?:zip|7z|t)|-\\d)|dsyms?|debugimage|(?:static|shared)[-_]libs?|group[-_]?policy[-_]?object[-_]?files|admx')) return true;

  // Restrict update markers to archive suffixes. Names like "delta-linux-x64"
  // and "system-update-helper.exe" can themselves be full applications.
  return /[-_.](?:update(?:-only)?|delta|patch)\.(?:zip|7z|tar\.(?:gz|xz|zst)|tgz)$/i.test(name);
}

export function classifyAsset(asset: AssetItem): ClassifiedAsset {
  const isSource = detectSource(asset);
  const isMeta = detectMeta(asset.name, isSource);
  const format = detectFormat(asset.name, isSource);
  const normalized = normalizeName(asset.name);
  const os = isSource ? 'other' : detectOS(normalized);
  const cpu: Pick<ClassifiedAsset, 'arch' | 'cpus'> = isSource ? { arch: 'unknown' } : detectArch(normalized, os);

  return {
    ...asset,
    os,
    ...cpu,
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
      if (hasToken(lowerName, 'app')) bonus += 1; // An app bundle, next to the same program for the command line.
      break;
    case 'windows':
      if (fmt === 'msi' || fmt === 'exe') bonus += 30;
      else if (/^(?:msix|appx)(?:bundle)?$/.test(fmt)) bonus += 20;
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
      else if (fmt === 'apk') bonus -= 2; // Only for Alpine, unlike a plain binary.
      break;
    case 'android':
      if (fmt === 'apk') bonus += 30;
      else if (fmt === 'aab') bonus += 12;
      // Builds for watches, TVs, cars and rooted devices do not suit an ordinary phone.
      if (hasToken(lowerName, 'wear(?:os)?|watch|(?:android)?tv|leanback|automotive|(?<!non?[-_])root(?:ed)?')) bonus -= 6;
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
  if (hasToken(lowerName, 'updater|update-only|patch')) penalty += 30;
  if (hasToken(lowerName, 'headless|server|daemon|service')) penalty += 15;
  if (hasToken(lowerName, 'manpage|completions?|terminfo|bindings|metainfo|appdata')) penalty += 30;
  // Editor extensions and npm packages come after the program itself.
  if (isCli(lowerName) || lowerName.endsWith('.vsix') || hasToken(lowerName, 'npm')) penalty += 8;
  if (hasToken(lowerName, 'webapi')) penalty += 18;
  if (hasToken(lowerName, 'aot')) penalty += 8;
  // Desktop archives are valid applications. Keep them close to the generic
  // archive while allowing the unqualified full package to win a tie.
  if (hasToken(lowerName, 'desktop')) penalty += 2;
  // Slightly deprioritize self-contained .NET variants when standard installer exists, keep reasonable
  if (hasToken(lowerName, 'core|lite|minimal|slim')) penalty += 4;
  return penalty;
}

/** How well a build suits the CPU of the target, or null when it cannot run there. */
function archBonus({ arch, cpus, format }: Pick<ClassifiedAsset, 'arch' | 'cpus' | 'format'>, target: PlatformInfo): number | null {
  if (cpus) {
    // The name lists its CPUs. The file suits only those, however generic "universal" or "unknown" sounds.
    const bonuses = cpus.map((cpu) => archBonus({ arch: cpu, format }, target)).filter((bonus) => bonus !== null);
    if (!bonuses.length) return null;
    // Without a CPU to match, an installer for several of them is the safer choice. Other files can be tools
    // that run on one CPU and build for another.
    return target.arch === 'unknown' && format.endsWith('bundle') ? 35 : Math.min(45, Math.max(...bonuses));
  }
  if (target.arch === 'unknown') {
    if (arch === 'universal') return 35;
    if (arch === 'unknown') return 20;
    // Without a CPU to match, start with the usual one for the system.
    const usual = target.os === 'windows' || target.os === 'linux' ? 'x64' : 'arm64';
    return arch === usual ? 16 : arch === 'x64' || arch === 'arm64' ? 15 : 0;
  }
  if (arch === target.arch) return 50;
  if (arch === 'universal') return 45;
  // A Windows installer that names no CPU is made for ordinary PCs. It comes before an archive that names one.
  if (arch === 'unknown') return target.os === 'windows' && target.arch === 'x64' && /^(?:exe|msi)$/.test(format) ? 35 : 25;
  // ARMv7 runs ARMv6 builds. ARMv5 ones often expect a different set of system libraries.
  if (target.arch === 'armv7' && arch === 'armv6') return 30;
  if (target.arch === 'armv7' && arch === 'armv5') return 5;
  // Rosetta 2 and WoW64
  if (target.os === 'macos' && target.arch === 'arm64' && arch === 'x64') return 5;
  if (target.os === 'windows' && target.arch === 'x64' && arch === 'x86') return 5;
  return null;
}

function computeScore(asset: ClassifiedAsset, target: PlatformInfo): number {
  if (asset.isSource || asset.isMeta || asset.isAuxiliary) return -1;
  if (target.os === 'other') return -1;
  if (asset.os !== target.os) return -1;

  const bonus = archBonus(asset, target);
  if (bonus === null) return 0;

  const lower = asset.name.toLowerCase();
  return 100 + bonus + getFormatBonus(asset.os, asset.format, lower) - getAuxiliaryPenalty(lower);
}

function isNamedAfterRepository(asset: AssetItem): boolean {
  const compact = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const repo = asset.href.match(/\/([^/]+)\/releases\/download\//)?.[1] ?? '';
  return compact(asset.name).startsWith(compact(repo));
}

// The version of what a build needs, as in "Ubuntu-22.04" or "gnu.2.17". Unlike the program, an older one is better here.
const REQUIRED_VERSION = /(?<![a-z])(?:mac(?:os)?|osx|darwin|ubuntu|debian|fedora|el|gnu|glibc|cuda|rocm)[-_.]?\d[\d.]*/gi;

/** Orders files of several versions in one release from new to old. */
function compareVersions(a: string, b: string): number {
  const version = (name: string) => name.replace(REQUIRED_VERSION, '').match(/\d+(?:\.\d+)+/)?.[0] ?? '';
  return version(b).localeCompare(version(a), 'en', { numeric: true });
}

/**
 * Orders equal scores: files named after the repository, then the plainest name, then the newest version, then
 * alphabetically. Add-ons and special builds spell out what is different about them. Digits do not count for that.
 * Neither does "github", which marks the build that is meant for these releases.
 */
function compareNames(a: ClassifiedAsset, b: ClassifiedAsset): number {
  const letters = (asset: ClassifiedAsset) => asset.name.replace(/(?:mac)?osx/gi, 'macos').replace(/github|[^a-z]/gi, '').length;
  return Number(isNamedAfterRepository(b)) - Number(isNamedAfterRepository(a))
    || letters(a) - letters(b) || compareVersions(a.name, b.name) || a.name.localeCompare(b.name);
}

// Files that can verify a download, strongest first.
const CHECKSUM_EXTENSIONS = [
  '.sha256', '.sha256sum', '.sha256.txt', '.sha512', '.sha512sum', '.sha512.txt', '.sha384', '.dgst',
  '.sha1', '.sha1sum', '.asc', '.sig', '.minisig',
];

export function organizeAssets(assets: AssetItem[], target: PlatformInfo): OrganizedAssets {
  const organized = organizeFor(assets, target);
  // Windows on Arm also runs programs for x64 and x86, only slower. Offer them when there is nothing else.
  if (organized.recommended.length || target.os !== 'windows' || target.arch !== 'arm64') return organized;
  return organizeFor(assets, { os: 'windows', arch: 'x64' });
}

function organizeFor(assets: AssetItem[], target: PlatformInfo): OrganizedAssets {
  const classified = assets.map((a) => classifyAsset(a));

  // "tool_1.0_x86_64.apk" could be for Android, but not next to "tool_1.0_ppc64le.apk" or "tool_1.0_i386.deb".
  const apks = classified.filter((item) => item.format === 'apk');
  const alpine = classified.filter((item) => item.format === 'apk' ? item.os === 'linux' : /_i386\.deb$/.test(item.name))
    .map((item) => item.name.replace(/[a-z0-9]+(?:_64)?\.(?:apk|deb)$/i, ''));
  // Likewise, "app-arm.apk" and "Monoarm.apk" are for 32-bit ARM next to "app-arm64.apk" and "Monoarm64.apk".
  const arm32 = new Set(apks.filter(({ name }) => /arm64/i.test(name)).map(({ name }) => name.replace(/(?<=arm)64/i, '')));
  for (const item of apks) {
    if (item.os !== 'android') continue;
    if (!namesAndroid(item.name.toLowerCase()) && alpine.some((prefix) => prefix && item.name.startsWith(prefix))) {
      item.os = 'linux';
    } else if (arm32.has(item.name)) {
      item.arch = 'armv7';
      delete item.cpus;
    }
  }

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
    for (const ext of CHECKSUM_EXTENSIONS) {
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
  eligible.sort((a, b) => b.score - a.score || compareNames(a, b));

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
  for (const key of GROUP_ORDER) {
    buckets.set(key, []);
  }

  for (const item of classified) {
    const key: GroupKey = item.isMeta || item.isSource ? 'meta' : item.os;
    buckets.get(key)!.push(item);
  }

  const groups: AssetGroup[] = [];
  for (const key of GROUP_ORDER) {
    const items = buckets.get(key)!;
    if (items.length === 0) continue;

    if (key !== 'meta') {
      const sortTarget: PlatformInfo =
        key === target.os
          ? target
          : {
              os: key,
              arch: 'unknown',
            };
      items.sort((a, b) => {
        if (a.isRecommended !== b.isRecommended) return a.isRecommended ? -1 : 1;
        const sa = sortTarget === target ? a.score : computeScore(a, sortTarget);
        const sb = sortTarget === target ? b.score : computeScore(b, sortTarget);
        return sb - sa || compareNames(a, b);
      });
    } else {
      // Put Source code last inside meta group
      items.sort((a, b) => {
        if (a.isSource !== b.isSource) return a.isSource ? 1 : -1;
        return a.name.localeCompare(b.name);
      });
    }

    groups.push({ key, items });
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
