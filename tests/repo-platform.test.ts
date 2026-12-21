import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RepoPlatform, repositoryKey } from '../src/core/repo-platform';
import { DEFAULT_SETTINGS } from '../src/types';

const mac = { os: 'macos', arch: 'arm64' } as const;
const win = { os: 'windows', arch: 'x64' } as const;
const linux = { os: 'linux', arch: 'arm64' } as const;
const settings = { ...DEFAULT_SETTINGS, osOverride: win.os, archOverride: win.arch };
const local = { get: vi.fn(), set: vi.fn(), remove: vi.fn() };
const addListener = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('chrome', { storage: { local, onChanged: { addListener } } });
});
afterEach(() => vi.unstubAllGlobals());

describe('repository platform choice', () => {
  it('keeps a temporary choice within one repository and forgets it across repositories', async () => {
    expect(repositoryKey('/Org_User/Repo.js/releases/tag/nightly')).toBe('org_user/repo.js');
    const session = new RepoPlatform();
    session.visit('/Org_User/Repo.js');
    const current = () => session.resolve(mac, settings);
    expect(current().target).toEqual(win);
    await session.apply(linux, current());
    expect(session.visit('/org_user/repo.js/releases/tag/v2')).toBe(false);
    expect(current()).toMatchObject({ source: 'temporary', target: linux });
    session.visit('/other/Repo.js/releases');
    expect(current()).toMatchObject({ source: 'global', target: win });
    session.visit('/org_user/repo.js');
    expect(current().target).toEqual(win);
    expect(local.set).not.toHaveBeenCalled();
  });

  it('restores in order from temporary auto to pinned to global then detected', async () => {
    const session = new RepoPlatform();
    session.visit('/org/repo/releases');
    const current = () => session.resolve(mac, settings);
    await session.apply(linux, current());
    await session.apply('pin', current());
    expect(local.set).toHaveBeenCalledWith({ 'platform:org/repo': linux });
    expect(current()).toMatchObject({ target: linux, source: 'pinned' });
    await session.apply('auto', current());
    expect(current()).toMatchObject({ target: mac, automatic: true, source: 'temporary', pinned: linux });
    await session.apply('reset', current());
    expect(local.remove).not.toHaveBeenCalled();
    expect(current()).toMatchObject({ target: linux, source: 'pinned' });
    await session.apply('reset', current());
    expect(local.remove).toHaveBeenCalledWith('platform:org/repo');
    expect(current()).toMatchObject({ target: win, source: 'global' });
    expect(session.resolve(mac, DEFAULT_SETTINGS).target).toEqual(mac);
  });

  it('clears redundant temporary state when re-selecting the active global, automatic or pinned baseline', async () => {
    const session = new RepoPlatform();
    session.visit('/org/repo/releases');

    // Global is Auto: switching temporarily to Windows then choosing Auto returns cleanly to global.
    await session.apply(win, session.resolve(mac, DEFAULT_SETTINGS));
    expect(session.resolve(mac, DEFAULT_SETTINGS)).toMatchObject({ source: 'temporary', target: win });
    await session.apply('auto', session.resolve(mac, DEFAULT_SETTINGS));
    expect(session.resolve(mac, DEFAULT_SETTINGS)).toMatchObject({ source: 'global', target: mac, automatic: true });

    // Global has an explicit override: re-selecting that exact OS+arch returns to global.
    await session.apply(linux, session.resolve(mac, settings));
    expect(session.resolve(mac, settings)).toMatchObject({ source: 'temporary', target: linux });
    await session.apply(win, session.resolve(mac, settings));
    expect(session.resolve(mac, settings)).toMatchObject({ source: 'global', target: win, automatic: false });

    // Pinned repository: re-selecting the pinned OS+arch after a temporary visit returns to pinned.
    await session.apply(linux, session.resolve(mac, DEFAULT_SETTINGS));
    await session.apply('pin', session.resolve(mac, DEFAULT_SETTINGS));
    await session.apply(win, session.resolve(mac, DEFAULT_SETTINGS));
    expect(session.resolve(mac, DEFAULT_SETTINGS)).toMatchObject({ source: 'temporary', target: win, pinned: linux });
    await session.apply(linux, session.resolve(mac, DEFAULT_SETTINGS));
    expect(session.resolve(mac, DEFAULT_SETTINGS)).toMatchObject({ source: 'pinned', target: linux, pinned: linux });
  });

  it('reads pins before first render, ignores malformed records and tracks changes from other tabs', async () => {
    const session = new RepoPlatform();
    local.get.mockResolvedValue({ 'platform:org/app': win, 'platform:org/bad': { os: 'macos', arch: 'armv7' },
      'platform:org/wrong': { os: 'constructor', arch: 'unknown' } });
    await session.load();
    const refresh = vi.fn();
    session.listen(refresh);
    const changed = addListener.mock.calls[0][0];
    session.visit('/org/app');
    const current = () => session.resolve(mac, DEFAULT_SETTINGS);
    expect(current().target).toEqual(win);
    changed({ 'platform:org/app': { newValue: linux } }, 'sync');
    expect(refresh).not.toHaveBeenCalled();
    changed({ 'platform:org/app': { newValue: linux } }, 'local');
    expect(refresh).toHaveBeenCalledOnce();
    expect(current().target).toEqual(linux);
    await session.apply(win, current());
    changed({ 'platform:org/app': {} }, 'local');
    expect(current()).toMatchObject({ target: win, source: 'temporary', pinned: undefined });
    for (const repo of ['bad', 'wrong', 'app']) {
      session.visit('/org/' + repo);
      expect(current().source).toBe('global');
    }
  });

  it('never pins another repository when a write finishes after navigation', async () => {
    const session = new RepoPlatform();
    const current = () => session.resolve(mac, DEFAULT_SETTINGS);
    session.visit('/a/app');
    const saving = session.apply('pin', current());
    session.visit('/b/app');
    await session.apply(win, current());
    await saving;
    expect(current()).toMatchObject({ source: 'temporary', target: win, pinned: undefined });
    local.set.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(session.apply('pin', current())).rejects.toThrow();
    expect(current().source).toBe('temporary');
  });
});
