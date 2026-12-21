import { describe, expect, it } from 'vitest';
import {
  getSupportedArchitectures,
  normalizeArchitectureOverride,
  resolveTargetPlatform,
} from '../src/core/platform';
import { DEFAULT_SETTINGS } from '../src/types';

const detected = { os: 'macos', arch: 'arm64' } as const;

describe('platform architecture matrix', () => {
  it('exposes only supported architectures for every selectable operating system', () => {
    expect(getSupportedArchitectures('macos')).toEqual(['arm64', 'x64']);
    expect(getSupportedArchitectures('windows')).toEqual(['x64', 'arm64', 'x86']);
    expect(getSupportedArchitectures('linux')).toContain('armv7');
    expect(getSupportedArchitectures('android')).toContain('armv7');
    expect(getSupportedArchitectures('ios')).toEqual(['arm64']);
  });

  it('normalizes stale or incompatible architecture overrides to Auto', () => {
    expect(normalizeArchitectureOverride('macos', 'armv7')).toBe('auto');
    expect(normalizeArchitectureOverride('ios', 'x64')).toBe('auto');
    expect(normalizeArchitectureOverride('android', 'armv7')).toBe('armv7');
    expect(resolveTargetPlatform(detected, { ...DEFAULT_SETTINGS, archOverride: 'x64' }).arch).toBe('x64');
    expect(resolveTargetPlatform(detected, { ...DEFAULT_SETTINGS, archOverride: 'armv7' })).toEqual(detected);
  });

  it('does not expose an incompatible architecture from older stored settings', () => {
    expect(resolveTargetPlatform(detected, {
      ...DEFAULT_SETTINGS,
      osOverride: 'macos',
      archOverride: 'armv7',
    })).toEqual({ os: 'macos', arch: 'arm64' });
    expect(resolveTargetPlatform(detected, {
      ...DEFAULT_SETTINGS,
      osOverride: 'android',
      archOverride: 'armv7',
    })).toEqual({ os: 'android', arch: 'armv7' });
    expect(resolveTargetPlatform(detected, DEFAULT_SETTINGS)).toEqual(detected);
  });
});
