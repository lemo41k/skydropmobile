import { create } from 'zustand';
import type { Language } from '../lib/i18n';
import type { LiveDrop, TabKey, UserProfile } from '../types';

export type Currency =
  | 'EUR'
  | 'USD'
  | 'PLN'
  | 'GBP'
  | 'CZK'
  | 'SEK'
  | 'DKK'
  | 'NOK'
  | 'CHF'
  | 'HUF'
  | 'RON'
  | 'BGN'
  | 'UAH'
  | 'RUB';

export const CURRENCIES: Array<{ code: Currency; label: string; symbol: string }> = [
  { code: 'EUR', label: 'EUR (€)', symbol: '€' },
  { code: 'PLN', label: 'PLN (zł)', symbol: 'zł' },
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
  { code: 'CZK', label: 'CZK (Kč)', symbol: 'Kč' },
  { code: 'SEK', label: 'SEK (kr)', symbol: 'kr' },
  { code: 'DKK', label: 'DKK (kr)', symbol: 'kr' },
  { code: 'NOK', label: 'NOK (kr)', symbol: 'kr' },
  { code: 'CHF', label: 'CHF', symbol: 'CHF' },
  { code: 'HUF', label: 'HUF (Ft)', symbol: 'Ft' },
  { code: 'RON', label: 'RON (lei)', symbol: 'lei' },
  { code: 'BGN', label: 'BGN (лв)', symbol: 'лв' },
  { code: 'UAH', label: 'UAH (₴)', symbol: '₴' },
  { code: 'RUB', label: 'RUB (₽)', symbol: '₽' },
];

interface AppState {
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  /** bumps every time any tab button is pressed, so the page resets to its main list view (no Back needed) */
  casesResetNonce: number;

  currency: Currency;
  setCurrency: (c: Currency) => void;
  language: Language;
  setLanguage: (l: Language) => void;
  applyGeoDefaults: (currency: Currency, language: Language) => void;

  rates: Record<string, number>;
  setRates: (r: Record<string, number>) => void;

  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;
  updateBalance: (balance: number) => void;

  onlineCount: number;
  setOnlineCount: (count: number) => void;

  liveDrops: LiveDrop[];
  setLiveDrops: (drops: LiveDrop[]) => void;
  prependDrop: (drop: LiveDrop) => void;
  promoteDrop: (drop: LiveDrop) => void;

  soundEnabled: boolean;
  toggleSound: () => void;
  turboMode: boolean;
  toggleTurbo: () => void;

  pfModalOpen: boolean;
  setPfModalOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'upgrade',
  setActiveTab: (activeTab) =>
    set((s) => ({ activeTab, casesResetNonce: s.casesResetNonce + 1 })),
  casesResetNonce: 0,

  currency: (localStorage.getItem('upgrader_currency') as Currency) || 'EUR',
  setCurrency: (currency) => {
    localStorage.setItem('upgrader_currency', currency);
    set({ currency });
  },
  language: (localStorage.getItem('upgrader_lang') as Language) || 'en',
  setLanguage: (language) => {
    localStorage.setItem('upgrader_lang', language);
    set({ language });
  },
  applyGeoDefaults: (currency, language) =>
    set((s) => ({
      currency: localStorage.getItem('upgrader_currency') ? s.currency : currency,
      language: localStorage.getItem('upgrader_lang') ? s.language : language,
    })),

  rates: {
    USD: 1.0,
    EUR: 0.92,
    PLN: 4.05,
    GBP: 0.79,
    CZK: 23.4,
    SEK: 10.6,
    DKK: 6.87,
    NOK: 10.8,
    CHF: 0.88,
    HUF: 372.0,
    RON: 4.58,
    BGN: 1.8,
    UAH: 41.2,
    RUB: 80.0,
  },
  setRates: (rates) => set({ rates }),

  user: null,
  setUser: (user) => set({ user }),
  updateBalance: (balance) =>
    set((s) => (s.user ? { user: { ...s.user, balance } } : {})),

  onlineCount: 241,
  setOnlineCount: (onlineCount) => set({ onlineCount }),

  liveDrops: [],
  setLiveDrops: (liveDrops) =>
    set({ liveDrops: liveDrops.slice(0, 12).map((d) => ({ ...d, ts: d.ts ?? Date.now() })) }),
  prependDrop: (drop) =>
    set((s) => {
      if (s.liveDrops.some((d) => d.id === drop.id)) return s;
      return { liveDrops: [{ ...drop, ts: drop.ts ?? Date.now() }, ...s.liveDrops].slice(0, 12) };
    }),
  promoteDrop: (drop) =>
    set((s) => ({
      liveDrops: [
        { ...drop, ts: Date.now() },
        ...s.liveDrops.filter((d) => d.id !== drop.id),
      ].slice(0, 12),
    })),

  soundEnabled: localStorage.getItem('upgrader_sound') !== 'false',
  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      localStorage.setItem('upgrader_sound', String(next));
      return { soundEnabled: next };
    }),

  turboMode: localStorage.getItem('upgrader_turbo') === 'true',
  toggleTurbo: () =>
    set((s) => {
      const next = !s.turboMode;
      localStorage.setItem('upgrader_turbo', String(next));
      return { turboMode: next };
    }),

  pfModalOpen: false,
  setPfModalOpen: (pfModalOpen) => set({ pfModalOpen }),
}));
