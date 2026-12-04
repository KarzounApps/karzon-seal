import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ar } from './ar';
import { I18nContext, type I18nContextValue } from './context';
import { en } from './en';
import type { Locale, Translations } from './types';

const LOCALE_STORAGE_KEY = 'karzon-seal-locale';

const DICTIONARIES: Record<Locale, Translations> = {
  en,
  ar,
};

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  const browserLanguages =
    typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language]
      : ['en'];

  for (const lang of browserLanguages) {
    if (lang && lang.toLowerCase().startsWith('ar')) {
      return 'ar';
    }
    if (lang && lang.toLowerCase().startsWith('en')) {
      return 'en';
    }
  }

  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const dir: 'ltr' | 'rtl' = locale === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'ar' : 'en');
  }, [locale, setLocale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir,
      t: DICTIONARIES[locale],
      setLocale,
      toggleLocale,
    }),
    [locale, dir, setLocale, toggleLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
