export function tagFromExpandedUrl(url: string): string {
  const tag = url.split(/[?#]/)[0].split('/expanded_assets/').pop() ?? '';
  try {
    return decodeURIComponent(tag);
  } catch {
    return tag;
  }
}

export function isNightlyTag(tag: string): boolean {
  return /(?:^|[-_./])nightly(?:[-_./]|$)/i.test(tag);
}
