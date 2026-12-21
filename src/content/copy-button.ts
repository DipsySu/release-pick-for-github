import type { Messages } from '../core/i18n';
import { el } from './dom';
import { ICONS } from './icons';

export function copyButton(
  value: string, m: Messages, text: string, title: string, success: string, glyph = ICONS.copy,
) {
  const btn = el('button', 'grp-icon-btn');
  btn.type = 'button';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  const label = el('span', 'grp-copy-label', text);
  const icon = el('span', 'grp-copy-icon');
  icon.innerHTML = glyph;
  btn.append(icon, label);

  let resetTimer: number | undefined;
  btn.addEventListener('click', async () => {
    if (btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true');
    window.clearTimeout(resetTimer);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      } else {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } finally {
          ta.remove();
          btn.focus({ preventScroll: true });
        }
      }
    } catch {
      // Permission denied: report it on the control, including for keyboard users.
    }
    btn.removeAttribute('aria-busy');
    btn.classList.toggle('grp-copied', copied);
    btn.classList.toggle('grp-copy-failed', !copied);
    icon.innerHTML = copied ? ICONS.check : glyph;
    label.textContent = copied ? m.copied : m.copyFailed;
    const status = btn.closest('.grp-panel')?.querySelector('.grp-copy-status');
    // A different file can be copied before this button's reset timer fires.
    const announcement = document.createTextNode(copied ? success : m.copyFailed);
    status?.replaceChildren(announcement);
    btn.title = copied ? success : m.copyFailed;
    resetTimer = window.setTimeout(() => {
      btn.classList.remove('grp-copied', 'grp-copy-failed');
      icon.innerHTML = glyph;
      label.textContent = text;
      announcement.remove();
      btn.title = title;
    }, 1600);
  });
  return btn;
}
