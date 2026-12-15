import type { CatalogItem } from '../types';

const WEAR_FULL: Record<string, string> = {
  FN: 'Factory New',
  MW: 'Minimal Wear',
  FT: 'Field-Tested',
  WW: 'Well-Worn',
  BS: 'Battle-Scarred',
};

const WEAR_SUFFIX = /\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/;

export function splitItemName(name: string): { weapon: string; skin: string } {
  const clean = name.replace(WEAR_SUFFIX, '');
  const idx = clean.indexOf(' | ');
  if (idx === -1) return { weapon: '', skin: clean };
  return { weapon: clean.slice(0, idx), skin: clean.slice(idx + 3) };
}

export function wearLabel(wear: string | null | undefined): string | null {
  if (!wear) return null;
  return WEAR_FULL[wear] ?? wear;
}

export function rarityColor(item: Pick<CatalogItem, 'rarity_color'>): string {
  return item.rarity_color || '#4b69ff';
}

export const RARITY_OPTIONS = [
  'Contraband',
  'Covert',
  'Extraordinary',
  'Classified',
  'Exotic',
  'Restricted',
  'Remarkable',
  'Mil-Spec Grade',
  'High Grade',
  'Industrial Grade',
  'Consumer Grade',
  'Base Grade',
];

export function timeAgo(ts: number | undefined, now: number): string {
  if (!ts) return 'now';
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 5) return 'now';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h`;
}
