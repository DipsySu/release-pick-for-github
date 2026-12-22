import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fillPage } from './site/content';

// The website at dipsysu.github.io/release-pick-for-github. It shares code with the extension but is never part of it.
export default defineConfig({
  root: resolve(__dirname, 'site'),
  base: './',
  plugins: [{
    name: 'website',
    transformIndexHtml: { order: 'pre', handler: fillPage },
    // The demo contains the QR code library and icons of others. Their licenses have to come with them.
    generateBundle() {
      for (const fileName of ['uqr.LICENSE.txt', 'icons.LICENSE.txt']) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(__dirname, 'public', fileName)) });
      }
    },
  }],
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
