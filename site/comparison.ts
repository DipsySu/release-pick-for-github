/** Desktop keeps the divider position. Small screens keep the last full image tapped. */
export function setupComparison(section: HTMLElement) {
  const range = section.querySelector<HTMLInputElement>('.compare-range')!;
  const before = section.querySelector<HTMLButtonElement>('.compare-before')!;
  const after = section.querySelector<HTMLButtonElement>('.compare-after')!;
  const reset = section.querySelector<HTMLButtonElement>('.compare-reset')!;
  const toggle = section.querySelector<HTMLButtonElement>('.compare-toggle')!;
  const views = section.querySelectorAll('.compare-view');
  const mobile = window.matchMedia?.('(max-width: 700px)');
  let showOriginal = false;

  function render() {
    const percent = mobile?.matches ? (showOriginal ? 100 : 0) : range.valueAsNumber;
    section.style.setProperty('--before', percent + '%');
    section.classList.toggle('compare-single', percent === 100 || percent === 0);
    before.setAttribute('aria-pressed', String(percent === 100));
    after.setAttribute('aria-pressed', String(percent === 0));
    reset.setAttribute('aria-pressed', String(percent > 0 && percent < 100));
    range.setAttribute('aria-valuetext', `${before.textContent} ${percent}%, ${after.textContent} ${100 - percent}%`);
    const next = showOriginal ? after : before;
    toggle.setAttribute('aria-label', next.textContent!);
    views[0].setAttribute('aria-hidden', String(percent === 0));
    views[1].setAttribute('aria-hidden', String(percent === 100));
  }
  function select(original: boolean) {
    if (mobile?.matches) showOriginal = original;
    else range.value = original ? range.max : range.min;
    render();
  }
  range.addEventListener('input', render);
  before.addEventListener('click', () => select(true));
  after.addEventListener('click', () => select(false));
  reset.addEventListener('click', () => {
    range.value = range.defaultValue;
    render();
  });
  toggle.addEventListener('click', () => select(!showOriginal));
  mobile?.addEventListener('change', render);
  render();
  section.classList.add('compare-ready');
}
