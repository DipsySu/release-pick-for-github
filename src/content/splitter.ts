import { getMessages, type Messages } from '../core/i18n';

const DEFAULT_WIDTH = 390;
const MIN_WIDTH = 320;
const MAX_WIDTH = 640;
const MIN_NOTES_WIDTH = 360;
const GUTTER_WIDTH = 20;
const KEYBOARD_STEP = 16;

function readWidth(): number {
  const value = Number.parseFloat(document.documentElement.style.getPropertyValue('--grp-split-width'));
  return Number.isFinite(value) ? value : DEFAULT_WIDTH;
}

function getBounds(boxBody: HTMLElement): { min: number; max: number } {
  const style = getComputedStyle(boxBody);
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const maxForBox = Math.floor(boxBody.getBoundingClientRect().width - padding - MIN_NOTES_WIDTH - GUTTER_WIDTH);
  return { min: MIN_WIDTH, max: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, maxForBox)) };
}

function clamp(value: number, { min, max }: { min: number; max: number }): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function syncSplitterLabels(splitter: HTMLElement, m: Messages): void {
  splitter.lang = m.lang;
  splitter.setAttribute('aria-label', m.resizePanel);
  splitter.title = m.resizeHint;
}

/**
 * Creates the draggable gutter for release Split View. The caller owns insertion
 * and removal, while the chosen width is shared by all release cards on this page.
 */
export function createSplitter(boxBody: HTMLElement, m: Messages = getMessages()): HTMLElement {
  const splitter = document.createElement('div');
  splitter.className = 'grp-splitter';
  splitter.tabIndex = 0;
  splitter.setAttribute('role', 'separator');
  splitter.setAttribute('aria-orientation', 'vertical');
  syncSplitterLabels(splitter, m);

  const applyWidth = (requested: number, commit = true) => {
    const bounds = getBounds(boxBody);
    const width = clamp(requested, bounds);
    if (commit) {
      document.documentElement.style.setProperty('--grp-split-width', `${width}px`);
      for (const other of document.querySelectorAll('.grp-splitter')) {
        other.setAttribute('aria-valuenow', String(width));
        other.setAttribute('aria-valuemax', String(bounds.max));
      }
    }
    splitter.setAttribute('aria-valuemin', String(bounds.min));
    splitter.setAttribute('aria-valuemax', String(bounds.max));
    splitter.setAttribute('aria-valuenow', String(width));
    return width;
  };

  applyWidth(readWidth(), false);
  splitter.addEventListener('focus', () => applyWidth(readWidth(), false));

  let pointerId: number | null = null;
  let pointerStartX = 0;
  let widthAtPointerStart = readWidth();

  splitter.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    pointerId = event.pointerId;
    pointerStartX = event.clientX;
    widthAtPointerStart = applyWidth(readWidth(), false);
    splitter.setPointerCapture?.(event.pointerId);
    splitter.classList.add('grp-splitter--dragging');
    event.preventDefault();
  });

  splitter.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    // Moving the gutter right gives space to notes, so the download column shrinks.
    applyWidth(widthAtPointerStart - (event.clientX - pointerStartX));
  });

  const finishPointer = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    if (event.type !== 'lostpointercapture') splitter.releasePointerCapture?.(event.pointerId);
    splitter.classList.remove('grp-splitter--dragging');
  };

  splitter.addEventListener('pointerup', finishPointer);
  splitter.addEventListener('pointercancel', finishPointer);
  splitter.addEventListener('lostpointercapture', finishPointer);

  splitter.addEventListener('dblclick', () => {
    applyWidth(DEFAULT_WIDTH);
  });

  splitter.addEventListener('keydown', (event) => {
    let width: number | null = null;
    const current = clamp(readWidth(), getBounds(boxBody));
    if (event.key === 'ArrowLeft') width = current + KEYBOARD_STEP;
    if (event.key === 'ArrowRight') width = current - KEYBOARD_STEP;
    if (event.key === 'Home') width = getBounds(boxBody).min;
    if (event.key === 'End') width = getBounds(boxBody).max;
    if (width === null) return;
    applyWidth(width);
    event.preventDefault();
  });

  return splitter;
}
