import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fillPage } from './site/content';
import { licenseAssets } from './vite.licenses';

// The website at dipsysu.github.io/release-pick-for-github. It shares code with the extension but is never part of it.
export default defineConfig({
  root: resolve(__dirname, 'site'),
  base: './',
  plugins: [
    {
      name: 'website',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          // The moving parts live on the website only, never in the extension.
          const artwork = ['icon.svg', 'peek.svg'].map((name) => readFileSync(resolve(__dirname, 'site', name), 'utf8'));
          return fillPage(html, artwork.join(''));
        },
      },
    },
    licenseAssets('website'),
  ],
  server: { fs: { allow: [__dirname] } },
  build: {
    outDir: resolve(__dirname, 'site-dist'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'site/index.html'),
        zh: resolve(__dirname, 'site/zh/index.html'),
      },
    },
  },
});
