import type { AssetItem } from '../types';
import { parseExpandedAssets } from './parser';

const cache = new Map<string, Promise<AssetItem[]>>();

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
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }

  const promise = fetch(key, {
    credentials: 'same-origin',
    headers: {
      Accept: 'text/fragment+html, text/html',
    },
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch release assets (${res.status})`);
      }
      const html = await res.text();
      return parseExpandedAssets(html);
    })
    .catch((err) => {
      cache.delete(key);
      throw err;
    });

  cache.set(key, promise);
  return promise;
}

export function clearAssetCache(): void {
  cache.clear();
}
