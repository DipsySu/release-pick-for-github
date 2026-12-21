import { isNightlyTag, tagFromExpandedUrl } from '../core/release-tag';

export function getReleaseChannel(box: HTMLElement, expandedUrl: string): 'stable' | 'prerelease' | 'nightly' {
  const tag = tagFromExpandedUrl(expandedUrl);
  if (isNightlyTag(tag)) return 'nightly';
  for (const badge of box.querySelectorAll('.Label')) {
    if (badge.closest('.markdown-body, .grp-panel-host, .Box-footer')) continue;
    if (/^pre[- ]?release$/i.test(badge.textContent?.trim() ?? '')) return 'prerelease';
  }
  return /(?:^|[-_./])(?:alpha|beta|preview|rc)\d*(?:[-_./]|$)/i.test(tag) ? 'prerelease' : 'stable';
}
