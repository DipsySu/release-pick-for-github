import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const repo = '/org/app';
const tag = repo + '/releases/tag/nightly';
const request = vi.fn(async () => new Response(`<ul>${['tool-x64.exe', 'tool-arm64.dmg', 'tool.deb', 'a.zip', 'b.zip'].map((name) =>
  `<li class="Box-row"><a href="${repo}/releases/download/nightly/${name}">${name}</a></li>`).join('')}</ul>`));

// The events of GitHub's Turbo, in the order its script fires them. It does not
// announce a visit to an anchor on the same page, but still asks for a copy.
const fire = (...names: string[]) => names.forEach((name) => document.dispatchEvent(new Event(name)));
const announce = (path: string) => document.dispatchEvent(
  new CustomEvent('turbo:visit', { detail: { url: window.location.origin + path, action: 'advance' } }));
const release = `<section data-release-anchor="nightly"><div class="Box">
  <div class="Box-body"><h1>Nightly</h1><div class="markdown-body">Notes</div></div>
  <div class="Box-footer"><details-toggle></details-toggle></div>
</div></section>`;

function drive(path: string, html: string) {
  announce(path);
  fire('turbo:before-cache');
  history.pushState({}, '', path);
  document.body.innerHTML = html;
  fire('turbo:render', 'turbo:load');
}

/** A link inside the repository's frame: Turbo copies the page at once and changes the address before it renders. */
function driveFrame(path: string, html: string): HTMLElement {
  const copy = document.body.cloneNode(true) as HTMLElement;
  const samePage = path.split('#')[0] === window.location.pathname;
  history.pushState({}, '', path);
  document.body.innerHTML = html;
  fire('turbo:frame-load');
  if (!samePage) announce(path);
  fire('turbo:before-cache', 'turbo:render', 'turbo:load');
  return copy;
}

const mounted = () => vi.waitFor(() => expect(document.querySelector('.grp-browse')).not.toBeNull());
const search = () => document.querySelector<HTMLInputElement>('.grp-search-input')!;
const settle = () => new Promise((resolve) => setTimeout(resolve, 250)); // Longer than the debounced check

beforeAll(async () => {
  vi.stubGlobal('fetch', request);
  history.replaceState({}, '', repo);
  await import('../src/content/index');
  await new Promise((resolve) => setTimeout(resolve, 0));
});
beforeEach(() => {
  drive(repo, '');
  request.mockClear();
});
afterAll(() => vi.unstubAllGlobals());

it('mounts each Turbo visit once and revalidates a revisited nightly', async () => {
  drive(tag, release);
  await mounted();
  const toolbar = document.querySelector('.grp-toolbar');
  const panel = document.querySelector('.grp-panel');
  fire('turbo:load', 'turbo:frame-load');
  expect(document.querySelector('.grp-toolbar')).toBe(toolbar);
  expect(document.querySelector('.grp-panel')).toBe(panel);
  expect(request).toHaveBeenCalledTimes(1);

  announce(repo);
  fire('turbo:before-cache');
  expect(document.querySelector('.grp-panel, .grp-toolbar, .grp-hidden-native')).toBeNull();
  drive(repo, '');
  drive(tag, release);
  await mounted();
  expect(request).toHaveBeenCalledTimes(2);
  expect(document.querySelectorAll('.grp-toolbar')).toHaveLength(1);
});

it('keeps the panels, the search and the split width when an anchor in the notes is followed', async () => {
  drive(tag, release);
  await mounted();
  const panel = document.querySelector('.grp-panel');
  search().value = 'arm64';
  search().dispatchEvent(new Event('input'));
  document.documentElement.style.setProperty('--grp-split-width', '520px');

  // Following "#changes" and going back from it only copies the page.
  for (const hash of ['#changes', '']) {
    fire('turbo:before-cache');
    history.pushState({}, '', tag + hash);
    fire('turbo:load');
    await settle();
    expect(document.querySelector('.grp-panel')).toBe(panel);
  }

  // GitHub also draws the release again when the anchor is inside the frame.
  driveFrame(tag + '#changes', release);
  await mounted();
  expect(document.querySelector('.grp-panel')).not.toBe(panel);
  expect(search().value).toBe('arm64');
  expect(document.querySelectorAll('.grp-asset-row')).toHaveLength(1);
  expect(document.documentElement.style.getPropertyValue('--grp-split-width')).toBe('520px');

  // Another page starts afresh, also when the visitor returns.
  drive(repo, '');
  expect(document.documentElement.style.getPropertyValue('--grp-split-width')).toBe('');
  drive(tag, release);
  await mounted();
  expect(search().value).toBe('');
});

it('replaces the dead interface in a page that Turbo restores from a copy', async () => {
  drive(tag, release);
  await mounted();
  for (let trip = 0; trip < 3; trip++) {
    const copy = driveFrame(repo + '/pulls', '<main>Pull requests</main>');
    expect(copy.querySelectorAll('.grp-toolbar, .grp-panel-host, .grp-splitter')).toHaveLength(3);
    announce(tag);
    fire('turbo:before-cache');
    history.pushState({}, '', tag);
    document.body.replaceWith(copy);
    fire('turbo:render');
    expect(document.querySelector('.grp-panel-host')?.parentElement?.style.getPropertyValue('--grp-body-row')).toBe('2');
    fire('turbo:load');
    await mounted();
    await settle();
    for (const part of ['.grp-toolbar', '.grp-panel-host', '.grp-splitter', '.grp-release-header', '.grp-hidden-native']) {
      expect(document.querySelectorAll(part), part + ' after trip ' + trip).toHaveLength(1);
    }
    const browse = document.querySelector<HTMLButtonElement>('.grp-browse')!;
    const open = browse.getAttribute('aria-expanded');
    browse.click();
    expect(browse.getAttribute('aria-expanded')).not.toBe(open);
  }
});
