let nextAnchor = 0;

// Use the browser's top layer so menus can extend beyond sticky, scrollable panels.
// Native popovers handle light dismissal, focus restoration and Escape.
export function createPopover(trigger: HTMLButtonElement, label: string, align: 'left' | 'right' = 'right') {
  const menu = document.createElement('div');
  menu.className = 'grp-menu grp-menu--' + align;
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', label);
  trigger.type = 'button';
  trigger.popoverTargetElement = menu;
  // Explicitly associate each menu with its own button, including on multi-release pages.
  const anchor = '--grp-popover-' + ++nextAnchor;
  trigger.style.setProperty('anchor-name', anchor);
  menu.style.setProperty('position-anchor', anchor);
  trigger.setAttribute('aria-expanded', 'false');
  menu.addEventListener('beforetoggle', (event) => {
    const opening = (event as ToggleEvent).newState === 'open';
    trigger.setAttribute('aria-expanded', String(opening));
    if (!opening) return;
    const rect = trigger.getBoundingClientRect();
    // Neither flip direction fits on a short display. Keep the controls reachable.
    const room = Math.max(rect.top, window.innerHeight - rect.bottom);
    menu.classList.toggle('grp-centered', room < (menu.classList.contains('grp-platform-menu') ? 450 : 390));
    if (CSS.supports('top: anchor(bottom)')) return;
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 328)) + 'px';
    const below = window.innerHeight - rect.bottom >= rect.top;
    menu.style.top = below ? rect.bottom + 5 + 'px' : 'auto';
    menu.style.bottom = below ? 'auto' : window.innerHeight - rect.top + 5 + 'px';
    menu.style.maxHeight = Math.max(100, room - 16) + 'px';
  });
  return menu;
}
