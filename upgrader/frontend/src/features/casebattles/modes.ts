import { Crown, Dices, Flag, Target, TrendingDown, TrendingUp } from 'lucide-react';
import type { BaseMode, CbMode } from './types';

export interface ModeMeta {
  key: BaseMode;
  icon: typeof Crown;
  color: string;
  /** i18n keys */
  name: string;
  desc: string;
  /** what the "score" under every player means in this mode */
  scoreLabel: string;
}

export const MODES: ModeMeta[] = [
  { key: 'sum_high', icon: TrendingUp, color: '#3f7cea', name: 'cbModeSumHigh', desc: 'cbModeSumHighDesc', scoreLabel: 'cbScoreTotal' },
  { key: 'sum_low', icon: TrendingDown, color: '#a96bff', name: 'cbModeSumLow', desc: 'cbModeSumLowDesc', scoreLabel: 'cbScoreTotal' },
  { key: 'last_high', icon: Flag, color: '#f5b742', name: 'cbModeLastHigh', desc: 'cbModeLastHighDesc', scoreLabel: 'cbScoreLast' },
  { key: 'last_low', icon: Flag, color: '#38c9a8', name: 'cbModeLastLow', desc: 'cbModeLastLowDesc', scoreLabel: 'cbScoreLast' },
  { key: 'best_drop', icon: Target, color: '#ff6b6b', name: 'cbModeBestDrop', desc: 'cbModeBestDropDesc', scoreLabel: 'cbScoreBest' },
  { key: 'jackpot', icon: Dices, color: '#ffd24a', name: 'cbModeJackpot', desc: 'cbModeJackpotDesc', scoreLabel: 'cbScoreTotal' },
];

export const MODE_BY_KEY: Record<string, ModeMeta> = Object.fromEntries(MODES.map((m) => [m.key, m]));

/** Split a stored battle mode into its rule set and its format (1v1 / 2v2). Legacy 'team' = Classic as 2v2. */
export function splitMode(mode: string): { base: BaseMode; team: boolean } {
  if (mode === 'team') return { base: 'sum_high', team: true };
  if (mode.startsWith('team_')) return { base: mode.slice(5) as BaseMode, team: true };
  return { base: mode as BaseMode, team: false };
}

export function joinMode(base: BaseMode, team: boolean): CbMode {
  return team ? (`team_${base}` as CbMode) : base;
}

/** The number that decides a team: highest single drop for best_drop, otherwise the sum of both teammates. */
export function teamScore(base: BaseMode, scores: number[], team: number): number {
  const mine = scores.filter((_, slot) => teamOf(slot) === team);
  return base === 'best_drop' ? Math.max(0, ...mine) : mine.reduce((a, b) => a + b, 0);
}

export const MAX_ROUNDS = 8;

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(63, 124, 234, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function teamOf(slot: number): number {
  return slot < 2 ? 0 : 1;
}
