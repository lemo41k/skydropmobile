import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, History, Package, Swords, X } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';
import { cbFetch } from './api';
import { MODE_BY_KEY, splitMode } from './modes';

interface HistoryRow {
  kind: 'case' | 'duel';
  id: number;
  status: string;
  max_players: number;
  won: boolean;
  players: string[];
  created_at: number | null;
  // case battles
  mode?: string;
  cases?: number;
  paid?: number;
  total_value?: number;
  prize?: number;
  // skin duels
  entry_price?: number;
  total_pot?: number;
}

/** The player's battles with their numbers: the number is what support asks for when something goes wrong. */
export function BattleHistoryModal({ onClose }: { onClose: () => void }) {
  const language = useAppStore((s) => s.language);
  useAppStore((s) => s.currency);
  const isRu = language === 'ru' || language === 'uk';
  const [copied, setCopied] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['battle-history'],
    queryFn: async () => {
      const [cases, duels] = await Promise.all([
        cbFetch<{ battles: HistoryRow[] }>('/history').catch(() => ({ battles: [] as HistoryRow[] })),
        apiFetch<{ battles: HistoryRow[] }>('/battles/history').catch(() => ({ battles: [] as HistoryRow[] })),
      ]);
      return [...cases.battles, ...duels.battles].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
    },
    staleTime: 0,
  });

  const copy = (row: HistoryRow) => {
    const key = `${row.kind}-${row.id}`;
    const text = `${row.kind === 'case' ? 'Case battle' : 'Skin duel'} #${row.id}`;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
  };

  const statusLabel = (r: HistoryRow): { text: string; cls: string } => {
    if (r.status === 'cancelled') return { text: isRu ? 'Отменён' : 'Cancelled', cls: 'text-bs-muted' };
    if (r.status === 'waiting') return { text: isRu ? 'Ожидание' : 'Waiting', cls: 'text-bs-muted' };
    if (r.status === 'live') return { text: isRu ? 'Идёт' : 'In progress', cls: 'text-bs-accent' };
    return r.won
      ? { text: isRu ? 'Победа' : 'Won', cls: 'text-emerald-400' }
      : { text: isRu ? 'Поражение' : 'Lost', cls: 'text-rose-400' };
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="ui-card w-full max-w-2xl p-6 space-y-4 animate-fade-up max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-bs-text">
            <History className="w-5 h-5 text-bs-accent" />
            {isRu ? 'История битв' : 'Battle history'}
          </div>
          <button onClick={onClose} className="text-bs-muted hover:text-bs-text cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-bs-muted leading-relaxed">
          {isRu
            ? 'Если с батлом возникла проблема, напишите в поддержку и укажите его номер. Нажмите на номер, чтобы скопировать.'
            : 'If something went wrong with a battle, write to support and give its number. Click the number to copy it.'}
        </p>

        {isLoading && <div className="text-xs text-bs-muted py-6 text-center">…</div>}
        {isError && (
          <div className="text-xs text-rose-400 py-6 text-center">{isRu ? 'Не удалось загрузить историю' : 'Could not load the history'}</div>
        )}
        {data && data.length === 0 && (
          <div className="text-xs text-bs-muted py-6 text-center">{isRu ? 'Вы ещё не играли в батлы' : 'You have not played any battles yet'}</div>
        )}

        <div className="space-y-2">
          {data?.map((r) => {
            const st = statusLabel(r);
            const key = `${r.kind}-${r.id}`;
            const isCase = r.kind === 'case';
            const sp = isCase && r.mode ? splitMode(r.mode) : null;
            const meta = sp ? MODE_BY_KEY[sp.base] : null;
            const when = r.created_at ? new Date(r.created_at).toLocaleString(isRu ? 'ru-RU' : 'en-GB') : '';
            return (
              <div key={key} className="rounded-xl border border-bs-line bg-bs-bg/60 p-3 flex items-center gap-3">
                <div className="w-9 h-9 shrink-0 rounded-xl border border-bs-line bg-bs-card flex items-center justify-center">
                  {isCase ? <Package className="w-4 h-4 text-bs-accent" /> : <Swords className="w-4 h-4 text-bs-accent" />}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <button
                      onClick={() => copy(r)}
                      className="flex items-center gap-1 text-[13px] font-bold text-bs-text hover:text-bs-accent cursor-pointer tabular-nums"
                      title={isRu ? 'Скопировать номер' : 'Copy number'}
                    >
                      #{r.id}
                      {copied === key ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 opacity-60" />}
                    </button>
                    <span className="text-[11px] text-bs-muted">
                      {isCase
                        ? `${isRu ? 'Батл кейсами' : 'Case battle'}${meta ? ` · ${translate(language, meta.name)}` : ''}${sp?.team ? ' · 2v2' : ' · 1v1'}`
                        : isRu
                          ? 'Дуэль на скины'
                          : 'Skin duel'}
                    </span>
                    <span className={`text-[11px] font-semibold ${st.cls}`}>{st.text}</span>
                  </div>
                  <div className="text-[11px] text-bs-dim truncate">
                    {when} · {r.players.join(', ')}
                  </div>
                </div>
                <div className="text-right text-[11px] shrink-0 space-y-0.5 tabular-nums">
                  {isCase ? (
                    <>
                      <div className="text-bs-muted flex items-center justify-end gap-1">
                        {isRu ? 'Взнос' : 'Entry'} <Coin className="w-3 h-3" />
                        {formatCoins(r.paid ?? 0)}
                      </div>
                      {r.status === 'finished' && r.won && (
                        <div className="text-emerald-400 font-semibold flex items-center justify-end gap-1">
                          +<Coin className="w-3 h-3" />
                          {formatCoins(r.prize ?? 0)}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="text-bs-muted flex items-center justify-end gap-1">
                        {isRu ? 'Банк' : 'Pot'} <Coin className="w-3 h-3" />
                        {formatCoins(r.total_pot ?? 0)}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
        >
          {translate(language, 'gotIt')}
        </button>
      </div>
    </div>
  );
}
