import { describe, expect, it, vi } from 'vitest';
import { renderReleasePanel } from '../src/content/release-card';
import { organizeAssets } from '../src/core/classifier';
import { getMessages } from '../src/core/i18n';
import { ICONS } from '../src/content/icons';

const target = { os: 'windows', arch: 'x64' } as const;
const files = ['tool-windows-64.zip', 'tool-windows-64-desktop.zip', 'tool-windows-64-update.zip',
  'tool-linux-arm64.tar.gz', 'tool-macos-arm64.dmg'];
const organized = organizeAssets(files.map(name => ({
  name, size: '15 MB', digest: 'sha256:1234', href: '/example/app/releases/download/v1/' + name,
})), target);

function render(channel: 'nightly' | 'prerelease' | 'stable') {
  window.history.replaceState({}, '', '/example/app/releases');
  return renderReleasePanel({ organized, target, browserState: { activeTab: 'windows' }, channel });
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

  it('translates preview actions, empty results and accessible labels without changing filenames', () => {
    window.history.replaceState({}, '', '/example/app/releases');
    const panel = renderReleasePanel({
      organized, target, browserState: { activeTab: 'windows' }, channel: 'prerelease', messages: getMessages('zh-CN'),
    });
    expect(panel.querySelector('.grp-download')?.getAttribute('aria-label')).toBe('下载预发布版，tool-windows-64.zip');
    expect(panel.querySelector('.grp-stable-link')?.textContent).toBe('最新稳定版');
    expect(panel.querySelector('.grp-alternatives-toggle')?.getAttribute('title')).toBe('Windows x64 的其他下载选项');
    const input = panel.querySelector<HTMLInputElement>('input')!;
    input.value = '<code>中文</code>';
    input.dispatchEvent(new Event('input'));
    expect(panel.querySelector('.grp-empty')?.textContent).toBe('此分组中没有与“<code>中文</code>”匹配的文件。');
    expect(panel.querySelector('.grp-empty code')).toBeNull();
  });

  it('shows localized copy feedback without narrowing the button, retries after denial and restores the original tooltip', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockRejectedValueOnce(new Error('Denied')).mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    try {
      const panel = renderReleasePanel({
        organized, target, browserState: { activeTab: 'windows' }, messages: getMessages('zh-CN'),
      });
      const copy = panel.querySelector<HTMLButtonElement>('.grp-rec-controls .grp-icon-btn')!;
      expect(copy.getAttribute('aria-label')).toBe('复制 tool-windows-64.zip 的 SHA-256 校验值');
      const icon = () => copy.querySelector('.grp-copy-icon')!.innerHTML;
      const markup = (svg: string) => Object.assign(document.createElement('span'), { innerHTML: svg }).innerHTML;
      // Each result keeps the label at least as wide as the text it replaces.
      const label = copy.querySelector<HTMLElement>('.grp-copy-label')!;
      const widths: Record<string, number> = { SHA256: 44.5, 复制失败: 52.25, 已复制: 40 };
      label.getBoundingClientRect = () => ({ width: widths[label.textContent!] }) as DOMRect;
      copy.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(copy.textContent).toBe('复制失败');
      expect(label.style.minWidth).toBe('44.5px');
      expect(icon()).toBe(markup(ICONS.alert));
      expect(panel.querySelector('.grp-copy-status')?.textContent).toBe('复制失败');
      copy.click();
      copy.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(writeText).toHaveBeenCalledTimes(2);
      expect(writeText).toHaveBeenCalledWith('sha256:1234');
      expect(copy.textContent).toBe('已复制');
      expect(label.style.minWidth).toBe('52.25px');
      expect(icon()).toBe(markup(ICONS.check));
      expect(copy.classList.contains('grp-copy-failed')).toBe(false);
      await vi.advanceTimersByTimeAsync(1600);
      expect(copy.textContent).toBe('SHA256');
      expect(label.style.minWidth).toBe('');
      expect(icon()).toBe(markup(ICONS.copy));
      expect(copy.title).toBe('复制校验值：sha256:1234');
      expect(panel.querySelector('.grp-copy-status')?.textContent).toBe('');
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('opens the file list without promoting an installer for another system', () => {
    const mac = { os: 'macos', arch: 'arm64' } as const;
    const onlyWindows = organizeAssets(organized.all.slice(0, 2), mac);
    const panel = renderReleasePanel({ organized: onlyWindows, target: mac, browserState: { activeTab: 'windows' } });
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
