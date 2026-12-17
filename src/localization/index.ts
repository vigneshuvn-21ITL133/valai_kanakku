import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '@/types';
import en from './en.json';
import ta from './ta.json';

export function initI18n(language: Language): void {
  if (i18n.isInitialized) {
    void i18n.changeLanguage(language);
    return;
  }
  void i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, ta: { translation: ta } },
    lng: language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}

export const changeLanguage = (language: Language) => i18n.changeLanguage(language);

/** Translate outside React components (reports, CSV export). */
export const translate = (key: string, params?: Record<string, string | number>): string =>
  i18n.t(key, params ?? {}) as string;

export { i18n };
