import { describe, expect, it } from 'vitest';
import { classifyAsset, organizeAssets } from '../src/core/classifier';
import type { Arch, AssetItem, OS, PlatformInfo } from '../src/types';

function mk(name: string, owner = 'org', repo = 'app', tag = 'v1.0.0'): AssetItem {
  if (name.startsWith('Source code')) {
    const ext = name.includes('tar.gz') ? 'tar.gz' : 'zip';
    return {
      name,
      href: `/${owner}/${repo}/archive/refs/tags/${tag}.${ext}`,
      size: '',
    };
  }
  return {
    name,
    href: `/${owner}/${repo}/releases/download/${tag}/${name}`,
    size: '12 MB',
  };
}

function pick(names: string[], os: OS, arch: Arch, repo = 'org/app'): string[] {
  const [owner, name] = repo.split('/');
  return organizeAssets(names.map((n) => mk(n, owner, name)), { os, arch } as PlatformInfo).recommended.map((a) => a.name);
}

describe('classifyAsset', () => {
  it('avoids false positive OS/arch matches on tricky substrings', () => {
    const emacs = classifyAsset(mk('emacs-29.4.tar.gz'));
    expect(emacs.os).toBe('other');

    const darwin = classifyAsset(mk('tool-darwin-arm64.tar.gz'));
    expect(darwin.os).toBe('macos');
    expect(darwin.arch).toBe('arm64');

    const alarm = classifyAsset(mk('alarm-linux-x86_64.tar.gz'));
    expect(alarm.os).toBe('linux');
    expect(alarm.arch).toBe('x64');

    const alpineApk = classifyAsset(mk('tool-alpine-3.19.apk'));
    expect(alpineApk.os).toBe('linux');

    const androidApk = classifyAsset(mk('app-arm64-v8a.apk'));
    expect(androidApk.os).toBe('android');
    expect(androidApk.arch).toBe('arm64');
    expect(classifyAsset(mk('app-armeabi-v7a.apk')).arch).toBe('armv7');
    expect(classifyAsset(mk('app-arm64v8a.apk')).arch).toBe('arm64');
    expect(classifyAsset(mk('app-arm32v7a.apk')).arch).toBe('armv7');
    expect(classifyAsset(mk('app-arm64v80.apk')).arch).toBe('unknown');
    expect(classifyAsset(mk('LocalSend-1.19.1-windows-arm-64.zip')).arch).toBe('arm64');

    const x8664 = classifyAsset(mk('app-windows-x86_64.exe'));
    expect(x8664.os).toBe('windows');
    expect(x8664.arch).toBe('x64');

    expect(classifyAsset(mk('v2rayN-windows-64.zip')).arch).toBe('x64');
    expect(classifyAsset(mk('v2rayN-windows-86.zip')).arch).toBe('x86');
    expect(classifyAsset(mk('app-linux-x86-64.tar.gz')).arch).toBe('x64');
    expect(classifyAsset(mk('app-windows-x86.64.exe')).arch).toBe('x64');
    expect(classifyAsset(mk('app-linux-64.deb')).arch).toBe('x64');
    expect(classifyAsset(mk('app-macos-64.dmg')).arch).toBe('x64');
    expect(classifyAsset(mk('app-1.64.zip')).arch).toBe('unknown');
  });

  it('does not reject complete applications based on a keyword or a leading underscore', () => {
    for (const name of ['_app-windows-x64.exe', 'delta-linux-x64.tar.gz', 'system-update-helper.exe',
      'update-tool-windows-64.zip', 'tool-windows-64-desktop.zip', 'patch-macos-arm64.dmg']) {
      expect(classifyAsset(mk(name)).isAuxiliary, name).toBe(false);
    }
  });

  it('keeps updates and sidecars accessible even when there is no installer', () => {
    const files = ['tool-windows-64-update.zip', 'tool-windows-64-update.zip.sha256', 'tool.AppImage.zsync'];
    const result = organizeAssets(files.map((name) => mk(name)), { os: 'windows', arch: 'x64' });
    expect(result.recommended).toEqual([]);
    expect(result.all.map((a) => a.name)).toEqual(files);
    expect(result).toMatchObject({ installableCount: 0, auxiliaryCount: 2, metaCount: 1 });
  });

  it('marks checksums, signatures, updater manifests, and source code as meta', () => {
    const metaNames = [
      'app.dmg.sha256',
      'SHA256SUMS',
      'checksums.txt',
      'latest.yml',
      'latest-mac.yml',
      'app.AppImage.sig',
      'app.tar.gz.asc',
      'app.exe.blockmap',
      'app.dSYM.zip',
      'app.pdb',
      'Source code (zip)',
      'Source code (tar.gz)',
    ];

    for (const name of metaNames) {
      const c = classifyAsset(mk(name));
      expect(c.isMeta, `${name} should be meta`).toBe(true);
    }
  });
});

describe('organizeAssets against real-world release catalogs', () => {
  it('recognizes v2rayN RHEL packages and never promotes them to a 32-bit target', () => {
    const files = [
      'v2rayN-linux-rhel-64.rpm', 'v2rayN-linux-rhel-arm64.rpm',
      'v2rayN-linux-64.deb', 'v2rayN-linux-arm64.deb',
    ].map((name) => mk(name));
    expect(classifyAsset(files[0]).arch).toBe('x64');
    for (const arch of ['armv7', 'x86'] as const) {
      const result = organizeAssets(files, { os: 'linux', arch });
      expect(result.recommended).toEqual([]);
      expect(result.groups[0].items).toHaveLength(files.length);
    }
    for (const arch of ['x64', 'arm64'] as const) {
      const result = organizeAssets(files, { os: 'linux', arch });
      expect(result.recommended.map((a) => a.arch)).toEqual([arch, arch]);
    }
  });

  it('distinguishes unsupported CPU labels from an installer with no CPU label', () => {
    const otherCpus = ['riscv64', 'ppc64le', 's390x', 'loongarch64', 'armv8', 'arm64v80'];
    const files = otherCpus.map((arch) => mk('tool-linux-' + arch + '.deb'));
    files.push(mk('tool-linux.deb'));
    const result = organizeAssets(files, { os: 'linux', arch: 'x64' });
    expect(result.recommended.map((a) => a.name)).toEqual(['tool-linux.deb']);
    expect(result.all).toHaveLength(files.length);
    for (const name of ['tool-armv7a.apk', 'tool-arm-v7a.apk', 'tool-arm-32.apk']) {
      expect(classifyAsset(mk(name)).arch).toBe('armv7');
      expect(organizeAssets([mk(name)], { os: 'android', arch: 'arm64' }).recommended).toEqual([]);
    }
  });

  it('frp v0.72.1: never offers MIPS endianness variants as Linux x64 downloads', () => {
    const frp = [
      mk('frp_0.72.1_linux_amd64.tar.gz', 'fatedier', 'frp', 'v0.72.1'),
      mk('frp_0.72.1_linux_mipsle.tar.gz', 'fatedier', 'frp', 'v0.72.1'),
      mk('frp_0.72.1_linux_mips64le.tar.gz', 'fatedier', 'frp', 'v0.72.1'),
    ];
    const result = organizeAssets(frp, { os: 'linux', arch: 'x64' });
    expect(result.recommended.map((a) => a.name)).toEqual(['frp_0.72.1_linux_amd64.tar.gz']);
    const linux = result.groups.find((g) => g.key === 'linux')!;
    expect(linux.items.map((a) => a.name)).toEqual(expect.arrayContaining(frp.map((a) => a.name)));

    const variants = ['mips', 'mipsel', 'mipsle', 'mips64', 'mips64le', 'mips64el', 'mipseb', 'mipsbe', 'mips64be'];
    const files = variants.map((cpu) => mk('tool_linux_' + cpu + '.tar.gz'));
    files.push(mk('tool_linux.tar.gz'));
    const generic = organizeAssets(files, { os: 'linux', arch: 'x64' });
    expect(generic.recommended.map((a) => a.name)).toEqual(['tool_linux.tar.gz']);
    expect(generic.groups.find((g) => g.key === 'linux')!.items).toHaveLength(files.length);
  });

  it('LocalSend: prefers the Windows app over its CLI on the same CPU, but keeps both available', () => {
    const app = mk('LocalSend-1.19.1-windows-arm-64.zip');
    const cli = mk('LocalSend-CLI-1.19.1-windows-arm-64.exe');
    const x64 = mk('LocalSend-1.19.1-windows-x86-64.exe');
    const target = { os: 'windows', arch: 'arm64' } as const;
    const result = organizeAssets([cli, x64, app], target);
    expect(result.recommended.map((a) => a.name)).toEqual([app.name, cli.name]);
    expect(result.groups[0].items[0].name).toBe(app.name);
    expect(organizeAssets([cli, x64], target).recommended[0].name).toBe(cli.name);
    expect(organizeAssets([cli], target).recommended[0].name).toBe(cli.name);
  });

  it('PowerToys: counts only the four installers, keeping symbols and policy templates searchable', () => {
    const support = ['symbols-x64.zip', 'symbols-arm64.zip', 'GroupPolicyObjectFiles-0.103.3501.0.zip'];
    const files = [
      'PowerToysSetup-0.103.3501.0-x64.exe', 'PowerToysSetup-0.103.3501.0-arm64.exe',
      'PowerToysUserSetup-0.103.3501.0-x64.exe', 'PowerToysUserSetup-0.103.3501.0-arm64.exe',
      ...support, 'Source code (zip)', 'Source code (tar.gz)',
    ].map((name) => mk(name));
    const target = { os: 'windows', arch: 'x64' } as const;
    const result = organizeAssets(files, target);
    expect(result).toMatchObject({ installableCount: 4, auxiliaryCount: 3, metaCount: 2 });
    expect(result.all.filter((a) => a.isAuxiliary).map((a) => a.name)).toEqual(support);
    expect(organizeAssets([mk('tool-windows-x64-symbols.zip')], target).recommended).toEqual([]);
    expect(classifyAsset(mk('symbols-editor-windows-x64.exe')).isAuxiliary).toBe(false);
  });

  it('LocalSend: recommends the matching Android APK and keeps other architectures browsable', () => {
    const arm32 = mk('LocalSend-1.19.1-android-arm32v7.apk');
    const arm64 = mk('LocalSend-1.19.1-android-arm64v8.apk');
    const play = mk('LocalSend-1.19.1-android-google-play.apk');
    const x64 = mk('LocalSend-1.19.1-android-x64.apk');
    const assets = [arm32, arm64, play, x64];

    for (const [arch, expected] of [['arm64', arm64], ['armv7', arm32], ['x64', x64]] as const) {
      const result = organizeAssets(assets, { os: 'android', arch });
      expect(result.recommended.map((a) => a.name)).toEqual([expected.name, play.name]);
      expect(result.groups.find((g) => g.key === 'android')?.items).toHaveLength(4);
    }
  });

  it('does not suggest a 32-bit ARM APK for arm64 when the matching APK is missing', () => {
    const target = { os: 'android', arch: 'arm64' } as const;
    const arm32 = mk('app-arm32v7.apk');
    const universal = mk('app-universal.apk');
    expect(organizeAssets([arm32], target).recommended).toEqual([]);
    expect(organizeAssets([arm32, universal], target).recommended.map((a) => a.name)).toEqual([universal.name]);
  });

  it('Alacritty: keeps support files available without calling them installable', () => {
    const assets = [
      mk('alacritty-bindings.5.gz'),
      mk('Alacritty-v0.17.0-installer.msi'),
      mk('Alacritty-v0.17.0-portable.exe'),
      mk('Alacritty-v0.17.0.dmg'),
      mk('_alacritty'),
      mk('alacritty-escapes.7.gz'),
      mk('alacritty-msg.1.gz'),
      mk('alacritty.1.gz'),
      mk('alacritty.5.gz'),
      mk('alacritty.bash'),
      mk('Alacritty.desktop'),
      mk('alacritty.fish'),
      mk('alacritty.info'),
      mk('Alacritty.svg'),
      mk('Source code (zip)'),
      mk('Source code (tar.gz)'),
    ];

    const macOrg = organizeAssets(assets, { os: 'macos', arch: 'arm64' });
    expect(macOrg.recommended[0].name).toBe('Alacritty-v0.17.0.dmg');
    expect(macOrg.recommended.some((a) => a.name.endsWith('.5.gz'))).toBe(false);
    expect(macOrg.installableCount).toBe(3);
    expect(macOrg.auxiliaryCount).toBe(11);
    expect(macOrg.metaCount).toBe(2);
    expect(macOrg.groups.find((g) => g.key === 'other')?.items.map((a) => a.name)).toContain('Alacritty.desktop');

    const winOrg = organizeAssets(assets, { os: 'windows', arch: 'x64' });
    expect(winOrg.recommended.map((a) => a.name)).toContain('Alacritty-v0.17.0-installer.msi');
    expect(winOrg.recommended[0].name).toBe('Alacritty-v0.17.0-installer.msi');
  });

  it('RustDesk: picks exact architecture & pairs standalone sha256', () => {
    const assets = [
      mk('rustdesk-1.5.5-aarch64.dmg'),
      mk('rustdesk-1.5.5-aarch64.dmg.sha256'),
      mk('rustdesk-1.5.5-x86_64.dmg'),
      mk('rustdesk-1.5.5-x86_64.exe'),
      mk('rustdesk-1.5.5-x86_64.msi'),
      mk('rustdesk-1.5.5-x86_64.AppImage'),
      mk('rustdesk-1.5.5-x86_64.deb'),
      mk('rustdesk-1.5.5-universal-signed.apk'),
      mk('Source code (tar.gz)'),
    ];

    const macArm = organizeAssets(assets, { os: 'macos', arch: 'arm64' });
    expect(macArm.recommended[0].name).toBe('rustdesk-1.5.5-aarch64.dmg');
    expect(macArm.recommended[0].checksumAssetUrl).toContain('rustdesk-1.5.5-aarch64.dmg.sha256');
    expect(macArm.recommended.some((a) => a.name.includes('x86_64.dmg'))).toBe(false);

    const macIntel = organizeAssets(assets, { os: 'macos', arch: 'x64' });
    expect(macIntel.recommended[0].name).toBe('rustdesk-1.5.5-x86_64.dmg');
    expect(macIntel.recommended.some((a) => a.name.includes('aarch64.dmg'))).toBe(false);

    const linuxX64 = organizeAssets(assets, { os: 'linux', arch: 'x64' });
    expect(linuxX64.recommended.map((a) => a.name)).toEqual([
      'rustdesk-1.5.5-x86_64.AppImage',
      'rustdesk-1.5.5-x86_64.deb',
    ]);
  });

  it('Clash Verge Rev: hides updater manifests and picks right desktop installer', () => {
    const assets = [
      mk('Clash.Verge_2.6.0_aarch64.dmg'),
      mk('Clash.Verge_2.6.0_x64.dmg'),
      mk('Clash.Verge_2.6.0_aarch64.app.tar.gz'),
      mk('Clash.Verge_2.6.0_aarch64.app.tar.gz.sig'),
      mk('Clash.Verge_2.6.0_x64-setup.exe'),
      mk('Clash.Verge_2.6.0_x64_en-US.msi'),
      mk('Clash.Verge_2.6.0_arm64-setup.exe'),
      mk('Clash.Verge_2.6.0_amd64.deb'),
      mk('Clash.Verge_2.6.0_amd64.AppImage'),
      mk('latest.json'),
      mk('Source code (zip)'),
    ];

    const macArm = organizeAssets(assets, { os: 'macos', arch: 'arm64' });
    expect(macArm.recommended[0].name).toBe('Clash.Verge_2.6.0_aarch64.dmg');
    expect(macArm.groups.find((g) => g.key === 'meta')?.items.some((i) => i.name === 'latest.json')).toBe(true);

    const winX64 = organizeAssets(assets, { os: 'windows', arch: 'x64' });
    expect(winX64.recommended[0].name).toBe('Clash.Verge_2.6.0_x64-setup.exe');
    expect(winX64.recommended.some((i) => i.name.includes('arm64'))).toBe(false);
  });

  it('PowerToys & v2rayN & Scrcpy: picks expected installers cleanly', () => {
    const powertoys = [
      mk('PowerToysSetup-0.102.0-x64.exe'),
      mk('PowerToysSetup-0.102.0-arm64.exe'),
      mk('PowerToysUserSetup-0.102.0-x64.exe'),
      mk('PowerToysUserSetup-0.102.0-arm64.exe'),
      mk('PowerToys-0.102.0-x64.exe.sha256'),
    ];
    const ptWinArm = organizeAssets(powertoys, { os: 'windows', arch: 'arm64' });
    expect(ptWinArm.recommended.every((a) => a.arch === 'arm64')).toBe(true);

    const v2rayN = [
      mk('v2rayN-windows-64-WebAPI-update.zip'),
      mk('v2rayN-windows-64-WebAPI.zip'),
      mk('v2rayN-windows-64-desktop.zip'),
      mk('v2rayN-windows-64.zip'),
      mk('v2rayN-windows-64-desktop-aot.zip'),
      mk('v2rayN-windows-arm64.zip'),
      mk('v2rayN-macos-arm64.dmg'),
      mk('v2rayN-macos-64.dmg'),
      mk('v2rayN-linux-64.deb'),
    ];
    const v2MacArm = organizeAssets(v2rayN, { os: 'macos', arch: 'arm64' });
    expect(v2MacArm.recommended[0].name).toBe('v2rayN-macos-arm64.dmg');

    const v2WinX64 = organizeAssets(v2rayN, { os: 'windows', arch: 'x64' });
    expect(v2WinX64.recommended[0].name).toBe('v2rayN-windows-64.zip');
    expect(v2WinX64.recommended.map((a) => a.name)).not.toContain('v2rayN-windows-64-WebAPI-update.zip');
    expect(v2WinX64.installableCount).toBe(8);
    expect(v2WinX64.auxiliaryCount).toBe(1);
    expect(v2WinX64.recommended[1].name).toBe('v2rayN-windows-64-desktop.zip');

    const scrcpy = [
      mk('scrcpy-macos-aarch64-v5.1.tar.gz'),
      mk('scrcpy-macos-x86_64-v5.1.tar.gz'),
      mk('scrcpy-win64-v5.1.zip'),
      mk('scrcpy-win32-v5.1.zip'),
      mk('scrcpy-linux-x86_64-v5.1.tar.gz'),
      mk('SHA256SUMS.txt'),
    ];
    expect(organizeAssets(scrcpy, { os: 'macos', arch: 'arm64' }).recommended[0].name).toBe(
      'scrcpy-macos-aarch64-v5.1.tar.gz'
    );
    expect(organizeAssets(scrcpy, { os: 'windows', arch: 'x64' }).recommended[0].name).toBe(
      'scrcpy-win64-v5.1.zip'
    );
    expect(organizeAssets(scrcpy, { os: 'linux', arch: 'x64' }).recommended[0].name).toBe(
      'scrcpy-linux-x86_64-v5.1.tar.gz'
    );
  });
});

describe('system names', () => {
  const os = (name: string) => classifyAsset(mk(name)).os;

  it('trusts a named system over an Android ABI name', () => {
    expect(os('Xray-linux-arm64-v8a.zip')).toBe('linux');
    expect(os('Xray-windows-arm64-v8a.zip')).toBe('windows');
    expect(os('Xray-macos-arm64-v8a.zip')).toBe('macos');
    expect(os('Xray-freebsd-arm64-v8a.zip')).toBe('other');
    expect(os('Xray-android-arm64-v8a.zip')).toBe('android');
    expect(os('libcore-arm64-v8a.zip')).toBe('android');
    expect(os('frida-gadget-17.32.1-qnx-armeabi.so.xz')).toBe('other');
    // Only for jailbroken iPhones, so neither a Linux package nor the download for iOS.
    expect(os('radare2_6.2.6_iphoneos-arm64.deb')).toBe('other');
    // A packed Mac app may not say so in any other way.
    expect(os('Maccy.app.zip')).toBe('macos');
    expect(os('osu.app.Intel.zip')).toBe('macos');
    expect(os('tool.app.linux-x64.zip')).toBe('linux');

    const xray = ['Xray-linux-32.zip', 'Xray-linux-64.zip', 'Xray-linux-arm64-v8a.zip', 'Xray-linux-mips32.zip',
      'Xray-windows-32.zip', 'Xray-windows-64.zip', 'Xray-windows-arm64-v8a.zip', 'Xray-android-arm64-v8a.zip'];
    expect(pick(xray, 'linux', 'arm64')).toEqual(['Xray-linux-arm64-v8a.zip']);
    expect(pick(xray, 'windows', 'arm64')).toEqual(['Xray-windows-arm64-v8a.zip']);
    expect(pick(xray, 'android', 'arm64')).toEqual(['Xray-android-arm64-v8a.zip']);
  });

  it('keeps BSD and Solaris packages away from macOS', () => {
    for (const name of ['Sunshine-FreeBSD-15.1-amd64.pkg', 'tool-solaris-amd64.pkg', 'micro-2.0.15-openbsd64.tar.gz']) {
      expect(os(name), name).toBe('other');
    }
    expect(os('quarto-1.11.10-macos.pkg')).toBe('macos');
    expect(os('Solaris-2.1-x64.dmg')).toBe('macos');
    expect(os('dragonfly_amd64.deb')).toBe('linux');
  });

  it('separates Alpine and OpenWrt packages from Android apps', () => {
    const k9s = ['k9s_linux_amd64.apk', 'k9s_linux_arm64.apk', 'k9s_linux_ppc64le.apk', 'k9s_linux_arm64.deb'];
    for (const name of [...k9s, 'chezmoi_2.75.0_linux_musl_amd64.apk', 'tool-musl-x86_64.apk']) expect(os(name), name).toBe('linux');
    expect(pick(k9s, 'android', 'arm64')).toEqual([]);
    expect(pick(k9s, 'linux', 'arm64')).toEqual(['k9s_linux_arm64.deb', 'k9s_linux_arm64.apk']);
    expect(os('sing-box_1.14.10_openwrt_aarch64_generic.apk')).toBe('other');
    for (const name of ['linux-command-library-3.5.9.apk', 'alpine-term-arm64-v8a.apk', 'tool-linux-android.apk', 'app-linux.aab']) {
      expect(os(name), name).toBe('android');
    }
  });

  it('recognizes Alpine packages that name no system by the others in their set', () => {
    const cosign = ['cosign_3.1.7_aarch64.apk', 'cosign_3.1.7_x86_64.apk', 'cosign_3.1.7_ppc64le.apk', 'cosign-linux-arm64', 'cosign_3.1.7_arm64.deb'];
    expect(pick(cosign, 'android', 'arm64')).toEqual([]);
    // Unlike a plain binary, the package only suits Alpine.
    expect(pick(cosign, 'linux', 'arm64')).toEqual([cosign[4], cosign[3], cosign[0]]);
    expect(pick(['tofu_1.13.12_386.apk', 'tofu_1.13.12_arm64.apk'], 'android', 'arm64')).toEqual([]);
    expect(os('sunshine_2026.914.233613_alpine3.24_aarch64.apk')).toBe('linux');
    const gum = ['gum_2.0.2_aarch64.apk', 'gum_2.0.2_x86_64.apk', 'gum_2.0.2_arm64.deb', 'gum_2.0.2_i386.deb'];
    expect(pick(gum, 'android', 'arm64')).toEqual([]);
    expect(pick(gum, 'linux', 'arm64')).toEqual([gum[2], gum[0]]);

    const apps = ['cosign_3.1.7_arm64-v8a.apk', 'SFA-1.14.10-universal.apk'];
    expect(pick([...cosign, ...apps, 'sing-box_1.14.10_linux_aarch64.apk'], 'android', 'arm64')).toEqual(apps);
    expect(os('app-1.2.386.apk')).toBe('android');
    // Linux packages of the same name do not make it a set for Alpine.
    const readest = ['Readest_0.12.26_arm64.apk', 'Readest_0.12.26_armv7.apk', 'Readest_0.12.26_arm64.deb', 'Readest_0.12.26_amd64.deb'];
    expect(pick(readest, 'android', 'arm64')).toEqual([readest[0]]);
    const { groups } = organizeAssets([...cosign, 'cosign_3.1.7_openwrt_aarch64.apk'].map((name) => mk(name)), { os: 'linux', arch: 'arm64' });
    expect(groups.find(({ key }) => key === 'other')?.items.map(({ name }) => name)).toEqual(['cosign_3.1.7_openwrt_aarch64.apk']);
  });

  it('reads a CPU joined to the system or to another word', () => {
    const names: Array<[string, OS, Arch]> = [
      ['geckodriver-v0.37.1-linux64.tar.gz', 'linux', 'x64'],
      ['micro-2.0.15-linux32.tar.gz', 'linux', 'x86'],
      ['ffmpeg-master-latest-linuxarm64-gpl.tar.xz', 'linux', 'arm64'],
      ['ffmpeg-master-latest-winarm64-gpl.zip', 'windows', 'arm64'],
      ['tool-winx64.zip', 'windows', 'x64'],
      ['tool-macos64.zip', 'macos', 'x64'],
      ['tool-osx64.tar.gz', 'macos', 'x64'],
      ['tool-mingw32.zip', 'windows', 'x86'],
      ['tool-armv7-linux-androideabi.tar.gz', 'android', 'armv7'],
      ['tool-armv7-gnueabihf.tar.gz', 'linux', 'armv7'],
      ['BraveBrowserStandaloneSetupArm64.exe', 'windows', 'arm64'],
      ['BraveBrowserStandaloneSetup32.exe', 'windows', 'x86'],
      ['BraveMonoarm64.apk', 'android', 'arm64'],
    ];
    for (const [name, system, arch] of names) expect(classifyAsset(mk(name)), name).toMatchObject({ os: system, arch });
    // These words merely end in "arm" or "x86".
    for (const name of ['swarm64.exe', 'pycharm64.exe', 'box86.exe']) expect(classifyAsset(mk(name)).arch, name).toBe('unknown');
    const eabi = ['tool-armv7-linux-androideabi.tar.gz', 'tool-armv7-unknown-linux-gnueabihf.tar.gz'];
    expect(pick(eabi, 'linux', 'armv7')).toEqual([eabi[1]]);
  });
});

describe('CPU names', () => {
  it('recognizes the spellings publishers use', () => {
    const spellings: Record<string, string[]> = {
      arm64: ['protoc-37.1-linux-aarch_64.zip', 'LLVM-23.1.8-woa64.msi', 'JellyfinMediaPlayer-1.12.0-AppleSilicon.dmg',
        'meilisearch-macos-apple-silicon', 'CopyQ-17.0.0-macos-13-m1.dmg', 'app-m1.dmg', 'OBS-Studio-33.0.3-macOS-Apple.dmg',
        'trojan-go-linux-armv8.zip', 'gotify-linux-arm-v8.zip', 'MyAppArm64Setup.exe', 'Bravearm64Universal.apk', 'onnxruntime-win-arm64x-1.32.0.zip'],
      x64: ['gost_3.3.3_linux_amd64v3.tar.gz', 'dae-linux-x86_64_v3_avx2.zip', 'mihomo-linux-amd64-v3-v1.19.35.deb',
        'trivy_0.77.0_Linux-64bit.deb', 'MinGit-2.56.1.2-64-bit.exe', 'v2ray-linux-64.7z', 'electron-v45.8.2-win32-x64.zip',
        'App-x86_64bit.exe', 'App.x86.64bit.AppImage', 'cargo-binstall-x86_64h-apple-darwin.zip', 'BraveMonox64.apk', 'gitui-mac-x86.tar.gz',
        'gcc-toolchain-mips64-win64.zip', 'arm-none-eabi-gcc-7.2.1-win64-setup.exe', 'riscv64-elf-gcc-win64-v12.zip'],
      x86: ['syncthing-linux-386-v2.2.0.tar.gz', 'tofu_1.13.12_386.deb', 'Xray-linux-32.zip', 'Xray-windows-32.zip',
        'trivy_0.77.0_Linux-32bit.deb', 'Godot_v4.8-stable_linux.x86_32.zip', 'gitleaks_8.30.1_windows_x32.zip', 'scrcpy-win32-v5.1.zip',
        'App-x86_32bit.exe', 'BraveMonox86.apk', 'tool-darwin-i386.zip', 'gcc-toolchain-mips64-win32.zip'],
      armv7: ['Clash.Verge-2.6.0-1.armhfp.rpm', 'croc-11.7.5-1.armv7hl.rpm', 'frp_0.72.1_linux_arm_hf.tar.gz',
        'Hiddify-Android-arm7.apk', 'gotify-linux-arm-7.zip', 'buildx-v0.39.1.linux-arm-v7', 'Godot_v4.8-stable_linux.arm32.zip',
        'app-armeabi-release.apk', 'app-armeabi_v7a-release.apk'],
      armv6: ['Xray-linux-arm32-v6.zip', 'gitea-28.5.0-linux-arm-6', 'gum-2.0.2-1.armv6hl.rpm', 'gum_2.0.2_armhf6.deb'],
      armv5: ['Xray-linux-arm32-v5.zip', 'gitea-28.5.0-linux-arm-5', 'croc-11.7.5-1.armv5tel.rpm'],
    };
    for (const [arch, names] of Object.entries(spellings)) {
      for (const name of names) expect(classifyAsset(mk(name)).arch, name).toBe(arch);
    }
  });

  it('does not take a version number for a CPU', () => {
    for (const name of ['app-1.2.386.exe', 'app-linux-64.0.1.zip', 'app-windows-32.1.zip', 'app-1.0-m1.dmg', 'kotlin-native-macos-1.4-M1.tar.gz',
      'Alarm.apk', 'Charm.apk']) {
      expect(classifyAsset(mk(name)), name).toMatchObject({ arch: 'unknown' });
      expect(classifyAsset(mk(name)).cpus, name).toBeUndefined();
    }
    // Plain "arm" followed by a version stays an unspecified ARM build. So does one after the system it runs on.
    for (const name of ['gpt4all-installer-win64-arm-v3.10.0.exe', 'td-setup-win-arm-7.5.3.exe', 'tool-linux-arm-v6.1.0.tar.gz', 'tool-linux-arm-v8.1.0.tar.gz']) {
      expect(classifyAsset(mk(name)), name).toMatchObject({ arch: 'unknown', cpus: [] });
    }
  });

  it('never offers a build for another CPU as if it named none', () => {
    const others = ['386', 'mips32le', 'mips64r6el', 'armel', 'armeb', 'ppc64el', 'ppc64le', 'powerpc64le', 'riscv64gc', 's390x',
      'loong64', 'sparc64', 'm68k', 'aarch64_be', 'arm64be', 'armv8l'];
    const files = others.map((cpu) => `tool_1.0_linux_${cpu}.tar.gz`);
    for (const arch of ['x64', 'arm64', 'armv7', 'unknown'] as const) {
      // A target without a CPU may still list the 32-bit x86 build.
      const wanted = arch === 'unknown' ? ['tool_1.0_linux_386.tar.gz'] : [];
      expect(pick(files, 'linux', arch), arch).toEqual(wanted);
    }
    expect(pick(['syncthing-linux-386-v2.2.0.tar.gz', 'syncthing-linux-arm64-v2.2.0.tar.gz'], 'linux', 'arm64'))
      .toEqual(['syncthing-linux-arm64-v2.2.0.tar.gz']);
    expect(pick(['Clash.Verge-2.6.0-1.armhfp.rpm', 'Clash.Verge-2.6.0-1.x86_64.rpm'], 'linux', 'x64'))
      .toEqual(['Clash.Verge-2.6.0-1.x86_64.rpm']);
  });

  it('reads the "arm" of an Android app as 32-bit ARM next to its arm64 build', () => {
    const brave = ['BraveMonox64.apk', 'BraveMonox86.apk', 'BraveMonoarm.apk', 'BraveMonoarm64.apk', 'Bravearm64Universal.apk'];
    for (const arch of ['arm64', 'unknown'] as const) expect(pick(brave, 'android', arch).slice(0, 2), arch).toEqual([brave[3], brave[4]]);
    expect(pick(brave, 'android', 'armv7')).toEqual([brave[2]]);
    const koreader = ['koreader-android-arm64-v2026.07.1.apk', 'koreader-android-arm-v2026.07.1.apk', 'koreader-android-x86-v2026.07.1.apk'];
    expect(pick(koreader, 'android', 'armv7')).toEqual([koreader[1]]);
    expect(pick(koreader, 'android', 'arm64')).toEqual([koreader[0]]);
    // On its own the word can mean anything, and for Alpine it can be an older ARM.
    expect(pick(['Charm.apk', 'Alarm-arm64.apk'], 'android', 'arm64')).toEqual(['Alarm-arm64.apk', 'Charm.apk']);
    expect(pick(['k9s_linux_arm.apk', 'k9s_linux_arm64.apk'], 'linux', 'armv7')).toEqual([]);
  });

  it('ranks older 32-bit ARM builds below ARMv7 and labels them correctly', () => {
    const exporter = ['armv5', 'armv6', 'armv7', '386'].map((cpu) => `node_exporter-1.13.1.linux-${cpu}.tar.gz`);
    expect(pick(exporter, 'linux', 'armv7')).toEqual([exporter[2], exporter[1]]);
    expect(pick(exporter.slice(0, 2), 'linux', 'armv7')).toEqual([exporter[1], exporter[0]]);
    expect(pick(exporter, 'linux', 'arm64')).toEqual([]);
    const xray = ['Xray-linux-arm32-v5.zip', 'Xray-linux-arm32-v6.zip', 'Xray-linux-arm32-v7a.zip'];
    expect(pick(xray, 'linux', 'armv7')[0]).toBe(xray[2]);
  });

  it('offers x64 and x86 programs to Windows on Arm when there is nothing else', () => {
    const restic = ['restic_0.20.0_windows_386.zip', 'restic_0.20.0_windows_amd64.zip', 'restic_0.20.0_linux_amd64.bz2'];
    expect(pick(restic, 'windows', 'arm64')[0]).toBe(restic[1]);
    expect(pick([restic[0]], 'windows', 'arm64')).toEqual([restic[0]]);
    expect(pick([...restic, 'restic_0.20.0_windows_arm64.zip'], 'windows', 'arm64')).toEqual(['restic_0.20.0_windows_arm64.zip']);
    expect(pick([restic[2]], 'windows', 'arm64')).toEqual([]);
    expect(pick(restic, 'linux', 'arm64')).toEqual([]);
  });

  it('offers a bundle to every CPU in its name and to no other', () => {
    const bundle = 'Notepads_1.5.6.0_x86_x64_arm64.msixbundle';
    expect(classifyAsset(mk(bundle))).toMatchObject({ arch: 'universal', cpus: ['arm64', 'x64', 'x86'], format: 'msixbundle' });
    for (const arch of ['x64', 'arm64', 'x86', 'unknown'] as const) expect(pick([bundle], 'windows', arch), arch).toEqual([bundle]);

    const partial = 'Microsoft.WSL_3.0.5.0_x64_ARM64.msixbundle';
    expect(pick([partial], 'windows', 'x86')).toEqual([]);
    expect(pick([partial, 'wsl.3.0.5.0.arm64.msi'], 'windows', 'arm64')[0]).toBe('wsl.3.0.5.0.arm64.msi');

    expect(classifyAsset(mk('NanaZip_7.0.1935.0.msixbundle')).arch).toBe('universal');
    expect(classifyAsset(mk('Files_4.0_x64.msixbundle'))).toMatchObject({ arch: 'x64' });
    expect(classifyAsset(mk('App_1.0.0.0_x86_x64_arm.appxbundle')).format).toBe('appxbundle');
    // "x86_64" and "win32-x64" name one CPU, not two.
    for (const name of ['tool-linux-x86_64.tar.gz', 'tool-win32-x64.zip', 'app-arm64-v8a.apk']) {
      expect(classifyAsset(mk(name)).cpus, name).toBeUndefined();
    }
  });

  it('starts with the usual CPU when the target does not name one', () => {
    const files = ['app-aarch64.dmg', 'app-x64.dmg', 'app-arm64.exe', 'app-x64.exe', 'app_arm64.deb', 'app_amd64.deb'];
    expect(pick(files, 'macos', 'unknown')).toEqual(['app-aarch64.dmg', 'app-x64.dmg']);
    expect(pick(files, 'windows', 'unknown')).toEqual(['app-x64.exe', 'app-arm64.exe']);
    expect(pick(files, 'linux', 'unknown')).toEqual(['app_amd64.deb', 'app_arm64.deb']);
    // This one runs on arm64 and builds for x64.
    const electron = ['mksnapshot-v45.8.2-win32-arm64-x64.zip', 'electron-v45.8.2-win32-x64.zip'];
    expect(pick(electron, 'windows', 'unknown')[0]).toBe(electron[1]);
  });
});

describe('equal scores', () => {
  it('puts the plain build before add-ons and special builds', () => {
    const ollama = ['ollama-linux-amd64-rocm.tar.zst', 'ollama-linux-amd64.tar.zst', 'ollama-linux-arm64-jetpack6.tar.zst', 'ollama-linux-arm64.tar.zst'];
    expect(pick(ollama, 'linux', 'x64')).toEqual([ollama[1], ollama[0]]);
    expect(pick(ollama, 'linux', 'arm64')).toEqual([ollama[3], ollama[2]]);
    const clash = ['Clash.Verge_2.6.0_x64_fixed_webview2-setup.exe', 'Clash.Verge_2.6.0_x64-setup.exe'];
    expect(pick(clash, 'windows', 'x64')).toEqual([clash[1], clash[0]]);
    const bun = ['bun-windows-x64-baseline-profile.zip', 'bun-windows-x64-baseline.zip', 'bun-windows-x64-profile.zip', 'bun-windows-x64.zip'];
    expect(pick(bun, 'windows', 'x64')[0]).toBe('bun-windows-x64.zip');
    // The same goes for the file list of another system.
    const { groups } = organizeAssets(bun.map((name) => mk(name)), { os: 'linux', arch: 'x64' });
    expect(groups.map(({ items }) => items[0].name)).toEqual(['bun-windows-x64.zip']);
    const godot = ['Godot_v4.8-stable_mono_win64.zip', 'Godot_v4.8-stable_win64.exe.zip'];
    expect(pick(godot, 'windows', 'x64')[0]).toBe(godot[1]);
    const analyzer = ['rust-analyzer-darwin-arm64.vsix', 'rust-analyzer-aarch64-apple-darwin.gz'];
    expect(pick(analyzer, 'macos', 'arm64')).toEqual([analyzer[1], analyzer[0]]);
    const codex = ['codex-npm-linux-x64-0.179.0.tgz', 'codex-x86_64-unknown-linux-musl.tar.gz'];
    expect(pick(codex, 'linux', 'x64')).toEqual([codex[1], codex[0]]);
    const duckdb = ['duckdb-shared-libs-osx-arm64.tar.gz', 'duckdb-static-libs-osx-arm64.tar.gz', 'duckdb-cli-osx-arm64.tar.gz'];
    expect(pick(duckdb, 'macos', 'arm64')).toEqual([duckdb[2]]);
    const radarr = ['Radarr.7.1.2.osx-core-arm64.tar.gz', 'Radarr.7.1.2.osx-app-core-arm64.zip'];
    expect(pick(radarr, 'macos', 'arm64')).toEqual([radarr[1], radarr[0]]);
    // The build for these releases, not the one for a store.
    const inure = ['app-play-release.apk', 'app-github-release.apk'];
    expect(pick(inure, 'android', 'arm64')).toEqual([inure[1], inure[0]]);
  });

  it('puts the newest version first, but the build for the oldest system', () => {
    const names = [
      ['ffmpeg-n9.1-latest-win64-gpl-9.1.zip', 'ffmpeg-n8.1-latest-win64-gpl-8.1.zip'],
      ['FlyingCarpet_10.0.10.exe', 'FlyingCarpet_10.0.9.exe', 'FlyingCarpet_9.1.0.exe'],
    ];
    for (const newestFirst of names) expect(pick([...newestFirst].reverse(), 'windows', 'x64')).toEqual(newestFirst);
    for (const system of ['Ubuntu-22.04', 'gnu.2.17', 'cuda12.4']) {
      const newer = system.replace(/\d+$/, '99');
      const files = [`tool-linux-x64-${newer}.tar.gz`, `tool-linux-x64-${system}.tar.gz`];
      expect(pick(files, 'linux', 'x64'), system).toEqual([files[1], files[0]]);
    }
    // Both are spellings of one system, so the shorter one is not plainer.
    const mgba = ['mGBA-0.10.5-osx.dmg', 'mGBA-0.10.5-macos.dmg'];
    expect(pick(mgba, 'macos', 'arm64')).toEqual([mgba[1], mgba[0]]);
    const wezterm = ['wezterm-1.fedora37.x86_64.rpm', 'wezterm-1.centos8.x86_64.rpm'];
    expect(pick(wezterm, 'linux', 'x64')).toEqual([wezterm[1], wezterm[0]]);
    const imhex = ['imhex-1.38.1-Ubuntu-25.04-x86_64.deb', 'imhex-1.38.1-Ubuntu-24.04-x86_64.deb', 'imhex-1.39.0-Ubuntu-25.04-x86_64.deb'];
    expect(pick(imhex, 'linux', 'x64')).toEqual([imhex[2], imhex[1], imhex[0]]);
  });

  it('puts a Windows installer that names no CPU before an archive that does, but only on x64', () => {
    const ollama = ['ollama-windows-amd64.zip', 'ollama-windows-arm64.zip', 'OllamaSetup.exe'];
    expect(pick(ollama, 'windows', 'x64')).toEqual([ollama[2], ollama[0]]);
    expect(pick(ollama, 'windows', 'arm64')[0]).toBe(ollama[1]);
    expect(pick(['Unciv-Windows64.zip', 'Unciv.msi'], 'windows', 'x64')[0]).toBe('Unciv.msi');
    expect(pick(['listen1_win.exe', 'listen1_win_x64.exe'], 'windows', 'x64')[0]).toBe('listen1_win_x64.exe');
  });

  it('does not count digits, so versions and numbered variants keep their order', () => {
    const magick = ['ImageMagick-7.1.2-38-Q8-x64-dll.exe', 'ImageMagick-7.1.2-38-Q16-x64-dll.exe', 'ImageMagick-7.1.2-38-Q16-HDRI-x64-dll.exe'];
    expect(pick(magick, 'windows', 'x64')[0]).toBe(magick[1]);
    expect(pick(['7zr.exe', '7z2606.exe'], 'windows', 'x86')[0]).toBe('7z2606.exe');
  });

  it('prefers files named after the repository, whatever the letter case', () => {
    const electron = ['chromedriver-v45.8.2-linux-x64.zip', 'electron-v45.8.2-linux-x64.zip', 'ffmpeg-v45.8.2-linux-x64.zip'];
    expect(pick(electron, 'linux', 'x64', 'electron/electron')[0]).toBe(electron[1]);
    const brave = ['brave-origin_1.101.67_amd64.deb', 'brave-browser_1.101.67_amd64.deb'];
    expect(pick(brave, 'linux', 'x64', 'brave/Brave-Browser')[0]).toBe(brave[1]);
  });

  it('does not put watch, TV, car or root builds before the ordinary app', () => {
    const panda = ['Panda-TV-1.2.11.apk', 'Panda-Android-1.2.16.apk'];
    expect(pick(panda, 'android', 'arm64')).toEqual([panda[1], panda[0]]);
    const home = ['wear-release.apk', 'automotive-full-release.apk', 'app-full-release.apk'];
    expect(pick(home, 'android', 'arm64', 'home-assistant/android')[0]).toBe('app-full-release.apk');
    expect(pick(['Keyguard-Watch-3.15.0.apk', 'Keyguard-Mobile-3.15.0.apk'], 'android', 'arm64')[0]).toBe('Keyguard-Mobile-3.15.0.apk');
    for (const ordinary of ['app-nonRoot-release.apk', 'app-non-root-release.apk', 'app-no-root-release.apk']) {
      expect(pick(['app-root-release.apk', ordinary], 'android', 'arm64')[0]).toBe(ordinary);
    }
  });
});

describe('records and supporting files', () => {
  it('recognizes checksums, signatures, attestations and update manifests', () => {
    const records = ['Xray-linux-64.zip.dgst', 'KeePassXC-2.8.0-x64.msi.DIGEST', 'micro-2.0.15-linux64.tar.gz.sha', 'app.tar.gz.sha1sum',
      'app.tar.gz.sha384', 'watchexec-2.9.1-x86_64-unknown-linux-gnu.deb.b3', 'tofu_1.13.12_386.deb.gpgsig',
      'trivy_0.77.0_Linux-64bit.deb.sigstore.json', 'buildx-v0.39.1.linux-amd64.provenance.json', 'cosign.bundle',
      'rpi-imager_2.1.0-1_amd64.buildinfo', 'SHASUMS256.txt', 'md5sums.txt', 'MD5SUMS', 'B3SUMS', 'SHA2-256SUMS', 'SHA1SUM', 'SHA384SUM', 'hashes.txt', 'md5-linux-musl.txt',
      'cmake-4.5.2-SHA-256.txt', 'beta.yml', 'beta-mac.yml', 'stable-linux.yml', 'oss-latest-linux.yml', 'latest-x86_64-mac.yml',
      'appcast-macos-arm64.xml', 'RELEASES-osx', 'RELEASES-win-arm64', 'OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz.json', 'bom.json', 'tool.spdx.json', 'tool_linux_amd64.sbom.json',
      'tool-1.0-sbom.tar.gz', 'tool.cdx.json', 'tool.sbom'];
    for (const name of records) expect(classifyAsset(mk(name)).isMeta, name).toBe(true);
    expect(pick(['MyApp-2.0.0-beta.1.dmg', 'beta-mac.yml'], 'macos', 'arm64')).toEqual(['MyApp-2.0.0-beta.1.dmg']);
  });

  it('keeps programs that are named after such records', () => {
    const programs = ['sbom-tool-win-x64.exe', 'sbom-tool-linux-x64', 'cyclonedx-win-x64.exe', 'cyclonedx-linux-x64', 'spdx-tool-1.0.jar',
      'b3sum_windows_x64_bin.exe', 'b3sum_linux_x64_bin', 'b3sum.zip', 'b3sum'];
    for (const name of programs) expect(classifyAsset(mk(name)), name).toMatchObject({ isMeta: false, isAuxiliary: false });
    expect(pick(['sbom-tool-win-x64.exe', 'sbom-tool-linux-x64', 'sbom.json'], 'windows', 'x64')).toEqual(['sbom-tool-win-x64.exe']);
  });

  it('never recommends documents, binary patches or source packages', () => {
    const support = ['tool-macos-build-number.json', 'install-linux-x64.yaml', 'CHANGELOG-windows.md', 'deno-x86_64-unknown-linux-gnu.from-2.9.8.bsdiff',
      'linux.mar', 'crosspaste-2.3.2-mac-aarch64.delta', 'miller-6.25.0-1.src.rpm', 'rpi-imager_2.1.0-1.debian.tar.xz', 'docker-compose-linux-latest.yml'];
    for (const name of support) expect(classifyAsset(mk(name)), name).toMatchObject({ isMeta: false, isAuxiliary: true });
    for (const os of ['macos', 'windows', 'linux'] as const) expect(pick(support, os, 'x64'), os).toEqual([]);
  });

  it('never recommends debug symbols', () => {
    const symbols = ['OBS-Studio-33.0.3-Windows-x64-PDBs.zip', 'electron-v45.8.2-win32-x64-pdb.zip', 'Sunshine-Windows-AMD64-debuginfo.7z',
      'MAAComponent-DebugSymbol-v6.23.5-win-x64.zip', 'OBS-Studio-33.0.3-macOS-Intel-dSYMs.tar.xz', 'tool-dbgsym_1.0_amd64.deb', 'tool-debuginfo-1.0-1.x86_64.rpm', 'tool-debugsource-1.0-1.x86_64.rpm',
      'OBS-Studio-33.0.3-Ubuntu-26.04-x86_64-dbsym.ddeb', 'wxPython-pdb-4.4.0-py311-win_amd64.zip', 'Taisei-1.4.6-linux-x86_64-debugsyms.tar.xz'];
    for (const name of symbols) expect(classifyAsset(mk(name)), name).toMatchObject({ isMeta: false, isAuxiliary: true });
    expect(pick([...symbols, 'Sunshine-Windows-installer.exe'], 'windows', 'x64')).toEqual(['Sunshine-Windows-installer.exe']);
    // A debug build can still be the only one there is, and some programs work with PDB files.
    expect(pick(['termux-app_v0.118.3+github-debug_arm64-v8a.apk'], 'android', 'arm64')).toHaveLength(1);
    expect(pick(['pdb-tools-win-x64.zip', 'win-x64-pdb.zip'], 'windows', 'x64')).toEqual(['pdb-tools-win-x64.zip']);
    expect(pick(['kubectl-pdb_linux_amd64.tar.gz'], 'linux', 'x64')).toHaveLength(1);
    // So is "delta" the name of a program, even when the target has no CPU.
    expect(pick(['delta-0.25.0-aarch64-apple-darwin.tar.gz'], 'macos', 'unknown')).toHaveLength(1);
  });

  it('pairs a download with every kind of checksum file', () => {
    for (const ext of ['.sha256', '.sha256sum', '.sha256.txt', '.sha512', '.sha512sum', '.sha384', '.sha1sum', '.dgst', '.minisig']) {
      const name = 'Xray-linux-64.zip';
      const { recommended } = organizeAssets([mk(name + ext), mk(name)], { os: 'linux', arch: 'x64' });
      expect(recommended.map((a) => a.name), ext).toEqual([name]);
      expect(recommended[0].checksumAssetUrl, ext).toBe(`/org/app/releases/download/v1.0.0/${name}${ext}`);
    }
  });
});
