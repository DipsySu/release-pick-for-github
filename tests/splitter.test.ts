import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSplitter, syncSplitterLabels } from '../src/content/splitter';
import { getMessages } from '../src/core/i18n';

function pointer(type: string, init: Partial<PointerEvent> = {}): PointerEvent {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: init.clientX ?? 0 }) as PointerEvent;
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  return event;
}

describe('createSplitter', () => {
  let boxBody: HTMLElement;
  let splitter: HTMLElement;

  beforeEach(() => {
    document.body.replaceChildren();
    document.documentElement.style.removeProperty('--grp-split-width');
    boxBody = document.createElement('div');
    document.body.appendChild(boxBody);
    vi.spyOn(boxBody, 'getBoundingClientRect').mockReturnValue({ width: 1000 } as DOMRect);
    splitter = createSplitter(boxBody);
  });

  it('keeps every release separator in sync on the current page', () => {
    const other = createSplitter(boxBody);
    boxBody.append(splitter, other);
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(other.getAttribute('aria-valuenow')).toBe('374');
    expect(createSplitter(boxBody).getAttribute('aria-valuenow')).toBe('374');
    other.dispatchEvent(new MouseEvent('dblclick'));
    expect(splitter.getAttribute('aria-valuenow')).toBe('390');
  });

  it('creates an accessible separator at the default width', () => {
    expect(splitter.className).toBe('grp-splitter');
    expect(splitter.getAttribute('role')).toBe('separator');
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');
    expect(splitter.getAttribute('aria-valuemin')).toBe('320');
    expect(splitter.getAttribute('aria-valuemax')).toBe('620');
    expect(splitter.getAttribute('aria-valuenow')).toBe('390');
    expect(document.documentElement.style.getPropertyValue('--grp-split-width')).toBe('');
  });

  it('uses the selected language for its accessible instructions', () => {
    splitter = createSplitter(boxBody, getMessages('zh-CN'));
    expect(splitter.lang).toBe('zh-CN');
    expect(splitter.getAttribute('aria-label')).toBe('调整下载面板宽度');
    expect(splitter.title).toContain('方向键');

    syncSplitterLabels(splitter, getMessages('en'));
    expect(splitter.lang).toBe('en');
    expect(splitter.getAttribute('aria-label')).toBe('Resize download panel');
  });

  it('resizes with the keyboard within bounds and resets with a double click', () => {
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('406');
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('620');
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('620');
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('320');
    splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('390');
  });

  it('uses pointer capture and clamps drag changes', () => {
    const capture = vi.fn();
    const release = vi.fn();
    splitter.setPointerCapture = capture;
    splitter.releasePointerCapture = release;
    splitter.dispatchEvent(pointer('pointerdown', { clientX: 500 }));
    expect(capture).toHaveBeenCalledWith(1);
    expect(splitter.classList.contains('grp-splitter--dragging')).toBe(true);
    splitter.dispatchEvent(pointer('pointermove', { clientX: 900 }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('320');
    splitter.dispatchEvent(pointer('pointermove', { clientX: 0 }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('620');
    splitter.dispatchEvent(pointer('pointerup', { clientX: 0 }));
    expect(release).toHaveBeenCalledWith(1);
    expect(splitter.classList.contains('grp-splitter--dragging')).toBe(false);
  });
});
