import { describe, expect, it } from 'vitest';
import { parseExpandedAssets } from '../src/core/parser';

const SAMPLE_HTML = `
<div data-view-component="true" class="Box Box--condensed tmp-mt-3">
  <ul data-view-component="true">
    <li data-view-component="true" class="Box-row d-flex flex-column flex-md-row">
      <div class="d-flex flex-justify-start flex-items-center col-12 col-md-6">
        <span class="d-flex flex-items-start">
          <a href="/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0.dmg" rel="nofollow" data-turbo="false" class="wb-break-all">
            <span class="text-bold">Alacritty-v0.17.0.dmg</span>
          </a>
        </span>
      </div>
      <div class="d-flex flex-auto flex-justify-end col-md-6">
        <div class="d-flex flex-items-center">
          <span class="Truncate text-mono text-small color-fg-muted">
            <span class="Truncate-text">sha256:c250523f290c13a5d6b755cde49c405cd99f016209aa009c27eaf706a845612a</span>
          </span>
          <clipboard-copy value="sha256:c250523f290c13a5d6b755cde49c405cd99f016209aa009c27eaf706a845612a"></clipboard-copy>
        </div>
        <span class="color-fg-muted text-right">6.42 MB</span>
        <span class="color-fg-muted text-right"><relative-time datetime="2026-04-06T19:23:08Z">2026-04-06T19:23:08Z</relative-time></span>
      </div>
    </li>
    <li data-view-component="true" class="Box-row d-flex flex-column flex-md-row">
      <div class="d-flex flex-justify-start flex-items-center col-12 col-md-6">
        <a href="/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0.dmg" rel="nofollow">
          <span class="text-bold">Alacritty-v0.17.0.dmg</span>
        </a>
      </div>
      <span class="color-fg-muted">6.42 MB</span>
    </li>
    <li data-view-component="true" class="Box-row d-flex flex-column flex-md-row">
      <div class="d-flex flex-justify-start flex-items-center col-12 col-md-6">
        <a href="/alacritty/alacritty/archive/refs/tags/v0.17.0.tar.gz" rel="nofollow" data-turbo="false">
          <span class="text-bold">Source code</span> (tar.gz)
        </a>
      </div>
      <div class="d-flex flex-auto flex-justify-end col-md-6">
        <span class="color-fg-muted text-right"><relative-time datetime="2026-04-06T19:21:07Z">2026-04-06T19:21:07Z</relative-time></span>
      </div>
    </li>
  </ul>
</div>
`;

describe('parseExpandedAssets', () => {
  it('extracts name, href, inline sha256 digest, size, timestamp, and deduplicates hrefs', () => {
    const items = parseExpandedAssets(SAMPLE_HTML);
    expect(items).toHaveLength(2);

    expect(items[0]).toEqual({
      name: 'Alacritty-v0.17.0.dmg',
      href: '/alacritty/alacritty/releases/download/v0.17.0/Alacritty-v0.17.0.dmg',
      size: '6.42 MB',
      digest: 'sha256:c250523f290c13a5d6b755cde49c405cd99f016209aa009c27eaf706a845612a',
      updatedAt: '2026-04-06T19:23:08Z',
    });

    expect(items[1]).toEqual({
      name: 'Source code (tar.gz)',
      href: '/alacritty/alacritty/archive/refs/tags/v0.17.0.tar.gz',
      size: '',
      digest: undefined,
      updatedAt: '2026-04-06T19:21:07Z',
    });
  });
});
