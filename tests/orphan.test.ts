import { expect, it, vi } from 'vitest';
import { getMessages } from '../src/core/i18n';

it('steps aside after its extension was updated, without breaking the page that is open', async () => {
  const tag = (name: string) => '/org/app/releases/tag/' + name;
  const render = (name: string) => {
    document.body.innerHTML = `<section data-release-anchor="${name}"><div class="Box">
      <div class="Box-body"><h1>${name}</h1><div class="markdown-body">Notes</div></div>
      <div class="Box-footer"><details-toggle></details-toggle></div>
    </div></section>`;
  };
  const runtime: { id?: string; onMessage: object } = { id: 'abc', onMessage: { addListener: vi.fn() } };
  // What Chrome does once the extension is gone, in every function that needs it.
  const call = () => {
    if (!runtime.id) throw new Error('Extension context invalidated.');
  };
  vi.stubGlobal('chrome', {
    runtime,
    i18n: { getUILanguage: () => { call(); return 'zh-CN'; } },
    storage: {
      local: { get: async () => ({}), set: async () => call() },
      sync: {
        get: (defaults: object, callback: (s: object) => void) => { call(); callback(defaults); },
        set: (_items: object, callback: () => void) => { call(); callback(); },
      },
      onChanged: { addListener: vi.fn() },
    },
  });
  const request = vi.fn(async () => new Response(
    '<li class="Box-row"><a href="/org/app/releases/download/v1/tool.dmg">tool.dmg</a></li>'));
  vi.stubGlobal('fetch', request);
  const go = (path: string, body: () => void) => {
    history.pushState({}, '', path);
    body();
    document.dispatchEvent(new Event('turbo:render'));
    document.dispatchEvent(new Event('turbo:load'));
  };
  try {
    history.replaceState({}, '', tag('v1'));
    render('v1');
    await import('../src/content/index');
    await vi.waitFor(() => expect(document.querySelector('.grp-browse')).not.toBeNull());
    const copy = document.body.cloneNode(true) as HTMLElement;
    delete runtime.id;

    // The open page keeps working, in the same language.
    document.dispatchEvent(new Event('turbo:load'));
    const m = getMessages('zh-CN');
    const platform = document.querySelector('.grp-platform-toggle')!;
    document.querySelector<HTMLButtonElement>('.grp-platform-option[data-os=windows][data-arch=x64]')!.click();
    await vi.waitFor(() => expect(platform.getAttribute('aria-label')).toBe(m.temporaryPlatform('Windows · x64')));
    expect(document.querySelector('.grp-scope-hint')!.textContent).toBe(m.scopeHint);
    expect(document.querySelector('.grp-panel')).not.toBeNull();

    // Only what has to be saved fails, and says so. Some versions of Chrome take the whole storage API away.
    document.querySelector<HTMLButtonElement>('.grp-pin')!.click();
    await vi.waitFor(() => expect(document.querySelector('.grp-scope-hint')!.textContent).toBe(m.pinFailed));
    const quickPick = document.querySelector<HTMLInputElement>('[data-grp-control=repoSidebarQuickPick]')!;
    const { checked } = quickPick;
    for (const storage of [chrome.storage, undefined]) {
      vi.stubGlobal('chrome', { ...chrome, storage });
      quickPick.click();
      expect(quickPick.checked).toBe(!checked);
      await new Promise((resolve) => setTimeout(resolve, 0)); // Before the next check of the page corrects it.
      expect(quickPick.checked).toBe(checked);
    }

    go(tag('v2'), () => render('v2'));
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(document.querySelector('[class*="grp-"]')).toBeNull();
    // Going back must not bring dead controls back, nor leave GitHub's own files hidden. The address
    // changes at once, but the copy can appear much later.
    history.pushState({}, '', tag('v1'));
    document.dispatchEvent(new Event('turbo:load'));
    go(tag('v1'), () => document.body.replaceWith(copy));
    expect(document.querySelector('[class*="grp-"]')).toBeNull();
    expect(document.querySelector('details-toggle')).not.toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
