import { expect, it, vi } from 'vitest';

it('mounts each Turbo visit once, preserves fragment navigation and revalidates a revisited nightly', async () => {
  const repo = '/org/app';
  const tag = repo + '/releases/tag/nightly';
  const render = () => {
    document.body.innerHTML = `<section data-release-anchor="nightly"><div class="Box">
      <div class="Box-body"><h1>Nightly</h1><div class="markdown-body">Notes</div></div>
      <div class="Box-footer"><details-toggle></details-toggle></div>
    </div></section>`;
    document.dispatchEvent(new Event('turbo:render'));
  };
  const request = vi.fn(async () => new Response(`<li class="Box-row">
    <a href="${repo}/releases/download/nightly/tool-x64.exe">tool-x64.exe</a>
  </li>`));
  vi.stubGlobal('fetch', request);
  window.history.replaceState({}, '', repo);
  await import('../src/content/index');
  await new Promise((resolve) => setTimeout(resolve, 0));
  window.history.pushState({}, '', tag);
  render();
  await vi.waitFor(() => expect(document.querySelector('.grp-browse')).not.toBeNull());
  const toolbar = document.querySelector('.grp-toolbar');
  const panel = document.querySelector('.grp-panel');
  document.dispatchEvent(new Event('turbo:load'));
  window.history.pushState({}, '', tag + '#notes');
  document.dispatchEvent(new Event('turbo:frame-load'));
  expect(document.querySelector('.grp-toolbar')).toBe(toolbar);
  expect(document.querySelector('.grp-panel')).toBe(panel);
  expect(request).toHaveBeenCalledTimes(1);

  document.dispatchEvent(new Event('turbo:before-cache'));
  expect(document.querySelector('.grp-panel, .grp-toolbar, .grp-hidden-native')).toBeNull();
  window.history.pushState({}, '', repo);
  document.body.replaceChildren();
  document.dispatchEvent(new Event('turbo:load'));
  window.history.pushState({}, '', tag);
  render();
  document.dispatchEvent(new Event('turbo:load'));
  await vi.waitFor(() => expect(document.querySelectorAll('.grp-browse')).toHaveLength(1));
  expect(request).toHaveBeenCalledTimes(2);
  expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
  vi.unstubAllGlobals();
});
