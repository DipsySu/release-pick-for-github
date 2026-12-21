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
    if (!opening || CSS.supports('top: anchor(bottom)')) return;
    const rect = trigger.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 328)) + 'px';
    menu.style.top = rect.bottom + 5 + 'px';
    menu.style.maxHeight = Math.max(100, window.innerHeight - rect.bottom - 16) + 'px';
  });
  return menu;
}
