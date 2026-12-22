import type { Language } from '../types';
import { en } from './locales/en';
import { zhCN } from './locales/zh-CN';
import { zhTW } from './locales/zh-TW';

export type Messages = typeof en;
type Locale = Exclude<Language, 'auto'>;

const catalogs: Record<Locale, Messages> = { en, 'zh-CN': zhCN, 'zh-TW': zhTW };

export function resolveLocale(tag: string): Locale {
  try {
    const locale = new Intl.Locale(tag.replaceAll('_', '-'));
    if (locale.language === 'zh') {
      // Explicit Hans/Hant wins over regional defaults (e.g. zh-Hans-HK).
      return locale.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN';
    }
  } catch {
    // An invalid or empty browser language uses the default catalog.
  }
  return 'en';
}

let uiLanguage: string | undefined;

export function getMessages(language: Language = 'auto'): Messages {
  if (language !== 'auto' && Object.hasOwn(catalogs, language)) return catalogs[language];
  try {
    uiLanguage = globalThis.chrome?.i18n?.getUILanguage?.();
  } catch {
    // The extension was updated while this page is open. Keep the language it had.
  }
  return catalogs[resolveLocale(uiLanguage || globalThis.navigator?.language || 'en')];
}
