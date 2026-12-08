import { create } from 'zustand';
import { isMyGo, locale as mygoLocale, onLocaleChange } from 'mygo-runtime';
import {
  LOCALE_STORAGE_KEY,
  TRANSLATIONS,
  type Locale,
  type Translations,
} from './translations';

function normalizeLocale(raw: string | undefined | null): Locale {
  if (!raw) return 'en';
  const lower = raw.toLowerCase();
  if (lower.startsWith('zh')) return 'zh-CN';
  return 'en';
}

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh-CN') return saved;
  } catch {
    // ignore storage access errors
  }
  try {
    if (isMyGo()) {
      return normalizeLocale(mygoLocale());
    }
  } catch {
    // fallback to browser navigator
  }
  return normalizeLocale(window.navigator?.language);
}

interface I18nStore {
  locale: Locale;
  hasManualOverride: boolean;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useI18nStore = create<I18nStore>((set, get) => ({
  locale: detectInitialLocale(),
  hasManualOverride:
    typeof window !== 'undefined' &&
    (() => {
      try {
        return Boolean(window.localStorage.getItem(LOCALE_STORAGE_KEY));
      } catch {
        return false;
      }
    })(),
  setLocale: (locale) => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    set({ locale, hasManualOverride: true });
  },
  toggleLocale: () => {
    const next: Locale = get().locale === 'zh-CN' ? 'en' : 'zh-CN';
    get().setLocale(next);
  },
}));

// Sync live OS locale updates inside MyGo desktop runtime if user has not manually pinned a language
if (typeof window !== 'undefined') {
  document.documentElement.lang = useI18nStore.getState().locale;
  try {
    if (isMyGo()) {
      onLocaleChange((newLocale: string) => {
        if (!useI18nStore.getState().hasManualOverride) {
          const normalized = normalizeLocale(newLocale);
          document.documentElement.lang = normalized;
          useI18nStore.setState({ locale: normalized });
        }
      });
    }
  } catch {
    // ignore outside MyGo
  }
}

export function getTranslations(): Translations {
  return TRANSLATIONS[useI18nStore.getState().locale];
}

export function useI18n(): {
  locale: Locale;
  t: Translations;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
} {
  const locale = useI18nStore((s) => s.locale);
  const setLocale = useI18nStore((s) => s.setLocale);
  const toggleLocale = useI18nStore((s) => s.toggleLocale);
  return {
    locale,
    t: TRANSLATIONS[locale],
    setLocale,
    toggleLocale,
  };
}
