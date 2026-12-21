import type { PlatformInfo, Settings } from '../types';
import { PLATFORM_ARCHITECTURES, getSupportedArchitectures, normalizeArchitectureOverride, resolveTargetPlatform } from './platform';

export interface PlatformBaseline {
  target: PlatformInfo;
  automatic: boolean;
}

export interface PlatformState {
  repo: string;
  target: PlatformInfo;
  source: 'global' | 'pinned' | 'temporary';
  pinned?: PlatformInfo;
  automatic?: boolean;
  /** What this repository shows without a temporary choice: its pin, else the global default. */
  baseline?: PlatformBaseline;
}

export type PlatformAction = PlatformInfo | 'auto' | 'pin' | 'reset';
export type PlatformHandler = (action: PlatformAction) => Promise<void>;

const PREFIX = 'platform:';

// Decided once, when the user picks. Later default or pin changes never
// discard a temporary choice, so it lasts until a reload or another repository.
function matchesBaseline(choice: PlatformInfo | 'auto', baseline?: PlatformBaseline): boolean {
  if (!baseline) return false;
  if (choice === 'auto') return baseline.automatic;
  return !baseline.automatic && choice.os === baseline.target.os && choice.arch === baseline.target.arch;
}

export function repositoryKey(path: string): string {
  return path.match(/^\/([a-z0-9_-]+\/[a-z0-9_.-]+)(?:\/|$)/i)?.[1].toLowerCase() ?? '';
}

function validPin(value: unknown): value is PlatformInfo {
  if (!value || typeof value !== 'object') return false;
  const { os, arch } = value as PlatformInfo;
  if (!Object.hasOwn(PLATFORM_ARCHITECTURES, os)) return false;
  const options = getSupportedArchitectures(os);
  return !!options?.length && (arch === 'unknown' || options.includes(arch));
}

// A key per explicit pin keeps concurrent edits to different repositories independent.
// Only the global settings use sync. Temporary choices never leave this document.
export class RepoPlatform {
  private readonly pins = new Map<string, PlatformInfo>();
  private repo = '';
  private temporary?: PlatformInfo | 'auto';

  async load() {
    const items = await globalThis.chrome?.storage?.local?.get(null);
    for (const [key, item] of Object.entries(items ?? {})) {
      if (key.startsWith(PREFIX) && validPin(item)) this.pins.set(key.slice(PREFIX.length), item);
    }
  }

  listen(refresh: () => void) {
    globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
      if (area !== 'local') return;
      for (const [key, change] of Object.entries(changes)) {
        if (!key.startsWith(PREFIX)) continue;
        const repo = key.slice(PREFIX.length);
        if (validPin(change.newValue)) this.pins.set(repo, change.newValue);
        else this.pins.delete(repo);
        if (repo === this.repo) refresh();
      }
    });
  }

  visit(path: string): boolean {
    const repo = repositoryKey(path);
    if (repo === this.repo) return false;
    this.repo = repo;
    this.temporary = undefined;
    return true;
  }

  resolve(detected: PlatformInfo, settings: Settings): PlatformState {
    const pinned = this.pins.get(this.repo);
    const fallback = resolveTargetPlatform(detected, settings);
    const baseline: PlatformBaseline = pinned
      ? { target: pinned, automatic: false }
      : {
        target: fallback,
        automatic: settings.osOverride === 'auto'
          && normalizeArchitectureOverride(fallback.os, settings.archOverride) === 'auto',
      };
    const target = this.temporary === 'auto' ? detected : this.temporary ?? baseline.target;
    const source = this.temporary ? 'temporary' : pinned ? 'pinned' : 'global';
    const automatic = this.temporary === 'auto' || (!this.temporary && baseline.automatic);
    return { repo: this.repo, source, target, pinned, automatic, baseline };
  }

  async apply(action: PlatformAction, state: PlatformState): Promise<void> {
    const { repo, target } = state;
    if (!repo || repo !== this.repo) return;
    if (action === 'reset' && this.temporary) {
      this.temporary = undefined;
    } else if (action === 'reset') {
      await chrome.storage.local.remove(PREFIX + repo);
      this.pins.delete(repo);
    } else if (action === 'pin') {
      if (!validPin(target)) return;
      const previous = this.temporary;
      await chrome.storage.local.set({ [PREFIX + repo]: target });
      this.pins.set(repo, target);
      if (repo === this.repo && previous === this.temporary) this.temporary = undefined;
    } else {
      this.temporary = matchesBaseline(action, state.baseline) ? undefined : action;
    }
  }
}
