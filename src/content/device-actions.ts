import { renderSVG } from 'uqr';
import type { ClassifiedAsset } from '../types';
import type { Messages } from '../core/i18n';
import { repositoryKey } from '../core/repo-platform';
import { createDownloadCommand, hasUnsafeControlCharacter, isSafeFilename, sha256Hex } from '../core/download-command';
import { copyButton } from './copy-button';
import { el } from './dom';
import { ICONS } from './icons';
import { createPopover } from './popover';

// Only offer downloads for a second device if GitHub explicitly identifies this
// repository as public. Head metadata may be stale during a Turbo navigation.
export function publicRepository(): string | null {
  const meta = (key: string) => document.head.querySelector<HTMLMetaElement>(
    'meta[name="octolytics-dimension-repository_' + key + '"]'
  )?.content;
  const repo = repositoryKey(location.pathname);
  return repo && meta('public') === 'true' && meta('nwo')?.toLowerCase() === repo ? repo : null;
}

function downloadUrl(asset: ClassifiedAsset, repo: string): string | null {
  try {
    const url = new URL(asset.href, 'https://github.com');
    // Files of a draft are not public, and their "untagged-" links stop working once it is published.
    const path = url.pathname.match(/^\/([^/]+\/[^/]+)\/releases\/download\/(?!untagged-[\da-f]{16,}\/).+\/([^/]+)$/);
    if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash
        || !path || path[1].toLowerCase() !== repo || decodeURIComponent(path[2]) !== asset.name
        || !isSafeFilename(asset.name) || hasUnsafeControlCharacter(url.href)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function qrAction(row: HTMLElement, asset: ClassifiedAsset, url: string, m: Messages) {
  const trigger = el('button', 'grp-icon-btn grp-qr');
  trigger.title = m.scanFile(asset.name);
  trigger.setAttribute('aria-label', trigger.title);
  trigger.innerHTML = ICONS.qr;
  const menu = createPopover(trigger, trigger.title);
  menu.classList.add('grp-qr-menu');
  const code = el('div', 'grp-qr-code');
  const copy = copyButton(url, m, m.copyLink, m.copyLink, m.copied);
  menu.append(el('strong', '', m.scan), code, el('div', 'grp-qr-name', asset.name),
    el('div', 'grp-qr-domain', 'github.com'), copy);
  menu.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open' || code.hasChildNodes()) return;
    try {
      // Only generated geometry is inserted. The URL is encoded offline on first open.
      code.innerHTML = renderSVG(url, { border: 4, ecc: 'M', pixelSize: 1 });
      code.setAttribute('aria-hidden', 'true');
    } catch {
      code.textContent = m.qrFailed;
    }
  });
  row.append(trigger, menu);
}

export function appendDeviceAction(row: HTMLElement, asset: ClassifiedAsset, repo: string, m: Messages) {
  if (asset.isMeta || asset.isSource || asset.isAuxiliary) return;
  const apk = asset.os === 'android' && asset.format === 'apk';
  if (!apk && asset.os !== 'linux') return;
  const url = downloadUrl(asset, repo);
  if (!url) return;
  if (apk) {
    qrAction(row, asset, url, m);
    return;
  }
  const command = createDownloadCommand(url, asset.name, asset.digest);
  if (!command) return;
  const checked = !!sha256Hex(asset.digest);
  const title = checked ? m.copyCheckedCommand(asset.name) : m.copyCommand(asset.name);
  const copy = copyButton(command, m, '', title, checked ? m.checkedCommandCopied : m.commandCopied, ICONS.terminal);
  copy.classList.add('grp-curl');
  row.append(copy);
}
