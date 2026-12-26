// Real data for the website. The pages show a public release through the extension's own code.
import { renderSVG } from 'uqr';
import { ICONS } from '../src/content/icons';
import { createDownloadCommand } from '../src/core/download-command';
import type { AssetItem } from '../src/types';
import release from './localsend.json';

export const { repo, tag } = release;

/** The files of the release in the order GitHub lists them, with the two source archives it adds. */
export const files: AssetItem[] = [
  ...release.files.map((file) => ({ ...file, href: `https://github.com/${repo}/releases/download/${tag}/${file.name}` })),
  ...['zip', 'tar.gz'].map((format) => ({
    name: `Source code (${format})`, size: '', href: `https://github.com/${repo}/archive/refs/tags/${tag}.${format}`,
  })),
];

function find(name: string): AssetItem {
  const file = files.find((item) => item.name === name);
  if (!file) throw new Error(`The demo release has no file named "${name}"`);
  return file;
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const parts: Record<string, (value: string) => string> = {
  tag: () => escape(tag),
  storeIcon: () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16l1 14H3L4 7Zm4 0V6a4 4 0 0 1 8 0v1m-4 4v6m-3-3h6"/></svg>`,
  files: () => files.map((file) => `<li>${escape(file.name)}</li>`).join('\n'),
  icon: (name) => {
    if (!Object.hasOwn(ICONS, name)) throw new Error(`There is no icon named "${name}"`);
    return ICONS[name as keyof typeof ICONS];
  },
  // The same settings as in the extension.
  qr: (name) => renderSVG(find(name).href, { border: 4, ecc: 'M', pixelSize: 1 }),
  command: (name) => {
    const file = find(name);
    const command = createDownloadCommand(file.href, file.name, file.digest);
    if (!command) throw new Error(`There is no command for "${name}"`);
    // Without this, a line could end between the hyphens and the name of an option such as "--output".
    return escape(command).replace(/ (--\S*)/g, ' <span class="whole">$1</span>');
  },
};

/** Replaces comments such as `<!-- fill:icon download -->` when the pages are built. */
export function fillPage(html: string, specimen = ''): string {
  return html.replace(/<!--\s*fill:(\w+)\s*(.*?)\s*-->/g, (_comment, part: string, value: string) => {
    if (part === 'specimen') return specimen;
    if (!Object.hasOwn(parts, part)) throw new Error(`Cannot fill "${part}"`);
    return parts[part](value);
  });
}
