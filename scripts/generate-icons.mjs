/** Render the canonical SVG into the PNG sizes Chrome and the Web Store need. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'site/icon.svg');
const out = resolve(root, 'public/icons');
const sizes = [16, 32, 48, 128];

function isPngOfSize(png, size) {
  return png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && png.readUInt32BE(16) === size
    && png.readUInt32BE(20) === size
    && png[25] === 6;
}

function parseViewBox(svg) {
  const match = svg.match(/<svg\b[^>]*\bviewBox\s*=\s*["']([^"']+)["']/i);
  if (!match) throw new Error('site/icon.svg needs a viewBox');
  const values = match[1].trim().split(/[\s,]+/).map(Number);
  if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) throw new Error('site/icon.svg has an invalid viewBox');
  return values;
}

function replaceViewBox(svg, [x, y, width, height]) {
  return svg.replace(/(<svg\b[^>]*\bviewBox\s*=\s*["'])[^"']+(["'])/i, `$1${x} ${y} ${width} ${height}$2`);
}

function renderSource(svg, size) {
  const [x, y, width, height] = parseViewBox(svg);
  // A 128 px Web Store canvas displays a 96 px icon with a transparent 16 px margin.
  const inset = size === 128 ? width / 6 : 0;
  const styled = replaceViewBox(svg, [x - inset, y - inset, width + inset * 2, height + inset * 2])
    // The orange stripes merge at 16 px. A solid containment band has a clearer silhouette.
    .replace(/<svg\b([^>]*)>/i, `<svg$1><style>.rp-stripes { display: ${size === 16 ? 'none' : 'inline'}; }</style>`);
  return new Resvg(styled, { fitTo: { mode: 'width', value: size }, background: 'transparent' }).render().asPng();
}

const check = process.argv.includes('--check');
const svg = readFileSync(source, 'utf8');
if (!svg.includes('class="rp-stripes"')) throw new Error('Expected rp-stripes in site/icon.svg for the 16 px icon');
if (!check) mkdirSync(out, { recursive: true });
for (const size of sizes) {
  const target = resolve(out, `icon${size}.png`);
  const png = renderSource(svg, size);
  if (!isPngOfSize(png, size)) throw new Error(`Expected an RGBA ${size} × ${size} PNG`);
  if (check) {
    if (!readFileSync(target).equals(png)) throw new Error(`${target} is out of date. Run npm run icons.`);
  } else {
    writeFileSync(target, png);
  }
  console.log(`${check ? 'Checked' : 'Generated'} icon${size}.png (${png.length} bytes)`);
}
