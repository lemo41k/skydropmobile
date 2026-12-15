import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Search, Trash2, X } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SnowLoader } from '../../components/SnowLoader';
import { EmptyState, PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { fmt } from '../../lib/i18nCaseBattles';
import { useAppStore } from '../../stores/useAppStore';
import type { CaseSummary } from '../../types';
import { CaseArt } from '../cases/CaseArt';
import { post } from './api';
import { MAX_ROUNDS, MODES, hexToRgba, joinMode } from './modes';
import type { BaseMode, CaseBattle } from './types';

interface Props {
  onBack: () => void;
  onCreated: (battle: CaseBattle) => void;
}

const PAGE = 24;

export function CaseBattleBuilder({ onBack, onCreated }: Props) {
  const { user, language, updateBalance } = useAppStore();

  const [players, setPlayers] = useState<2 | 3 | 4>(2);
  const [teams, setTeams] = useState(false); // false = 1 vs 1, true = 2 vs 2
  const [mode, setMode] = useState<BaseMode>('sum_high');
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'asc' | 'desc'>('asc');
  const [visible, setVisible] = useState(PAGE);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['cb-packs'],
    queryFn: () => apiFetch<{ packs: CaseSummary[] }>('/packs'),
    staleTime: 60_000,
  });
  const packs = data?.packs ?? [];
  const bySlug = useMemo(() => new Map(packs.map((p) => [p.slug, p])), [packs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? packs.filter((p) => p.title.toLowerCase().includes(q) || p.skins.some((s) => s.toLowerCase().includes(q)))
      : [...packs];
    list.sort((a, b) => (sort === 'asc' ? a.price_coins - b.price_coins : b.price_coins - a.price_coins));
    return list;
  }, [packs, search, sort]);

  const pickedCases = picked.map((slug) => bySlug.get(slug)).filter((c): c is CaseSummary => !!c);
  const total = pickedCases.reduce((sum, c) => sum + c.price_coins, 0);
  const balance = user?.balance ?? 0;
  const enough = balance + 0.0001 >= total;
  const countOf = (slug: string) => picked.filter((s) => s === slug).length;

  const choosePlayers = (n: 2 | 3 | 4) => {
    setPlayers(n);
    if (n !== 4) setTeams(false); // 2 vs 2 needs exactly 4 players
  };
  const chooseFormat = (team: boolean) => {
    setTeams(team);
    if (team) setPlayers(4);
  };

  const add = (slug: string) => setPicked((p) => (p.length >= MAX_ROUNDS ? p : [...p, slug]));
  const removeAt = (i: number) => setPicked((p) => p.filter((_, idx) => idx !== i));
  const move = (i: number, to: number) =>
    setPicked((p) => {
      if (to < 0 || to >= p.length) return p;
      const next = [...p];
      const [it] = next.splice(i, 1);
      next.splice(to, 0, it);
      return next;
    });

  const submit = async () => {
    if (!user || picked.length === 0 || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await post<{ battle: CaseBattle; new_balance: number }>('', {
        mode: joinMode(mode, teams),
        max_players: players,
        cases: picked,
      });
      updateBalance(res.new_balance);
      onCreated(res.battle);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-5 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5">
        <PanelHeader
          title={translate(language, 'cbBuilderTitle')}
          subtitle={translate(language, 'cbSub')}
          right={
            <button
              onClick={onBack}
              className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{translate(language, 'cbBack')}</span>
            </button>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-5 items-start">
        {/* LEFT: players, mode, cases */}
        <div className="space-y-4 sm:space-y-5 min-w-0">
          <div className="ui-surface p-4 sm:p-5 space-y-3">
            <div className="text-[13px] font-semibold text-bs-text">1. {translate(language, 'cbStepPlayers')}</div>
            <div className="flex items-center gap-2">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => choosePlayers(n)}
                  className={`max-sm:flex-1 sm:w-16 h-12 sm:h-11 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    players === n
                      ? 'border-bs-accent bg-bs-accent/15 text-bs-text'
                      : 'border-bs-line bg-bs-bg text-bs-muted hover:border-bs-line-strong hover:text-bs-text'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="ui-surface p-4 sm:p-5 space-y-3">
            <div className="text-[13px] font-semibold text-bs-text">2. {translate(language, 'cbStepFormat')}</div>
            <div className="grid grid-cols-2 gap-2.5">
              {([false, true] as const).map((team) => {
                const active = teams === team;
                return (
                  <button
                    key={String(team)}
                    onClick={() => chooseFormat(team)}
                    className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-bs-accent bg-bs-accent/15'
                        : 'border-bs-line bg-bs-bg hover:border-bs-line-strong'
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-bs-text">
                      {translate(language, team ? 'cbFormat2v2' : 'cbFormat1v1')}
                    </div>
                    <div className="max-sm:hidden text-[11px] text-bs-muted leading-snug mt-0.5">
                      {translate(language, team ? 'cbFormat2v2Desc' : 'cbFormat1v1Desc')}
                    </div>
                  </button>
                );
              })}
            </div>
            {teams && <div className="text-[11px] text-bs-muted">{translate(language, 'cbTeamNeeds4')}</div>}
          </div>

          <div className="ui-surface p-4 sm:p-5 space-y-3">
            <div className="text-[13px] font-semibold text-bs-text">3. {translate(language, 'cbStepMode')}</div>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
              {MODES.map((m) => {
                const Icon = m.icon;
                const active = mode === m.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setMode(m.key)}
                    className="text-left rounded-xl border p-3 sm:p-3.5 flex flex-col sm:flex-row gap-2 sm:gap-3 transition-all cursor-pointer"
                    style={{
                      borderColor: active ? m.color : 'var(--color-bs-line)',
                      background: active ? hexToRgba(m.color, 0.12) : 'var(--color-bs-bg)',
                      boxShadow: active ? `0 0 0 1px ${m.color}, 0 12px 28px -16px ${m.color}` : undefined,
                    }}
                  >
                    <div
                      className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center"
                      style={{ color: m.color, background: hexToRgba(m.color, 0.16) }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-bs-text">{translate(language, m.name)}</div>
                      <div className={`text-[11px] text-bs-muted leading-snug mt-0.5 ${active ? '' : 'max-sm:hidden'}`}>{translate(language, m.desc)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            {teams && <div className="text-[11px] text-bs-muted">{translate(language, 'cbTeamRule')}</div>}
          </div>

          <div className="ui-surface p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] font-semibold text-bs-text">4. {translate(language, 'cbStepCases')}</div>
              <div className="flex items-center gap-2 max-sm:w-full">
                <div className="relative max-sm:flex-1">
                  <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setVisible(PAGE);
                    }}
                    placeholder={translate(language, 'cbSearchCases')}
                    className="ui-input pl-8 pr-3 py-2 w-full sm:w-52"
                  />
                </div>
                <button
                  onClick={() => setSort((s) => (s === 'asc' ? 'desc' : 'asc'))}
                  className="ui-input px-3 py-2 text-bs-muted hover:text-bs-text cursor-pointer flex items-center gap-1.5"
                >
                  <Coin className="w-3 h-3" />
                  {sort === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {isLoading ? (
              <SnowLoader className="py-12" />
            ) : filtered.length === 0 ? (
              <EmptyState icon={<Search className="w-5 h-5" />} title={translate(language, 'cbNoCasesFound')} />
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {filtered.slice(0, visible).map((c) => {
                    const n = countOf(c.slug);
                    return (
                      <button
                        key={c.slug}
                        onClick={() => add(c.slug)}
                        disabled={picked.length >= MAX_ROUNDS}
                        className="group relative overflow-hidden rounded-2xl border bg-bs-card text-left cursor-pointer transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                        style={{
                          borderColor: n > 0 ? c.color : hexToRgba(c.color, 0.3),
                          boxShadow: n > 0 ? `0 0 0 1px ${c.color}` : undefined,
                        }}
                      >
                        <CaseArt slug={c.slug} color={c.color} color2={c.color2} theme={c.theme} preview={c.preview} />
                        {n > 0 && (
                          <span
                            className="absolute right-2 top-2 z-30 min-w-6 h-6 px-1.5 rounded-full text-[11px] font-bold text-white flex items-center justify-center"
                            style={{ background: c.color }}
                          >
                            ×{n}
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 z-20 px-3 pb-2.5 pt-8 flex items-end justify-between gap-2">
                          <span className="text-[12px] font-semibold text-bs-text truncate">{c.title}</span>
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-bs-text tabular-nums shrink-0">
                            <Coin className="w-3 h-3" />
                            {formatCoins(c.price_coins)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {filtered.length > visible && (
                  <button
                    onClick={() => setVisible((v) => v + PAGE)}
                    className="w-full py-2.5 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-muted hover:text-bs-text text-xs font-medium cursor-pointer"
                  >
                    {translate(language, 'cbShowMore')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* RIGHT: ordered selection + summary */}
        <div className="ui-surface p-4 sm:p-5 space-y-4 xl:sticky xl:top-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-bs-text">{translate(language, 'cbYourOrder')}</div>
              <div className="text-[11px] text-bs-dim">
                {picked.length} / {MAX_ROUNDS} · {fmt(translate(language, 'cbMaxCases'), { n: MAX_ROUNDS })}
              </div>
            </div>
            {picked.length > 0 && (
              <button
                onClick={() => setPicked([])}
                className="text-[11px] text-bs-muted hover:text-bs-fail flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {translate(language, 'cbClear')}
              </button>
            )}
          </div>

          {pickedCases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-bs-line py-8 px-4 text-center text-[12px] text-bs-dim">
              {translate(language, 'cbEmptyOrder')}
              <div className="mt-1 text-[11px]">{translate(language, 'cbOrderHint')}</div>
            </div>
          ) : (
            <div className="space-y-2">
              {pickedCases.map((c, i) => (
                <div
                  key={`${c.slug}-${i}`}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null) move(dragIdx, i);
                    setDragIdx(null);
                  }}
                  onDragEnd={() => setDragIdx(null)}
                  className={`flex items-center gap-2.5 rounded-xl border bg-bs-bg px-2.5 py-2 cursor-grab active:cursor-grabbing ${
                    dragIdx === i ? 'opacity-40' : ''
                  }`}
                  style={{ borderColor: hexToRgba(c.color, 0.4) }}
                >
                  <span className="w-5 text-center text-[11px] font-semibold text-bs-dim tabular-nums">{i + 1}</span>
                  <div
                    className="w-11 h-9 shrink-0 rounded-lg flex items-center justify-center p-0.5"
                    style={{ background: hexToRgba(c.color, 0.14) }}
                  >
                    <img
                      src={c.preview[0]?.image_url || c.image_url}
                      alt={c.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-bs-text truncate">{c.title}</div>
                    <div className="text-[10px] text-bs-dim">{fmt(translate(language, 'cbRound'), { n: i + 1 })}</div>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-bs-text tabular-nums">
                    <Coin className="w-3 h-3" />
                    {formatCoins(c.price_coins)}
                  </span>
                  <div className="flex flex-col">
                    <button
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      className="text-bs-muted hover:text-bs-text disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => move(i, i + 1)}
                      disabled={i === pickedCases.length - 1}
                      className="text-bs-muted hover:text-bs-text disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    onClick={() => removeAt(i)}
                    title={translate(language, 'cbRemove')}
                    className="text-bs-dim hover:text-bs-fail cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-bs-line bg-bs-bg px-3.5 py-3 space-y-2 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-bs-muted">{translate(language, 'cbEntryPerPlayer')}</span>
              <span className="flex items-center gap-1 font-semibold text-bs-text tabular-nums">
                <Coin className="w-3.5 h-3.5" />
                {formatCoins(total)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-bs-muted">{translate(language, 'cbYourBalance')}</span>
              <span className={`flex items-center gap-1 tabular-nums ${enough ? 'text-bs-text' : 'text-bs-fail'}`}>
                <Coin className="w-3.5 h-3.5" />
                {formatCoins(balance)}
              </span>
            </div>
          </div>

          {error && <div className="text-[12px] text-bs-fail">{error}</div>}

          <button
            onClick={submit}
            disabled={!user || picked.length === 0 || !enough || submitting}
            className="w-full py-3 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-[13px] font-semibold cursor-pointer disabled:cursor-not-allowed"
          >
            {!user
              ? translate(language, 'cbSignInFirst')
              : picked.length === 0
                ? translate(language, 'cbSelectCases')
                : !enough
                  ? translate(language, 'cbNotEnough')
                  : submitting
                    ? '…'
                    : fmt(translate(language, 'cbCreateFor'), { price: formatCoins(total) })}
          </button>
        </div>
      </div>

      {/* phones: price + create button stay pinned above the tab bar */}
      <div className="md:hidden h-20" aria-hidden />
      <div className="md:hidden fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-bs-line bg-bs-bg/95 backdrop-blur-xl px-3 py-2.5">
        {error && <div className="text-[11px] text-bs-fail pb-1.5">{error}</div>}
        <div className="flex items-center gap-3">
          <div className="min-w-[84px] text-[11px] leading-tight">
            <div className="text-bs-muted tabular-nums">
              {picked.length} / {MAX_ROUNDS}
            </div>
            <div className={`flex items-center gap-1 text-[14px] font-bold tabular-nums ${enough ? 'text-bs-text' : 'text-bs-fail'}`}>
              <Coin className="w-3.5 h-3.5" />
              {formatCoins(total)}
            </div>
          </div>
          <button
            onClick={submit}
            disabled={!user || picked.length === 0 || !enough || submitting}
            className="flex-1 h-12 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-[14px] font-bold cursor-pointer disabled:cursor-not-allowed"
          >
            {!user
              ? translate(language, 'cbSignInFirst')
              : picked.length === 0
                ? translate(language, 'cbSelectCases')
                : !enough
                  ? translate(language, 'cbNotEnough')
                  : submitting
                    ? '…'
                    : translate(language, 'cbCreate')}
          </button>
        </div>
      </div>
    </div>
  );
}
