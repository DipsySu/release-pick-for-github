export function getReleaseChannel(box: HTMLElement, expandedUrl: string): 'stable' | 'prerelease' | 'nightly' {
  const raw = expandedUrl.split(/[?#]/)[0].split('/expanded_assets/').pop() ?? '';
  let tag = raw;
  try {
    tag = decodeURIComponent(raw);
  } catch {
    // Malformed escaping should not hide the release panel.
  }
  if (/(?:^|[-_./])nightly(?:[-_./]|$)/i.test(tag)) return 'nightly';
  for (const badge of box.querySelectorAll('.Label')) {
    if (badge.closest('.markdown-body, .grp-panel-host, .Box-footer')) continue;
    if (/^pre[- ]?release$/i.test(badge.textContent?.trim() ?? '')) return 'prerelease';
  }
  return /(?:^|[-_./])(?:alpha|beta|preview|rc)\d*(?:[-_./]|$)/i.test(tag) ? 'prerelease' : 'stable';
}
