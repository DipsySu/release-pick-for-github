import { DEFAULT_SETTINGS, type Settings } from '../types';

const memoryFallback: Settings = { ...DEFAULT_SETTINGS };
const extensionId = globalThis.chrome?.runtime?.id;

/**
 * Chrome leaves a content script running in open tabs after its extension is updated or removed,
 * but takes away its access to extension APIs.
 */
export function isOrphaned(): boolean {
  return Boolean(extensionId) && !globalThis.chrome?.runtime?.id;
}

function getChromeStorage(): chrome.storage.SyncStorageArea | null {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      return chrome.storage.sync;
    }
  } catch {
    // Ignore when running outside an extension context (e.g., jsdom tests)
  }
  return null;
}

export async function loadSettings(): Promise<Settings> {
  const storage = getChromeStorage();
  if (!storage) {
    return { ...memoryFallback };
  }
  return new Promise<Settings>((resolve) => {
    storage.get(DEFAULT_SETTINGS, (items) => {
      resolve({
        ...DEFAULT_SETTINGS,
        ...(items as Partial<Settings>),
      });
    });
  });
}

export async function saveSettings(partial: Partial<Settings>): Promise<Settings> {
  if (isOrphaned()) throw new Error('The extension was updated or removed.');
  const current = await loadSettings();
  const next: Settings = { ...current, ...partial };
  Object.assign(memoryFallback, next);

  const storage = getChromeStorage();
  if (!storage) {
    return next;
  }

  return new Promise<Settings>((resolve) => {
    storage.set(partial, () => resolve(next));
  });
}

export function onSettingsChanged(listener: (next: Settings) => void): () => void {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      const handler = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
        if (areaName !== 'sync') return;
        const hasRelevant = Object.keys(changes).some((k) => k in DEFAULT_SETTINGS);
        if (!hasRelevant) return;
        void loadSettings().then(listener);
      };
      chrome.storage.onChanged.addListener(handler);
      return () => {
        chrome.storage.onChanged.removeListener(handler);
      };
    }
  } catch {
    // Ignore outside extension context
  }
  return () => {};
}
