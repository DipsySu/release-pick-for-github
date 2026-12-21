import type { AssetItem } from '../types';

const SIZE_RE = /^\d+(?:\.\d+)?\s*(?:Bytes?|B|KB|MB|GB|TB)$/i;

export function parseExpandedAssets(html: string): AssetItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('li.Box-row');
  const items: AssetItem[] = [];
  const seenHrefs = new Set<string>();

  for (const row of rows) {
    const link = row.querySelector<HTMLAnchorElement>(
      'a[href*="/releases/download/"], a[href*="/archive/refs/tags/"]'
    );
    if (!link) continue;

    const href = link.getAttribute('href')?.trim();
    if (!href || seenHrefs.has(href)) continue;
    seenHrefs.add(href);

    const name = (link.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!name) continue;

    const clipboard = row.querySelector('clipboard-copy[value]');
    const digest = clipboard?.getAttribute('value')?.trim() || undefined;

    let size = '';
    const spans = row.querySelectorAll('span');
    for (const span of spans) {
      if (span.children.length > 0) continue;
      const text = (span.textContent ?? '').trim();
      if (SIZE_RE.test(text)) {
        size = text;
        break;
      }
    }

    const relTime = row.querySelector('relative-time[datetime]');
    const updatedAt = relTime?.getAttribute('datetime')?.trim() || undefined;

    items.push({
      name,
      href,
      size,
      digest,
      updatedAt,
    });
  }

  return items;
}
