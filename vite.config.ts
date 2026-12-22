import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { licenseAssets } from './vite.licenses';

export default defineConfig({
  root: resolve(__dirname, 'src/popup'),
  base: './',
  publicDir: resolve(__dirname, 'public'),
  plugins: [licenseAssets('extension')],
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    minify: 'esbuild',
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/popup.html'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) {
            return 'popup.css';
          }
          return 'assets/[name][extname]';
        },
      },
    },
  },
});
