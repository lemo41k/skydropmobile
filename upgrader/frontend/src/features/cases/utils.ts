import type { Language } from '../../lib/i18n';

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(63, 124, 234, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Mix a #rrggbb colour with another one (t = 0 -> a, t = 1 -> b). */
export function mixHex(a: string, b: string, t: number): string {
  const pa = (a || '#3f7cea').replace('#', '');
  const pb = (b || '#000000').replace('#', '');
  if (pa.length !== 6 || pb.length !== 6) return a;
  const ch = (i: number) => {
    const x = parseInt(pa.slice(i, i + 2), 16);
    const y = parseInt(pb.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(0)}${ch(2)}${ch(4)}`;
}

export function formatChance(c: number): string {
  if (c >= 10) return c.toFixed(1);
  if (c >= 1) return c.toFixed(2);
  if (c >= 0.01) return c.toFixed(3);
  return c.toFixed(4);
}

export const BADGE_STYLES: Record<string, string> = {
  HOT: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
  NEW: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  'BEST VALUE': 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  TOP: 'bg-amber-400/20 text-amber-200 border-amber-300/40',
};

/* ---------------- local strings (keeps lib/i18n.ts untouched) ---------------- */


type Dict = Record<string, string>;

const EN: Dict = {
  sortAz: 'Name A–Z',
  priceAny: 'Any price',
  containsSkin: 'Contains',
  max: 'MAX',
  maxHint: 'Open as many as you can afford (up to 10)',
  similar: 'Similar cases',
  prevCase: 'Previous case',
  nextCase: 'Next case',
  goUpgrade: 'Upgrade',
  goInventory: 'Inventory',
  results: 'found',
  clear: 'Clear',
  quickRanges: 'Price',
  insta: 'Results instantly for 6+ cases',
  allGroups: 'All',
  byTheme: 'By theme',
  byPrice: 'By price',
  showOnly: 'Show only',
  casesWord: 'cases',
  moreIn: 'More in',
};

const DICT: Partial<Record<Language, Dict>> = {
  en: EN,
  ru: {
    sortAz: 'По названию А–Я',
    priceAny: 'Любая цена',
    containsSkin: 'Есть',
    max: 'МАКС',
    maxHint: 'Открыть на всю доступную сумму (до 10)',
    similar: 'Похожие кейсы',
    prevCase: 'Предыдущий кейс',
    nextCase: 'Следующий кейс',
    goUpgrade: 'Апгрейд',
    goInventory: 'Инвентарь',
    results: 'найдено',
    clear: 'Сбросить',
    quickRanges: 'Цена',
    insta: 'Результат сразу при открытии от 6 кейсов',
    allGroups: 'Все',
    byTheme: 'По темам',
    byPrice: 'По цене',
    showOnly: 'Только эти',
    casesWord: 'кейсов',
    moreIn: 'Ещё в группе',
  },
  uk: {
    sortAz: 'За назвою А–Я',
    priceAny: 'Будь-яка ціна',
    containsSkin: 'Є',
    max: 'МАКС',
    maxHint: 'Відкрити на всю доступну суму (до 10)',
    similar: 'Схожі кейси',
    prevCase: 'Попередній кейс',
    nextCase: 'Наступний кейс',
    goUpgrade: 'Апгрейд',
    goInventory: 'Інвентар',
    results: 'знайдено',
    clear: 'Скинути',
    quickRanges: 'Ціна',
    insta: 'Результат одразу при відкритті від 6 кейсів',
    allGroups: 'Усі',
    byTheme: 'За темами',
    byPrice: 'За ціною',
    showOnly: 'Лише ці',
    casesWord: 'кейсів',
    moreIn: 'Ще в групі',
  },
  pl: {
    sortAz: 'Nazwa A–Z',
    priceAny: 'Dowolna cena',
    containsSkin: 'Zawiera',
    max: 'MAX',
    maxHint: 'Otwórz tyle, na ile Cię stać (do 10)',
    similar: 'Podobne skrzynie',
    prevCase: 'Poprzednia skrzynia',
    nextCase: 'Następna skrzynia',
    goUpgrade: 'Ulepszenie',
    goInventory: 'Ekwipunek',
    results: 'znaleziono',
    clear: 'Wyczyść',
    quickRanges: 'Cena',
    insta: 'Wynik od razu przy 6+ skrzyniach',
    allGroups: 'Wszystkie',
    byTheme: 'Tematycznie',
    byPrice: 'Wg ceny',
    showOnly: 'Tylko te',
    casesWord: 'skrzyń',
    moreIn: 'Więcej w grupie',
  },
};

export function t(lang: Language, key: string): string {
  return DICT[lang]?.[key] ?? EN[key] ?? key;
}

/** Lower-case, strip accents / punctuation so "AK 47", "ak-47" and "ȧk47" all match the same text. */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Price buckets in base coins (converted to the display currency by formatCoins in the UI). */
export const PRICE_RANGES: Array<{ key: string; from: number; to: number }> = [
  { key: 'r1', from: 0, to: 5 },
  { key: 'r2', from: 5, to: 25 },
  { key: 'r3', from: 25, to: 100 },
  { key: 'r4', from: 100, to: 500 },
  { key: 'r5', from: 500, to: Number.POSITIVE_INFINITY },
];
