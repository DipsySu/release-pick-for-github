import { describe, expect, it } from 'vitest';
import { getReleaseChannel, isDraft } from '../src/content/release-channel';

function releaseBox(badge: string) {
  const box = document.createElement('div');
  box.innerHTML = `
    <div class="Box-body">
      <div class="grp-release-header"><h2>Tool</h2><span class="Label Label--warning">${badge}</span></div>
      <div class="grp-panel-host"><span class="Label">Pre-release</span></div>
      <div class="markdown-body"><span class="Label">Pre-release</span><span class="Label">Latest</span><span class="Label">Draft</span>nightly</div>
    </div>`;
  return box;
}

function release(tag: string, badge = '') {
  return getReleaseChannel(releaseBox(badge), 'https://github.com/owner/tool/releases/expanded_assets/' + tag);
}

describe('release channel', () => {
  it('identifies a marked preview even when its tag is numeric', () => {
    expect(release('8.0.6', 'Pre-release')).toBe('prerelease');
    expect(release('nightly', 'Pre-release')).toBe('nightly');
  });

  it('detects channel tags without scanning release notes or app names', () => {
    for (const tag of ['v1.0.0-beta.2', 'v3.1.4-rc1', 'v1.0-preview', 'v2.2.0-alpha3']) {
      expect(release(tag), tag).toBe('prerelease');
    }
    expect(release('nightly-2026-05-02')).toBe('nightly');
    expect(release('v0.17.0', 'Latest')).toBe('stable');
    expect(release('alphatool-v3.1.0')).toBe('stable');
    expect(release('v3.1.1')).toBe('stable');
    expect(() => release('%e0%broken')).not.toThrow();
  });

  it('trusts the Latest label over a preview or nightly tag', () => {
    for (const tag of ['v2.0.0-beta.1', 'v1.0-rc1', 'nightly', 'nightly-2026-05-02']) {
      expect(release(tag, 'Latest'), tag).toBe('stable');
    }
    expect(release('v2.0.0-beta.1', 'Latest nightly')).toBe('prerelease');
  });

  it('recognizes a draft by its own label only', () => {
    expect(isDraft(releaseBox('Draft'))).toBe(true);
    expect(isDraft(releaseBox('Latest'))).toBe(false);
  });
});
