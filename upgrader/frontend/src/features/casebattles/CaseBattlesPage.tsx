import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Info, LogIn, Plus, SlidersHorizontal, Swords } from 'lucide-react';
import { formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { EmptyState, PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { fmt } from '../../lib/i18nCaseBattles';
import { useAppStore } from '../../stores/useAppStore';
import { cbFetch, post } from './api';
import { CaseBattleBuilder } from './CaseBattleBuilder';
import { CaseBattleRoom } from './CaseBattleRoom';
import { JoinConfirmModal } from './JoinConfirmModal';
import { MODES } from './modes';
import { Avatar, CaseThumbs, Modal, ModeTag, StatusPill } from './parts';
import type { CaseBattle, CbMode } from './types';

interface Props {
  /** tells the hub whether a sub-view (builder / room) is open, so it can hide its own tab switch */
  onSubview?: (open: boolean) => void;
}

export function CaseBattlesPage({ onSubview }: Props) {
  const queryClient = useQueryClient();
  const { user, language, updateBalance } = useAppStore();

  const [modeFilter, setModeFilter] = useState<CbMode | 'all'>('all');
  const [playersFilter, setPlayersFilter] = useState<'all' | '2' | '3' | '4'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: filters are tucked away
  const [activeId, setActiveId] = useState<number | null>(null);
  const [joinTarget, setJoinTarget] = useState<CaseBattle | null>(null);

  const setView = (create: boolean, id: number | null) => {
    setCreateOpen(create);
    setActiveId(id);
    onSubview?.(create || id !== null);
  };

  const { data } = useQuery({
    queryKey: ['cbattles', modeFilter, playersFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (modeFilter !== 'all') params.set('mode', modeFilter);
      if (playersFilter !== 'all') params.set('players', playersFilter);
      const qs = params.toString();
      return cbFetch<{ battles: CaseBattle[] }>(qs ? `?${qs}` : '');
    },
    refetchInterval: 4000,
  });

  if (createOpen) {
    return <CaseBattleBuilder onBack={() => setView(false, null)} onCreated={(b) => setView(false, b.id)} />;
  }

  if (activeId !== null) {
    return (
      <CaseBattleRoom
        key={activeId}
        battleId={activeId}
        onOpenBattle={(id) => setView(false, id)}
        onBack={() => {
          setView(false, null);
          queryClient.invalidateQueries({ queryKey: ['cbattles'] });
        }}
      />
    );
  }

  const battles = data?.battles ?? [];

  const requireUser = (): boolean => {
    if (user) return true;
    alert(translate(language, 'cbSignInFirst'));
    return false;
  };

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5 space-y-3 sm:space-y-4">
        <PanelHeader
          title={translate(language, 'cbTitle')}
          subtitle={translate(language, 'cbSub')}
          right={
            <button
              onClick={() => setRulesOpen(true)}
              className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              <span className="max-sm:hidden">{translate(language, 'cbRules')}</span>
            </button>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className={`${filtersOpen ? 'flex' : 'hidden'} sm:flex flex-wrap items-center gap-3 max-sm:w-full max-sm:order-2`}>
            <div className="flex flex-wrap items-center bg-bs-bg border border-bs-line rounded-xl p-1 text-xs font-medium gap-0.5">
              <button
                onClick={() => setModeFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  modeFilter === 'all' ? 'bg-bs-card text-bs-text shadow-sm' : 'text-bs-muted hover:text-bs-text'
                }`}
              >
                {translate(language, 'cbAllModes')}
              </button>
              {MODES.map((m) => {
                const Icon = m.icon;
                const active = modeFilter === m.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setModeFilter(m.key)}
                    title={translate(language, m.desc)}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'bg-bs-card text-bs-text shadow-sm' : 'text-bs-muted hover:text-bs-text'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" style={{ color: active ? m.color : undefined }} />
                    <span className="hidden xl:inline">{translate(language, m.name)}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center bg-bs-bg border border-bs-line rounded-xl p-1 text-xs font-medium">
              {(['all', '2', '3', '4'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setPlayersFilter(k)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    playersFilter === k ? 'bg-bs-card text-bs-text shadow-sm' : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  {k === 'all' ? translate(language, 'cbAnyPlayers') : fmt(translate(language, 'cbPlayersN'), { n: k })}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 max-sm:w-full max-sm:order-1">
            <button
              onClick={() => requireUser() && setView(true, null)}
              className="max-sm:flex-1 max-sm:justify-center max-sm:h-12 max-sm:text-sm px-4 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>{translate(language, 'cbCreate')}</span>
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-label="Filters"
              className={`sm:hidden w-12 h-12 shrink-0 rounded-xl border flex items-center justify-center cursor-pointer ${
                filtersOpen || modeFilter !== 'all' || playersFilter !== 'all'
                  ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
                  : 'border-bs-line bg-bs-bg text-bs-muted'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {battles.length === 0 ? (
        <div className="ui-card">
          <EmptyState
            icon={<Swords className="w-5 h-5" />}
            title={translate(language, 'cbNoBattles')}
            hint={translate(language, 'cbNoBattlesHint')}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {battles.map((b) => {
            const waiting = b.status === 'waiting';
            const mine = !!user && b.players.some((p) => p.user_id === user.id);
            const empty = Math.max(0, b.max_players - b.players.length);
            const winnerSlots = b.status === 'waiting' ? [] : b.winners;
            return (
              <div
                key={b.id}
                className="ui-card px-3.5 sm:px-5 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-x-4 sm:gap-x-6 gap-y-2.5 sm:gap-y-3 hover:border-bs-line-strong transition-colors"
              >
                <div className="flex items-center gap-3 sm:gap-4 sm:min-w-[210px]">
                  <div className="flex flex-col items-center gap-1 w-14 sm:w-16">
                    <StatusPill status={b.status} language={language} />
                    <span className="text-[10px] text-bs-dim">#{b.id}</span>
                  </div>
                  <ModeTag mode={b.mode} language={language} />
                </div>

                <div className="flex items-center gap-3">
                  <CaseThumbs cases={b.cases} />
                  <span className="hidden md:inline text-[11px] text-bs-dim whitespace-nowrap">
                    {fmt(translate(language, 'cbCasesN'), { n: b.cases.length })}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-sm font-semibold text-bs-text tabular-nums">
                  <Coin className="w-4 h-4" />
                  <span>{formatCoins(b.cost_per_player)}</span>
                </div>

                <div className="flex items-center gap-2">
                  {b.players.map((p) => (
                    <div key={p.slot_index} title={p.username}>
                      <Avatar
                        player={p}
                        ring={winnerSlots.includes(p.slot_index) ? '#fcd34d' : undefined}
                      />
                    </div>
                  ))}
                  {Array.from({ length: empty }).map((_, i) => (
                    <div
                      key={i}
                      className="w-9 h-9 rounded-full border border-dashed border-bs-line bg-bs-bg flex items-center justify-center text-bs-dim text-sm"
                    >
                      +
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 max-sm:w-full">
                  {waiting && !mine && (
                    <button
                      onClick={() => requireUser() && setJoinTarget(b)}
                      className="max-sm:flex-1 max-sm:h-11 px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
                    >
                      {translate(language, 'cbJoin')}
                    </button>
                  )}
                  {waiting && mine && (
                    <button
                      onClick={() => setView(false, b.id)}
                      className="max-sm:flex-1 max-sm:h-11 max-sm:justify-center px-4 py-2 rounded-xl border border-bs-accent/40 bg-bs-accent/10 hover:bg-bs-accent/20 text-bs-accent text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      {translate(language, 'cbRoom')}
                    </button>
                  )}
                  <button
                    onClick={() => setView(false, b.id)}
                    className="max-sm:h-11 max-sm:flex-1 max-sm:justify-center ui-input px-3.5 py-2 text-bs-muted hover:text-bs-text flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{translate(language, 'cbWatch')}</span>
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {joinTarget && (
        <JoinConfirmModal
          battle={joinTarget}
          onClose={() => setJoinTarget(null)}
          onConfirm={async () => {
            const res = await post<{ battle: CaseBattle; new_balance: number }>(`/${joinTarget.id}/join`, {
              confirm: true,
            });
            updateBalance(res.new_balance);
            queryClient.setQueryData(['cbattle', res.battle.id], { battle: res.battle });
            queryClient.invalidateQueries({ queryKey: ['cbattles'] });
            setJoinTarget(null);
            setView(false, res.battle.id);
          }}
        />
      )}

      {rulesOpen && (
        <Modal onClose={() => setRulesOpen(false)}>
          <div className="text-base font-semibold text-bs-text">{translate(language, 'cbRules')}</div>
          <p className="text-xs text-bs-muted leading-relaxed">{translate(language, 'cbRulesText')}</p>
          <div className="space-y-2.5 pt-1">
            {MODES.map((m) => (
              <ModeTag key={m.key} mode={m.key} language={language} withDesc />
            ))}
          </div>
          <button
            onClick={() => setRulesOpen(false)}
            className="w-full py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
          >
            OK
          </button>
        </Modal>
      )}
    </div>
  );
}
