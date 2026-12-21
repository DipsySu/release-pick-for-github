import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAssetCache, fetchExpandedAssets } from '../src/core/fetcher';

const endpoint = '/org/tool/releases/expanded_assets/';
function page(file: string, digest: string) {
  return new Response(`<ul><li class="Box-row">
    <a href="/org/tool/releases/download/nightly/${file}">${file}</a>
    <clipboard-copy value="${digest}"></clipboard-copy>
  </li></ul>`);
}

describe('expanded assets cache', () => {
  beforeEach(() => {
    clearAssetCache();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    clearAssetCache();
  });

  it.each(['nightly', 'Nightly-2026-10-01', 'build%2Fnightly'])(
    'shares the request for %s only until it settles, then gets the new file and digest',
    async (tag) => {
      vi.mocked(fetch).mockResolvedValueOnce(page('old.dmg', 'sha256:111'))
        .mockResolvedValueOnce(page('new.dmg', 'sha256:222'));
      const old = fetchExpandedAssets(endpoint + tag);
      expect(fetchExpandedAssets(location.origin + endpoint + tag)).toBe(old);
      expect((await old)[0].name).toBe('old.dmg');
      const [updated] = await fetchExpandedAssets(endpoint + tag);
      expect(updated).toMatchObject({ name: 'new.dmg', digest: 'sha256:222' });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch).toHaveBeenLastCalledWith(endpoint + tag, expect.objectContaining({ cache: 'no-cache' }));
    }
  );

  it('expires versioned releases after five minutes', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValueOnce(page('old.dmg', 'sha256:111'))
      .mockResolvedValueOnce(page('new.dmg', 'sha256:222'));
    const url = endpoint + 'v2';
    const first = await fetchExpandedAssets(url);
    vi.advanceTimersByTime(299_999);
    expect(await fetchExpandedAssets(url)).toBe(first);
    vi.advanceTimersByTime(1);
    expect((await fetchExpandedAssets(url))[0].name).toBe('new.dmg');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('allows a retry after a 200 response without any readable assets', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('<div>Sign in</div>'))
      .mockResolvedValueOnce(page('retry.dmg', 'sha256:333'));
    await expect(fetchExpandedAssets(endpoint + 'v2')).rejects.toThrow('No release assets');
    expect((await fetchExpandedAssets(endpoint + 'v2'))[0].name).toBe('retry.dmg');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not evict a newer request when an old one fails after invalidation', async () => {
    let rejectOld!: (reason: Error) => void;
    const pending = new Promise<Response>((_, reject) => { rejectOld = reject; });
    vi.mocked(fetch).mockReturnValueOnce(pending).mockResolvedValueOnce(page('new.dmg', 'sha256:222'));
    const url = endpoint + 'v2';
    const old = fetchExpandedAssets(url);
    clearAssetCache();
    const current = fetchExpandedAssets(url);
    rejectOld(new Error('disconnected'));
    await expect(old).rejects.toThrow('disconnected');
    await current;
    expect(fetchExpandedAssets(url)).toBe(current);
  });
});
