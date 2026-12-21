import type { ClassifiedAsset } from '../types';
import type { Messages } from '../core/i18n';
import { getArchLabel } from '../core/platform';

export function fileLabel(asset: ClassifiedAsset, m: Messages): string {
  // GitHub generates this label for tag archives. Keep publisher filenames verbatim.
  return asset.isSource && asset.href.includes('/archive/refs/tags/')
    ? asset.name.replace(/^Source code(?=\s*\((?:zip|tar\.gz)\)$)/i, m.source)
    : asset.name;
}

export function formatLabel(format: string, m: Messages): string {
  if (format === 'file') return m.file;
  return format === 'source' ? m.source : format;
}

export function assetDetails(asset: ClassifiedAsset, m: Messages): string {
  return [formatLabel(asset.format, m), getArchLabel(asset.arch, undefined, m), asset.size].filter(Boolean).join(' · ');
}
