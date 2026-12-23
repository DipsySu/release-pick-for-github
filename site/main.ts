import '../src/content/styles.css';
import { copyButton } from '../src/content/copy-button';
import { pickDefaultTab, renderReleasePanel } from '../src/content/release-card';
import { createToolbar, platformName, syncToolbar } from '../src/content/toolbar';
import { organizeAssets } from '../src/core/classifier';
import { getMessages } from '../src/core/i18n';
import { detectUserPlatform } from '../src/core/platform';
import { RepoPlatform, type PlatformAction } from '../src/core/repo-platform';
import { DEFAULT_SETTINGS, type Language, type OrganizedAssets, type PlatformInfo } from '../src/types';
import { files, repo } from './content';
import { setupComparison } from './comparison';

const m = getMessages(document.documentElement.lang as Language);
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;

// Hover is handled by CSS. A tap or keyboard activation gets a brief peek too.
for (const button of document.querySelectorAll<HTMLButtonElement>('.specimen')) {
  let timer: number | undefined;
  const close = () => {
    window.clearTimeout(timer);
    button.classList.remove('peeking');
  };
  button.addEventListener('click', () => {
    close();
    button.classList.add('peeking');
    timer = window.setTimeout(close, 1800);
  });
  button.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') close();
  });
  button.addEventListener('blur', close);
}

// The extension saves pinned platforms in its own storage. This page has none, so a pin lasts until it is reloaded.
const forget = async () => {};
const page = globalThis as unknown as { chrome?: object };
page.chrome = Object.assign(page.chrome ?? {}, { storage: { local: { set: forget, remove: forget } } });

/** The visitor's system, or a Mac if the release has nothing for it, for example on an iPhone. */
async function visitor(): Promise<PlatformInfo> {
  const detected = await detectUserPlatform();
  // Chrome on Android does not name its CPU. Almost every phone has a 64-bit ARM one.
  if (detected.os === 'android' && detected.arch === 'unknown') detected.arch = 'arm64';
  return organizeAssets(files, detected).recommended.length ? detected : { os: 'macos', arch: 'arm64' };
}

const wall = $('.wall');
const names = [...wall.querySelectorAll('li')];

/** Keep the suggested file in view without scrolling the page or moving focus. */
function centerPick() {
  const marked = wall.querySelector<HTMLElement>('[data-fate=pick]');
  wall.scrollTop = marked ? marked.offsetTop - (wall.clientHeight - marked.offsetHeight) / 2 : 0;
}
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(centerPick).observe(wall);

function markNames({ all, recommended: [pick] }: OrganizedAssets, target: PlatformInfo) {
  const system = platformName(target, m);
  names.forEach((item, index) => {
    const file = all.find(({ name }) => name === files[index].name)!; // The browser may have translated the text on the page.
    item.dataset.fate = file === pick ? 'pick' : file.os === target.os && !file.isSource ? 'close' : 'out';
  });
  centerPick();
  $('#legend-pick').hidden = !pick;
  $('#legend-none').hidden = !!pick;
  $('#legend-file').textContent = pick?.name ?? '';
  document.querySelectorAll('[data-system]').forEach((node) => { node.textContent = system; });
}

async function startDemo() {
  const detected = await visitor();
  const platform = new RepoPlatform();
  platform.visit(`/${repo}`);
  const state = () => platform.resolve(detected, DEFAULT_SETTINGS);

  let panel: HTMLElement = document.createElement('div');
  let shown = '';
  const toolbar = createToolbar(detected, true, m, async (action: PlatformAction) => {
    await platform.apply(action, state());
    show();
  });
  // Layouts and settings change GitHub's page, and there is none here.
  toolbar.querySelector('.grp-toolbar-right')!.remove();

  function show() {
    const current = state();
    syncToolbar(toolbar, DEFAULT_SETTINGS, current.target, m, current);
    const target = `${current.target.os} ${current.target.arch}`;
    if (target === shown) return; // A pin keeps the open list and the search, as on GitHub.
    shown = target;
    const organized = organizeAssets(files, current.target);
    const next = renderReleasePanel({
      organized, target: current.target, messages: m, publicRepo: repo,
      browserState: { activeTab: pickDefaultTab(organized, current.target) },
    });
    panel.replaceWith(next);
    panel = next;
    markNames(organized, current.target);
  }

  const demo = $('#demo');
  demo.querySelector('.demo-title')!.before(toolbar);
  demo.append(panel);
  show();

  // Nobody who tries the buttons should end up with a copy of LocalSend.
  const clicked = $('#demo-clicked');
  const explain = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    if (!link || event.button > 1) return;
    event.preventDefault();
    clicked.textContent = clicked.dataset.text!.replace('{file}', files.find(({ href }) => href === link.href)!.name);
    clicked.scrollIntoView?.({ block: 'nearest' });
  };
  demo.addEventListener('click', explain);
  demo.addEventListener('auxclick', explain); // The middle button opens a link without a click event.
}

void startDemo();
setupComparison($('.compare'));

$('#copy-address').append(copyButton('chrome://extensions', m, m.copyLink, m.copyLink, m.copied));

// The ZIP alone is not enough, so the download also leads to the steps that follow it.
const steps = $('#install h2');
steps.tabIndex = -1;
$('#get').addEventListener('click', () => {
  $('#install').scrollIntoView();
  steps.focus({ preventScroll: true });
});
