// Run npm run build first, then node scripts/render-compare.mjs with desktop Chrome.
import fs from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import release from '../site/localsend.json' with { type: 'json' };
import { withChrome } from './compare-chrome.mjs';

const fromRoot = (path) => fileURLToPath(new URL('../' + path, import.meta.url));
const url = `https://github.com/${release.repo}/releases`;
const dmg = release.files.find((file) => file.name.endsWith('.dmg'))?.name;
if (!dmg) throw new Error('The demo release must include a macOS installer');
const views = [
  { suffix: '', viewport: 1306, width: 960, height: 480 },
  { suffix: '-mobile', viewport: 394, width: 360, height: 496 },
];
const variants = [
  { name: 'before', language: '' },
  { name: 'after-en', language: 'en' },
  { name: 'after-zh', language: 'zh-CN' },
];

// Runs in the page. Scope every check to the first release. A later card can
// finish downloading its assets sooner than the one we intend to photograph.
export function inspectRelease({ tag, language, filename, downloadUrl, width, height }) {
  const section = document.querySelector('section[data-release-anchor]');
  const body = section?.querySelector('.Box > .Box-body');
  const notes = body?.querySelector('.markdown-body');
  if (!body || !notes?.textContent.trim()) throw new Error('Missing GitHub release or notes');
  if (section.dataset.releaseAnchor !== 'release-' + tag) {
    throw new Error('Expected first release ' + tag + ', got ' + section.dataset.releaseAnchor);
  }
  const rect = body.getBoundingClientRect();
  if (Math.round(rect.width) !== width || rect.height < height) throw new Error('Release crop no longer fits');
  const panel = body.querySelector('.grp-panel');
  if (language) {
    const file = panel?.querySelector('.grp-rec-name');
    if (!file || !notes.classList.contains('grp-notes-collapsed')) return null; // Still loading.
    const button = panel.querySelector('.grp-download');
    if (panel.lang !== language || document.querySelector('.grp-toolbar')?.lang !== language) {
      throw new Error('Unexpected extension language');
    }
    if (file.textContent.trim() !== filename || file.href !== downloadUrl || button?.href !== downloadUrl) {
      throw new Error('Expected download ' + filename);
    }
    const action = button.getBoundingClientRect();
    if (!action.width || !action.height || action.top < rect.top || action.bottom > rect.top + height
        || action.left < rect.left || action.right > rect.right) throw new Error('Download button outside crop');
  } else {
    const assets = section.querySelector('.Box-footer, details-toggle');
    if (panel || document.querySelector('.grp-toolbar') || !assets || assets.getBoundingClientRect().top < rect.top + height) {
      throw new Error('Expected native notes with assets below the crop');
    }
  }
  return {
    notes: notes.textContent.trim(),
    clip: { x: Math.round(rect.left + scrollX), y: Math.round(rect.top + scrollY), width, height, scale: 1 },
  };
}

async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function waitFor(send, expression, description) {
  const deadline = Date.now() + 25_000;
  do {
    const result = await evaluate(send, expression);
    if (result) return result;
    await delay(200);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + description);
}

export async function navigate(send, address) {
  const { errorText } = await send('Page.navigate', { url: address });
  if (errorText) throw new Error('Navigation failed: ' + errorText);
  await waitFor(send, `location.href === ${JSON.stringify(address)} && document.readyState === 'complete'`, address);
  if (address.startsWith('https:')) {
    const status = await evaluate(send, 'performance.getEntriesByType("navigation")[0]?.responseStatus');
    if (status !== 200) throw new Error('GitHub returned HTTP ' + status);
  }
}

async function capture(browser, { name, language }, images, reference) {
  const { targetId } = await browser('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser(method, params, sessionId);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  if (language) {
    const { id } = await browser('Extensions.loadUnpacked', { path: fromRoot('dist') });
    await navigate(send, `chrome-extension://${id}/popup.html`);
    const settings = { language, osOverride: 'macos', archOverride: 'arm64' };
    await evaluate(send, `chrome.storage.sync.set(${JSON.stringify(settings)})`);
  }
  await navigate(send, url);
  for (const { viewport, width, height, suffix } of views) {
    await send('Emulation.setDeviceMetricsOverride', { width: viewport, height: 1250, deviceScaleFactor: 2, mobile: false });
    // Let the responsive GitHub and extension layouts settle after changing width.
    await evaluate(send, `(async () => {
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return true;
    })()`);
    const spec = { tag: release.tag, language, filename: dmg, downloadUrl: url + '/download/' + release.tag + '/' + dmg, width, height };
    const { notes, clip } = await waitFor(send, `(${inspectRelease})(${JSON.stringify(spec)})`, name + suffix);
    if (reference.notes && reference.notes !== notes) throw new Error('Release notes changed during capture');
    reference.notes = notes;
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true });
    const png = Buffer.from(data, 'base64');
    if (png.toString('ascii', 1, 4) !== 'PNG' || png.readUInt32BE(16) !== width * 2 || png.readUInt32BE(20) !== height * 2) {
      throw new Error('Unexpected screenshot dimensions for ' + name + suffix);
    }
    images.set(`compare-${name}${suffix}.png`, png);
  }
}

// No destination is opened until all six screenshots have passed validation.
export async function renderComparison(runChrome, output, io = fs) {
  const images = new Map();
  const reference = {};
  for (const variant of variants) {
    await runChrome((browser) => capture(browser, variant, images, reference));
  }
  replaceScreenshots(output, images, io);
}

export function replaceScreenshots(output, images, io = fs) {
  const staging = io.mkdtempSync(join(output, '.compare-'));
  const replaced = [];
  try {
    for (const [name, png] of images) {
      io.writeFileSync(join(staging, name), png);
      const target = join(output, name);
      if (io.existsSync(target)) io.copyFileSync(target, join(staging, name + '.old'));
    }
    for (const name of images.keys()) {
      io.renameSync(join(staging, name), join(output, name));
      replaced.push(name);
    }
  } catch (error) {
    // A locked destination must not leave the two languages from different runs.
    // If restoration itself fails, leave the backup directory for recovery.
    for (const name of replaced) {
      const backup = join(staging, name + '.old');
      if (io.existsSync(backup)) io.renameSync(backup, join(output, name));
      else io.rmSync(join(output, name), { force: true });
    }
    io.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  io.rmSync(staging, { recursive: true, force: true });
}

if (import.meta.main) {
  await renderComparison(withChrome, fromRoot('docs/screenshots'));
  console.log('Captured native GitHub and Release Pick for', release.repo, release.tag, dmg);
}
