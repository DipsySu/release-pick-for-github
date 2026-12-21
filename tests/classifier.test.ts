import { describe, expect, it } from 'vitest';
import { classifyAsset, organizeAssets } from '../src/core/classifier';
import type { AssetItem } from '../src/types';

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
