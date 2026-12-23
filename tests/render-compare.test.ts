// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const files = {
  existsSync: vi.fn(),
  copyFileSync: vi.fn(),
  mkdtempSync: vi.fn(),
  renameSync: vi.fn(),
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
};

// The capture script is plain ESM because it also runs directly under Node.
// @ts-expect-error JavaScript build helper has no declaration file.
import { inspectRelease, navigate, renderComparison, replaceScreenshots } from '../scripts/render-compare.mjs';

const tag = 'v1.19.1';
const download = `https://github.com/localsend/localsend/releases/download/${tag}/LocalSend-1.19.1.dmg`;

function rect({ left = 0, top = 0, width = 960, height = 480 } = {}) {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() { return this; } } as DOMRect;
}

function geometry(selector: string, value: DOMRect) {
  document.querySelector<HTMLElement>(selector)!.getBoundingClientRect = () => value;
}

function page({ actualTag = tag, panel = false, language = 'en', file = 'LocalSend-1.19.1.dmg', button = download, second = '' } = {}) {
  document.body.innerHTML = `
    <section data-release-anchor="release-${actualTag}"><div class="Box"><div class="Box-body">
      <div class="markdown-body">Reliable release notes</div>
      ${panel ? `<div class="grp-panel" lang="${language}"><a class="grp-rec-name" href="${download}">${file}</a><a class="grp-download" href="${button}">Download</a></div>` : '<div class="Box-footer">assets</div>'}
    </div></div></section>
    ${second}
    ${panel ? `<div class="grp-toolbar" lang="${language}"></div>` : ''}`;
  geometry('.Box-body', rect());
  geometry('.Box-footer, .grp-download', rect({ top: panel ? 40 : 500, width: panel ? 160 : 960, height: 36 }));
  if (panel) document.querySelector('.markdown-body')!.classList.add('grp-notes-collapsed');
}

const expected = { tag, language: 'en', filename: 'LocalSend-1.19.1.dmg', downloadUrl: download, width: 960, height: 480 };

afterEach(() => {
  document.body.replaceChildren();
  vi.resetAllMocks();
});

describe('comparison capture guards', () => {
  it('only accepts the first release and validates the native page', () => {
    page({ actualTag: 'v1.20.0', second: `<section data-release-anchor="release-${tag}"><div class="grp-panel"></div></section>` });
    expect(() => inspectRelease({ ...expected, language: '' }))
      .toThrow('Expected first release');

    page();
    expect(inspectRelease({ ...expected, language: '' })).toMatchObject({
      notes: 'Reliable release notes', clip: { width: 960, height: 480 },
    });
  });

  it('rejects extension screenshots with the wrong locale, file or action', () => {
    page({ panel: true, language: 'zh-CN' });
    expect(() => inspectRelease(expected))
      .toThrow('Unexpected extension language');

    page({ panel: true, file: 'LocalSend-1.19.1.zip' });
    expect(() => inspectRelease(expected))
      .toThrow('Expected download');

    page({ panel: true, button: 'https://example.test/wrong.dmg' });
    expect(() => inspectRelease(expected))
      .toThrow('Expected download');
  });

  it('waits for the first release even when a later panel is ready', () => {
    page({ second: '<section data-release-anchor="release-old"><div class="grp-panel"><a class="grp-rec-name">Other</a></div></section>' });
    expect(inspectRelease(expected)).toBeNull();
  });

  it('rejects a hidden or cropped download button', () => {
    page({ panel: true });
    geometry('.grp-download', rect({ top: 450, height: 52 }));
    expect(() => inspectRelease(expected)).toThrow('Download button outside crop');
  });

  it('accepts a fully checked extension release', () => {
    page({ panel: true });
    expect(inspectRelease(expected))
      .toMatchObject({ notes: 'Reliable release notes', clip: { width: 960, height: 480 } });
  });

  it('rejects HTTP 429 before capturing or replacing any file', async () => {
    const send = vi.fn(async (method: string, params: Record<string, string>) => {
      if (method !== 'Runtime.evaluate') return {};
      return { result: { value: params.expression.includes('location.href') ? true : 429 } };
    });
    const runChrome = (capture: (browser: typeof send) => Promise<void>) => capture(send);
    await expect(renderComparison(runChrome, '/existing-images', files)).rejects.toThrow('HTTP 429');
    expect(send.mock.calls.map(([method]) => method)).not.toContain('Page.captureScreenshot');
    expect(files.mkdtempSync).not.toHaveBeenCalled();
    expect(files.renameSync).not.toHaveBeenCalled();
    expect(files.writeFileSync).not.toHaveBeenCalled();
  });

  it('rejects a navigation error without waiting for the document', async () => {
    const send = vi.fn().mockResolvedValue({ errorText: 'connection failed' });
    await expect(navigate(send, 'https://github.com/localsend/localsend/releases')).rejects.toThrow('connection failed');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('rolls back the first image if replacing the second one fails', () => {
    files.mkdtempSync.mockReturnValue('/stage');
    files.existsSync.mockReturnValue(true);
    files.renameSync.mockImplementationOnce(() => {}).mockImplementationOnce(() => { throw new Error('locked'); });
    const images = new Map([['before.png', 'first'], ['after.png', 'second']]);
    expect(() => replaceScreenshots('/images', images, files)).toThrow('locked');
    expect(files.copyFileSync).toHaveBeenCalledWith('/images/before.png', '/stage/before.png.old');
    expect(files.renameSync).toHaveBeenLastCalledWith('/stage/before.png.old', '/images/before.png');
  });
});
