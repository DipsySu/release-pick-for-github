import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

function sourceUrl(): string {
  const project = process.env.GITHUB_REPOSITORY || 'DipsySu/release-pick-for-github';
  const url = `https://github.com/${project}`;
  // Source archives have no Git metadata. Actions checks for an exact commit URL before publishing.
  if (!existsSync(resolve(__dirname, '.git'))) return url;
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).trim();
  return `${url}/tree/${commit}`;
}

export function licenseAssets(target: 'extension' | 'website'): Plugin {
  return {
    name: 'license-assets',
    apply: 'build',
    generateBundle() {
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      const read = (file: string) => readFileSync(resolve(__dirname, file), 'utf8');
      emit('LICENSE.txt', read('LICENSE'));
      emit('CC-BY-4.0.txt', read('LICENSES/CC-BY-4.0.txt'));
      emit('TRADEMARKS.md', read('TRADEMARKS.md'));
      emit('NOTICE.txt', `${read('NOTICE.txt')}\nSource code for this build\n${sourceUrl()}\n`);
      // Vite copies public/ directly for the extension. The website only needs the two MIT notices.
      if (target === 'website') {
        for (const name of ['uqr.LICENSE.txt', 'icons.LICENSE.txt']) emit(name, read(`public/${name}`));
      }
    },
  };
}
