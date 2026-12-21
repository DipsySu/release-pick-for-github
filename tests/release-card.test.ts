import { describe, expect, it } from 'vitest';
import { renderReleasePanel } from '../src/content/release-card';
import { organizeAssets } from '../src/core/classifier';

const target = { os: 'windows', arch: 'x64' } as const;
const files = ['tool-windows-64.zip', 'tool-windows-64-desktop.zip', 'tool-windows-64-update.zip',
  'tool-linux-arm64.tar.gz', 'tool-macos-arm64.dmg'];
const organized = organizeAssets(files.map(name => ({
  name, size: '15 MB', digest: 'sha256:1234', href: '/example/app/releases/download/v1/' + name,
})), target);

function render(channel: 'nightly' | 'prerelease' | 'stable') {
  window.history.replaceState({}, '', '/example/app/releases');
  return renderReleasePanel({ organized, target, activeTab: 'windows', channel });
}

describe('download action and file browser', () => {
  it('puts only the best match on the primary action and provides its digest and alternate package', () => {
    const panel = render('stable');
    const primary = panel.querySelector<HTMLAnchorElement>('.grp-download')!;
    expect(primary.textContent).toBe('Download for Windows x64');
    expect(primary.pathname).toContain('tool-windows-64.zip');
    expect(panel.querySelector<HTMLButtonElement>('.grp-rec-controls button')?.title).toContain('sha256:1234');
    expect(panel.querySelector('.grp-alternative')?.getAttribute('href')).toContain('desktop.zip');
    expect(panel.querySelector('.grp-stable-link')).toBeNull();
    expect(panel.querySelector('.grp-browser')?.hasAttribute('hidden')).toBe(true);
  });

  it('shows release channel alongside a link to the latest stable release', () => {
    for (const channel of ['nightly', 'prerelease'] as const) {
      const panel = render(channel);
      expect(panel.querySelector('.grp-download')?.textContent).toContain(channel === 'nightly' ? 'nightly' : 'pre-release');
      expect(panel.querySelector('.grp-stable-link')?.getAttribute('href')).toBe('/example/app/releases/latest');
    }
  });

  it('opens the file list without promoting an installer for another system', () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const onlyWindows = organizeAssets(organized.all.slice(0, 2), mac);
    const panel = renderReleasePanel({ organized: onlyWindows, target: mac, activeTab: 'windows' });
    expect(panel.querySelector('.grp-download')).toBeNull();
    expect(panel.querySelector('.grp-no-pick')?.textContent).toContain('macOS · Apple Silicon');
    expect(panel.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(false);
    expect(panel.querySelectorAll('.grp-asset-row')).toHaveLength(2);
  });

  it('opens on search, filters across groups, and restores the original platform on collapse', () => {
    const panel = render('stable');
    const input = panel.querySelector<HTMLInputElement>('input')!;
    input.value = 'arm64';
    input.dispatchEvent(new Event('input'));
    expect(panel.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(false);
    expect(panel.querySelectorAll('.grp-asset-row')).toHaveLength(2);
    panel.querySelector<HTMLButtonElement>('[data-tab=macos]')!.click();
    expect(panel.querySelectorAll('.grp-asset-row')).toHaveLength(1);
    expect(panel.querySelector('.grp-asset-name')?.textContent).toBe('tool-macos-arm64.dmg');
    panel.querySelector<HTMLButtonElement>('.grp-browse')!.click();
    expect(input.value).toBe('');
    expect(panel.querySelector('.grp-tab--active')?.getAttribute('data-tab')).toBe('windows');
    expect(panel.querySelector<HTMLElement>('.grp-browser')?.hidden).toBe(true);
  });
});
