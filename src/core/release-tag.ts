export function tagFromExpandedUrl(url: string): string {
  const tag = url.split(/[?#]/)[0].split('/expanded_assets/').pop() ?? '';
  try {
    return decodeURIComponent(tag);
  } catch {
    return tag;
  }
}

/**
 * Whether a path starts with a path of the repository on screen. GitHub ignores the case of owners and
 * repositories, so a page may be open under another spelling than the one all of its links use.
 */
export function isUnder(path: string, prefix: string): boolean {
  return path.length > prefix.length && path.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase();
}

/** The asset list of the release that a tag path like "/owner/repo/releases/tag/v1" names. */
export function expandedUrlForTag(path: string, releases: string): string | null {
  const prefix = releases + '/tag/';
  if (!isUnder(path, prefix)) return null;
  const tag = path.slice(prefix.length).replace(/\/$/, '');
  return tag ? path.slice(0, releases.length) + '/expanded_assets/' + tag : null;
}

export function isNightlyTag(tag: string): boolean {
  return /(?:^|[-_./])nightly(?:[-_./]|$)/i.test(tag);
}
