import type { Language } from './i18n';

/** Russian/Ukrainian UI get the Russian text, everything else the English one (same rule the app already uses inline). */
export function L(language: Language, ru: string, en: string): string {
  return language === 'ru' || language === 'uk' ? ru : en;
}

/** true on screens where the desktop layout is shown (Tailwind `lg`) */
export function isDesktopNow(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
}
