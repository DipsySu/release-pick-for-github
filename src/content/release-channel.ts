import { isNightlyTag, tagFromExpandedUrl } from '../core/release-tag';

/** Whether GitHub labels the release itself this way, rather than something its notes or files mention. */
function hasLabel(box: HTMLElement, text: RegExp): boolean {
  return Array.from(box.querySelectorAll('.Label')).some((label) =>
    !label.closest('.markdown-body, .grp-panel-host, .Box-footer') && text.test(label.textContent?.trim() ?? ''));
}

export function isDraft(box: HTMLElement): boolean {
  return hasLabel(box, /^draft$/i);
}

export function getReleaseChannel(box: HTMLElement, expandedUrl: string): 'stable' | 'prerelease' | 'nightly' {
  // This is the release GitHub offers as the latest stable one, whatever its tag says.
  if (hasLabel(box, /^latest$/i)) return 'stable';
  const tag = tagFromExpandedUrl(expandedUrl);
  if (isNightlyTag(tag)) return 'nightly';
  if (hasLabel(box, /^pre[- ]?release$/i)) return 'prerelease';
  return /(?:^|[-_./])(?:alpha|beta|preview|rc)\d*(?:[-_./]|$)/i.test(tag) ? 'prerelease' : 'stable';
}
