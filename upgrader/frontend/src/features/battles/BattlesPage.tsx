import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Eye, Info, LogIn, Plus, SlidersHorizontal, Swords, Trash2, Users, Zap } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SkinImage } from '../../components/SkinImage';
import { PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';
import type { Battle } from '../../types';
import { BattleArena } from './BattleArena';
import { Modal } from '../casebattles/parts';
import { BattleBuilder } from './BattleBuilder';
import { SkinJoinConfirmModal } from './SkinJoinConfirmModal';

export function BattlesPage() {
  const queryClient = useQueryClient();
  const { user, language, updateBalance } = useAppStore();

  const [maxPrice, setMaxPrice] = useState(1000);
  const [playersFilter, setPlayersFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones only: filters are tucked away
  const [activeBattle, setActiveBattle] = useState<Battle | null>(null);
  const [animateActive, setAnimateActive] = useState(false);
  const [joinTarget, setJoinTarget] = useState<Battle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Battle | null>(null);

  const { data } = useQuery({
    queryKey: ['battles', maxPrice, playersFilter],
    queryFn: () => {
      const params = new URLSearchParams({ price_from: '0', price_to: String(maxPrice) });
      if (playersFilter !== 'all') params.set('players', playersFilter);
      return apiFetch<{ battles: Battle[] }>(`/battles?${params.toString()}`);
    },
    refetchInterval: 4000,
  });

  // the player's own waiting battles: lets the owner come back to a lobby after looking at cases etc.
  const { data: mineData } = useQuery({
    queryKey: ['battles-mine', user?.id],
    queryFn: () => apiFetch<{ battles: Battle[] }>('/battles/mine'),
    enabled: !!user,
    refetchInterval: 4000,
  });
  const myBattles = user ? mineData?.battles ?? [] : [];

  const openRoom = (b: Battle) => {
    setAnimateActive(false);
    setActiveBattle(b);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await apiFetch<{ battle: Battle; new_balance: number | null }>(`/battles/${deleteTarget.id}`, {
      method: 'DELETE',
    });
    if (res.new_balance !== null && res.new_balance !== undefined) updateBalance(res.new_balance);
    setDeleteTarget(null);
    queryClient.invalidateQueries({ queryKey: ['battles'] });
    queryClient.invalidateQueries({ queryKey: ['battles-mine'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  // pressing "Join" only opens the confirmation; the entry is charged when it is confirmed
  const handleJoin = (b: Battle) => {
    if (!user) return alert('Sign in first');
    setJoinTarget(b);
  };

  const confirmJoin = async () => {
    if (!joinTarget) return;
    const res = await apiFetch<{ battle: Battle; new_balance: number }>(`/battles/${joinTarget.id}/join`, {
      method: 'POST',
    });
    updateBalance(res.new_balance);
    setAnimateActive(true);
    setActiveBattle(res.battle);
    setJoinTarget(null);
    queryClient.invalidateQueries({ queryKey: ['battles'] });
    queryClient.invalidateQueries({ queryKey: ['battles-mine'] });
  };

  const handleBotFill = async (battleId: number) => {
    if (!user) return alert('Sign in first');
    try {
      const res = await apiFetch<{ battle: Battle }>(`/battles/${battleId}/join-bot`, {
        method: 'POST',
      });
      setAnimateActive(true);
      setActiveBattle(res.battle);
      queryClient.invalidateQueries({ queryKey: ['battles'] });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    }
  };

  if (activeBattle) {
    return (
      <BattleArena
        battleId={activeBattle.id}
        initialBattle={activeBattle}
        animate={animateActive}
        onBack={() => {
          setActiveBattle(null);
          queryClient.invalidateQueries({ queryKey: ['battles'] });
        }}
      />
    );
  }

  if (createOpen) {
    return (
      <BattleBuilder
        onBack={() => setCreateOpen(false)}
        onCreated={(battle) => {
          setCreateOpen(false);
          setAnimateActive(true);
          setActiveBattle(battle);
        }}
      />
    );
  }

  const battles = data?.battles ?? [];
  const sliderFill = Math.min(100, ((maxPrice - 1) / (1000 - 1)) * 100);

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5 space-y-3 sm:space-y-4">
        <PanelHeader
          title={translate(language, 'battlesTitle')}
          subtitle={translate(language, 'battlesSub')}
          right={
            <button
              onClick={() => setAboutOpen(true)}
              className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              <span className="max-sm:hidden">{translate(language, 'rules')}</span>
            </button>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className={`${filtersOpen ? 'flex' : 'hidden'} sm:flex flex-wrap items-center gap-3 max-sm:w-full max-sm:order-2`}>
            <div className="flex items-center gap-2.5 bg-bs-bg border border-bs-line rounded-xl px-3 py-2">
              <span className="text-xs text-bs-muted tabular-nums">{formatCoins(1)}</span>
              <Coin className="w-3.5 h-3.5" />
              <input
                type="range"
                min={1}
                max={1000}
                step={5}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                style={{ '--fill': `${sliderFill}%` } as React.CSSProperties}
                className="ui-range w-32 sm:w-40"
              />
              <span className="text-xs font-medium text-bs-text tabular-nums">{formatCoins(maxPrice)}</span>
              <Coin className="w-3.5 h-3.5" />
            </div>

            <div className="flex items-center bg-bs-bg border border-bs-line rounded-xl p-1 text-xs font-medium">
              {[
                { key: 'all', label: translate(language, 'all') },
                { key: '2', label: translate(language, 'players2') },
                { key: '3', label: translate(language, 'players3') },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setPlayersFilter(opt.key)}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                    playersFilter === opt.key
                      ? 'bg-bs-card text-bs-text shadow-sm'
                      : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  {opt.key === '2' && <Users className="w-3.5 h-3.5" />}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 max-sm:w-full max-sm:order-1">
            <button
              onClick={() => (user ? setCreateOpen(true) : alert('Sign in first'))}
              className="max-sm:flex-1 max-sm:justify-center max-sm:h-12 max-sm:text-sm px-4 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>{translate(language, 'createBattle')}</span>
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-label="Filters"
              className={`sm:hidden w-12 h-12 shrink-0 rounded-xl border flex items-center justify-center cursor-pointer ${
                filtersOpen || playersFilter !== 'all'
                  ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
                  : 'border-bs-line bg-bs-bg text-bs-muted'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {myBattles.length > 0 && (
        <div className="space-y-3">
          {myBattles.map((b) => (
            <div
              key={`mine-${b.id}`}
              className="ui-card border-bs-accent/50 px-3.5 sm:px-5 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 text-sm">
                <span className="px-2 py-0.5 rounded-md bg-bs-accent/15 text-bs-accent text-[11px] font-semibold">
                  {translate(language, 'sbYourBattle')}
                </span>
                <span className="font-semibold text-bs-text">#{b.id}</span>
                <span className="text-xs text-bs-muted tabular-nums">
                  {b.participants.length}/{b.max_players} · {formatCoins(b.entry_price)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openRoom(b)}
                  className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {translate(language, 'cbRoom')}
                </button>
                {b.creator_id === user?.id && (
                  <button
                    onClick={() => setDeleteTarget(b)}
                    title={translate(language, 'cbDelete')}
                    className="p-2 rounded-xl border border-bs-fail/40 bg-bs-fail/10 hover:bg-bs-fail/20 text-bs-fail cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {battles.map((b) => {
          const mine = !!user && b.participants.some((p) => p.user_id === user.id);
          const isOwner = !!user && b.creator_id === user.id;
          const isLive = b.status === 'live';
          const emptySlots = Math.max(0, b.max_players - b.participants.length);
          return (
            <div
              key={b.id}
              className="ui-card px-3.5 sm:px-5 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 hover:border-bs-line-strong transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center w-16">
                  <span
                    className={`text-[10px] font-semibold ${
                      isLive ? 'text-bs-muted' : 'text-bs-accent'
                    }`}
                  >
                    {isLive ? translate(language, 'finished') : translate(language, 'waiting')}
                  </span>
                  <div
                    className={`my-1 w-9 h-9 rounded-xl border flex items-center justify-center ${
                      isLive
                        ? 'border-bs-line bg-bs-bg text-bs-muted'
                        : 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                    }`}
                  >
                    <Swords className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] text-bs-dim">#{b.id}</span>
                </div>

                <div className="flex items-center gap-2 max-sm:[&>*:nth-child(n+4)]:hidden">
                  {b.pot_items.map((it) => (
                    <div
                      key={it.id}
                      className="relative w-16 h-14 rounded-xl bg-bs-bg border border-bs-line flex items-center justify-center p-1.5 overflow-hidden"
                    >
                      <SkinImage src={it.image_url} alt={it.name} className="w-full h-full" />
                      <div
                        className="absolute inset-x-2 bottom-0 h-[1.5px]"
                        style={{ background: it.rarity_color || '#4b69ff' }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-sm font-semibold text-bs-text tabular-nums">
                <Coin className="w-4 h-4" />
                <span>{formatCoins(b.entry_price)}</span>
              </div>

              <div className="flex items-center gap-2">
                {b.participants.map((p) => {
                  const isWinner = isLive && b.winner_slot === p.slot_index;
                  return (
                    <div key={p.slot_index} className="relative">
                      {isWinner && (
                        <Crown className="w-4 h-4 text-bs-accent absolute -top-3 left-1/2 -translate-x-1/2" />
                      )}
                      <img
                        src={p.avatar_url}
                        alt={p.username}
                        title={`${p.username}${p.roll_score !== null ? ` (${p.roll_score})` : ''}`}
                        className={`w-9 h-9 rounded-full object-cover border ${
                          isWinner ? 'border-bs-accent' : 'border-bs-line'
                        }`}
                      />
                    </div>
                  );
                })}
                {Array.from({ length: emptySlots }).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-9 h-9 rounded-full border border-dashed border-bs-line bg-bs-bg flex items-center justify-center text-bs-dim text-sm"
                  >
                    +
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {!isLive && !mine && (
                  <button
                    onClick={() => handleJoin(b)}
                    className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
                  >
                    {translate(language, 'join')}
                  </button>
                )}
                {!isLive && mine && (
                  <button
                    onClick={() => openRoom(b)}
                    className="px-4 py-2 rounded-xl border border-bs-accent/40 bg-bs-accent/10 hover:bg-bs-accent/20 text-bs-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    {translate(language, 'cbRoom')}
                  </button>
                )}
                {!isLive && isOwner && (
                  <>
                    <button
                      onClick={() => handleBotFill(b.id)}
                      title={translate(language, 'addBotStart')}
                      className="p-2 rounded-xl border border-bs-accent/40 bg-bs-accent/10 hover:bg-bs-accent/20 text-bs-accent cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(b)}
                      title={translate(language, 'cbDelete')}
                      className="p-2 rounded-xl border border-bs-fail/40 bg-bs-fail/10 hover:bg-bs-fail/20 text-bs-fail cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setAnimateActive(false);
                    setActiveBattle(b);
                  }}
                  className="ui-input px-3.5 py-2 text-bs-muted hover:text-bs-text flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{translate(language, 'watch')}</span>
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {joinTarget && (
        <SkinJoinConfirmModal battle={joinTarget} onClose={() => setJoinTarget(null)} onConfirm={confirmJoin} />
      )}

      {deleteTarget && (
        <DeleteBattleModal
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          language={language}
        />
      )}

      {aboutOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ui-card p-6 w-full max-w-md space-y-3 animate-fade-up">
            <div className="text-base font-semibold text-bs-text">{translate(language, 'rules')}</div>
            <p className="text-xs text-bs-muted leading-relaxed">
              {translate(language, 'battleRulesText')}
            </p>
            <button
              onClick={() => setAboutOpen(false)}
              className="w-full py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
            >
              {translate(language, 'gotIt')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DeleteBattleModal({
  onClose,
  onConfirm,
  language,
}: {
  onClose: () => void;
  /** should throw on error, the modal shows the message */
  onConfirm: () => Promise<void>;
  language: Parameters<typeof translate>[0];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  };
  return (
    <Modal onClose={busy ? () => {} : onClose}>
      <div className="text-base font-semibold text-bs-text">{translate(language, 'cbDelete')}</div>
      <p className="text-xs text-bs-muted leading-relaxed">{translate(language, 'cbDeleteConfirm')}</p>
      {error && <div className="text-[12px] text-bs-fail">{error}</div>}
      <div className="flex gap-2">
        <button
          onClick={onClose}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-text text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          {translate(language, 'cbCancel')}
        </button>
        <button
          onClick={run}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl bg-bs-fail hover:opacity-90 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {busy ? '…' : translate(language, 'cbDelete')}
        </button>
      </div>
    </Modal>
  );
}
