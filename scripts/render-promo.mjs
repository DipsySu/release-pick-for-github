// Run with Node and a local installation of Chrome. Set CHROME_BIN outside macOS.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = new URL('../', import.meta.url);
const icon = 'data:image/svg+xml;base64,' + readFileSync(new URL('site/icon.svg', root)).toString('base64');
const promo = readFileSync(new URL('store/promo.svg', root), 'utf8').replace('../site/icon.svg', icon);
const dir = mkdtempSync(join(tmpdir(), 'release-pick-promo-'));

function render(file, width, height, svg) {
  const html = join(dir, 'index.html');
  const png = join(dir, file.split('/').at(-1));
  writeFileSync(html, '<!doctype html><meta charset="utf-8"><body style="margin:0">' + svg);
  // Software rendering avoids subtle GPU-dependent changes to antialiased edges.
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--hide-scrollbars',
    '--user-data-dir=' + dir, '--force-device-scale-factor=1', `--window-size=${width},${height}`,
    '--screenshot=' + png, pathToFileURL(html).href,
  ], { stdio: 'pipe' });
  const bytes = readFileSync(png);
  // Check the PNG header before replacing the previous 24-bit RGB artwork.
  if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height || bytes[24] !== 8 || bytes[25] !== 2) {
    throw new Error(`Unexpected size or color format for ${file}`);
  }
  writeFileSync(new URL(file, root), bytes);
}

function share(zh) {
  const first = zh ? '25 个文件，' : '25 files.';
  const second = zh ? '你只需要一个' : 'You need one.';
  // Without a language Chrome draws the characters in the forms of its own language, for example Traditional Chinese ones.
  return `<svg xmlns="http://www.w3.org/2000/svg" lang="${zh ? 'zh-CN' : 'en'}" width="1200" height="630"
      fill="#16141a" font-family="Helvetica Neue, Arial, PingFang SC, sans-serif">
    <defs>
      <pattern id="seal" width="22" height="24" patternUnits="userSpaceOnUse">
        <rect width="22" height="24" fill="#ff620d"/>
        <path d="M0 18 10 0h12v6L12 24H0Z"/>
      </pattern>
    </defs>
    <rect width="1200" height="630" fill="#ffefd9"/>
    <rect x="66" y="48" width="88" height="24" fill="url(#seal)"/>
    <text x="170" y="72" font-size="32" font-weight="700" letter-spacing="-1">Release Pick for GitHub</text>
    <g font-size="${zh ? 96 : 106}" font-weight="900" letter-spacing="${zh ? -2 : -3.5}">
      <text x="58" y="227">${first}</text>
      <text x="58" y="345">${second}</text>
    </g>
    <path d="M793 91V51h40m260 0h40v40m0 238v40h-40m-260 0h-40v-40"
      stroke="#16141a" stroke-width="4" fill="none"/>
    <image x="809" y="56" width="308" height="308" href="${icon}"/>
    <rect y="423" width="1200" height="207"/>
    <g font-family="Menlo, Consolas, monospace" font-size="20" fill="#cec7be">
      <text x="64" y="481">LocalSend-1.19.1-android-arm64v8.apk</text>
      <text x="64" y="534">LocalSend-1.19.1-linux-x86-64.AppImage</text>
      <text x="64" y="587">LocalSend-1.19.1-linux-x86-64.deb</text>
      <text x="642" y="481">LocalSend-1.19.1-windows-x86-64.exe</text>
      <text x="642" y="587">LocalSend-1.19.1-windows-x86-64.zip</text>
      <rect x="630" y="505" width="304" height="44" fill="#ff620d"/>
      <text x="678" y="534" font-weight="700" fill="#16141a">LocalSend-1.19.1.dmg</text>
      <path d="M655 516v18m-8-8 8 8 8-8" stroke="#16141a" stroke-width="4" fill="none"/>
    </g>
  </svg>`;
}

try {
  render('store/promo-marquee.png', 1400, 560, promo);
  render('store/promo-small.png', 440, 280, `<svg width="440" height="280" viewBox="260 0 880 560">${promo}</svg>`);
  render('site/public/social.png', 1200, 630, share(false));
  render('site/public/social-zh.png', 1200, 630, share(true));
} finally {
  rmSync(dir, { force: true, recursive: true });
}
