import { useAppStore } from '../stores/useAppStore';

const API_BASE = '/api/v1';

/**
 * The login token lives per browser TAB (sessionStorage), so one tab can be the Steam account and another tab
 * the beta/demo account at the same time and they can play against each other. localStorage only remembers the
 * last login so a freshly opened tab (or a restarted browser) is still signed in; it never overrides a tab
 * that already has its own session.
 */
const TOKEN_KEY = 'upgrader_token';

export function getStoredToken(): string | null {
  try {
    const own = sessionStorage.getItem(TOKEN_KEY);
    if (own) return own;
    const last = localStorage.getItem(TOKEN_KEY);
    if (last) sessionStorage.setItem(TOKEN_KEY, last);
    return last;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // storage unavailable - ignore
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      if (Array.isArray(err.detail)) {
        msg = err.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join(', ');
      } else if (typeof err.detail === 'string') {
        msg = err.detail;
      }
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

const PREFIX_SYMBOLS: Record<string, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
  UAH: '₴',
};

const SUFFIX_SYMBOLS: Record<string, string> = {
  PLN: 'zł',
  CZK: 'Kč',
  SEK: 'kr',
  DKK: 'kr',
  NOK: 'kr',
  CHF: 'CHF',
  HUF: 'Ft',
  RON: 'lei',
  BGN: 'лв',
  RUB: '₽',
};

export function formatCoins(usdValue: number): string {
  const { currency, rates } = useAppStore.getState();
  const rate = rates[currency] ?? 1;
  const converted = usdValue * rate;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: currency === 'HUF' ? 0 : 2,
    maximumFractionDigits: currency === 'HUF' ? 0 : 2,
  }).format(converted);
  if (PREFIX_SYMBOLS[currency]) return `${PREFIX_SYMBOLS[currency]}${formatted}`;
  if (SUFFIX_SYMBOLS[currency]) return `${formatted} ${SUFFIX_SYMBOLS[currency]}`;
  return `${formatted} ${currency}`;
}

export function displayInputToUsd(val: string, rate: number): string {
  const n = Number(val);
  if (!val.trim() || !Number.isFinite(n) || n <= 0) return '';
  return String(Math.round((n / (rate || 1)) * 100) / 100);
}
