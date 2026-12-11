import { effect, Injectable, signal } from '@angular/core';
import { translations, type Lang, type TranslationKey } from './translations';

const STORAGE_KEY = 'immigration-dashboard-lang';

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'ru' || stored === 'en') return stored;
  } catch {
    // Storage unavailable (privacy mode) — fall through to browser language.
  }
  const browserLang = typeof navigator !== 'undefined' ? navigator.language?.toLowerCase() : '';
  return browserLang?.startsWith('ru') ? 'ru' : 'en';
}

/**
 * Interface language (RU/EN). The current value is a signal: components that
 * read it (directly or via `t()`) during rendering re-render on toggle.
 * The choice persists in localStorage; the default follows the browser.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly current = signal<Lang>(initialLang());

  constructor() {
    effect(() => {
      const lang = this.current();
      if (typeof document !== 'undefined') {
        document.title = this.t('app.title');
        document.documentElement.lang = lang;
      }
    });
  }

  set(lang: Lang): void {
    this.current.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Non-fatal: the toggle still works for the session.
    }
  }

  t(key: TranslationKey, params?: Record<string, string | number>): string {
    const template = translations[this.current()][key] ?? translations.ru[key] ?? key;
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
      params[name] !== undefined ? String(params[name]) : `{${name}}`,
    );
  }
}
