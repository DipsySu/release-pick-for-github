import type { AssetItem } from '../types';
import { parseExpandedAssets } from './parser';
import { isNightlyTag, tagFromExpandedUrl } from './release-tag';

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { promise: Promise<AssetItem[]>; expiresAt: number }>();

export function normalizeExpandedAssetsUrl(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}

export function fetchExpandedAssets(url: string): Promise<AssetItem[]> {
  const key = normalizeExpandedAssetsUrl(url);
  const now = Date.now();
  for (const [url, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(url);
  }
  const existing = cache.get(key);
  if (existing) return existing.promise;

  // A nightly tag can point at different files on the next visit. Only share
  // its in-flight request and revalidate with GitHub on subsequent mounts.
  const nightly = isNightlyTag(tagFromExpandedUrl(key));
  const promise = fetch(key, {
    credentials: 'same-origin',
    cache: 'no-cache',
    headers: {
      Accept: 'text/fragment+html, text/html',
    },
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch release assets (${res.status})`);
      }
      const assets = parseExpandedAssets(await res.text());
      if (!assets.length) throw new Error('No release assets found in GitHub response');
      const entry = cache.get(key);
      if (entry?.promise === promise) {
        if (nightly) cache.delete(key);
        else entry.expiresAt = Date.now() + CACHE_TTL_MS;
      }
      return assets;
    })
    .catch((err) => {
      if (cache.get(key)?.promise === promise) cache.delete(key);
      throw err;
    });

  cache.set(key, { promise, expiresAt: Infinity });
  return promise;
}

export function clearAssetCache(): void {
  cache.clear();
}
