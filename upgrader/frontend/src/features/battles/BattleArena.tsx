import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Crown, Trash2, Zap } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SkinImage } from '../../components/SkinImage';
import { SnowLoader } from '../../components/SnowLoader';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';
import type { Battle } from '../../types';
import { UpgradeWheel } from '../upgrade/UpgradeWheel';
import { DeleteBattleModal } from './BattlesPage';
import { SkinJoinConfirmModal } from './SkinJoinConfirmModal';

interface BattleArenaProps {
  battleId: number;
  initialBattle?: Battle;
  onBack: () => void;
  animate?: boolean;
}

function rollToWheelAngle(rollScore: number): number {
  if (rollScore < 50) {
    return -82 + (rollScore / 50) * 164;
  }
  return 98 + ((rollScore - 50) / 50) * 164;
}

const CONFETTI_COLORS = ['#3f7cea', '#5b9bff', '#ffffff', '#2b5bb8'];

export function BattleArena({ battleId, initialBattle, onBack, animate = false }: BattleArenaProps) {
  const queryClient = useQueryClient();
  const { user, language, updateBalance, turboMode } = useAppStore();

  const startsSettled = initialBattle?.status === 'live' && !animate;

  const [countdown, setCountdown] = useState<number | null>(null);
  const [spinning, setSpinning] = useState<Record<number, boolean>>({});
  const [durations, setDurations] = useState<Record<number, number>>({});
  const [flicker, setFlicker] = useState<Record<number, number>>({});
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [slotDone, setSlotDone] = useState<Record<number, boolean>>(() => {
    const m: Record<number, boolean> = {};
    if (startsSettled && initialBattle) {
      for (const p of initialBattle.participants) m[p.slot_index] = true;
    }
    return m;
  });
  const [revealed, setRevealed] = useState<boolean>(startsSettled);
  const [burst, setBurst] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const settledRef = useRef<boolean>(startsSettled);
  const finishedRef = useRef<boolean>(startsSettled);

  const confetti = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 2 + Math.random() * 1.4,
        rot: 360 + Math.random() * 540,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    []
  );

  const { data } = useQuery({
    queryKey: ['battle', battleId],
    queryFn: () => apiFetch<{ battle: Battle }>(`/battles/${battleId}`),
    refetchInterval: (query) => {
      const b = query.state.data?.battle;
      return b?.status === 'waiting' ? 2000 : false;
    },
    initialData: initialBattle ? { battle: initialBattle } : undefined,
  });

  const battle = data?.battle;

  useEffect(() => {
    if (!battle || battle.status !== 'live') return;

    if (settledRef.current) {
      const snapped: Record<number, number> = {};
      const done: Record<number, boolean> = {};
      for (const p of battle.participants) {
        snapped[p.slot_index] = rollToWheelAngle(p.roll_score ?? 50);
        done[p.slot_index] = true;
      }
      setRotations(snapped);
      setSlotDone(done);
      setBurst(false);
      setRevealed(true);
      return;
    }

    settledRef.current = true;
    finishedRef.current = false;

    const timers: number[] = [];
    let flickerTimer = 0;
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };

    const parts = [...battle.participants].sort((a, b) => a.slot_index - b.slot_index);

    setRevealed(false);
    setBurst(false);
    setSlotDone({});
    setSpinning({});
    setRotations({});

    // 1) Countdown 3-2-1 (skipped in turbo mode)
    let startAt = 0;
    if (!turboMode) {
      setCountdown(3);
      later(() => setCountdown(2), 700);
      later(() => setCountdown(1), 1400);
      later(() => setCountdown(null), 2100);
      startAt = 2100;
    }

    // 2) All wheels start together; each next one spins a bit longer, so they stop one by one
    const baseSec = turboMode ? 0.8 : 4.2;
    const stepSec = turboMode ? 0.15 : 0.9;
    const baseSpins = turboMode ? 720 : 1800;
    const durs: Record<number, number> = {};
    const rots: Record<number, number> = {};
    let lastEnd = startAt;
    parts.forEach((p, i) => {
      const dur = baseSec + i * stepSec;
      durs[p.slot_index] = dur;
      rots[p.slot_index] = baseSpins + rollToWheelAngle(p.roll_score ?? 50);
      lastEnd = Math.max(lastEnd, startAt + dur * 1000);
    });

    later(() => {
      const sp: Record<number, boolean> = {};
      for (const p of parts) sp[p.slot_index] = true;
      setDurations(durs);
      setSpinning(sp);
      setRotations(rots);
      flickerTimer = window.setInterval(() => {
        const m: Record<number, number> = {};
        for (const p of parts) m[p.slot_index] = Math.random() * 100;
        setFlicker(m);
      }, 80);
    }, startAt);

    // 3) Each wheel locks its roll when it stops
    parts.forEach((p) => {
      later(() => {
        setSpinning((prev) => ({ ...prev, [p.slot_index]: false }));
        setSlotDone((prev) => ({ ...prev, [p.slot_index]: true }));
      }, startAt + durs[p.slot_index] * 1000 + 60);
    });

    later(() => window.clearInterval(flickerTimer), lastEnd + 100);

    // 4) Short pause, then reveal the winner
    const revealAt = lastEnd + (turboMode ? 150 : 700);
    later(async () => {
      finishedRef.current = true;
      setRevealed(true);
      setBurst(true);
      queryClient.invalidateQueries({ queryKey: ['battles'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      if (user) {
        try {
          const me = await apiFetch<{ balance: number }>('/users/me');
          updateBalance(me.balance);
        } catch {
          // ignore
        }
      }
    }, revealAt);
    later(() => setBurst(false), revealAt + 3200);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(flickerTimer);
      // if we were interrupted mid-animation (e.g. StrictMode re-run), allow a clean restart
      if (!finishedRef.current) settledRef.current = false;
    };
  }, [battle?.status, battle?.participants.length, turboMode]);

  // "Join" opens the confirmation dialog; the entry is charged only after it is confirmed
  const handleJoin = () => {
    if (!user) return alert('Sign in first');
    setJoinOpen(true);
  };

  const confirmJoin = async () => {
    const res = await apiFetch<{ battle: Battle; new_balance: number }>(`/battles/${battleId}/join`, {
      method: 'POST',
    });
    updateBalance(res.new_balance);
    queryClient.setQueryData(['battle', battleId], { battle: res.battle });
    queryClient.invalidateQueries({ queryKey: ['battles-mine'] });
    setJoinOpen(false);
  };

  const confirmDelete = async () => {
    const res = await apiFetch<{ battle: Battle; new_balance: number | null }>(`/battles/${battleId}`, {
      method: 'DELETE',
    });
    if (res.new_balance !== null && res.new_balance !== undefined) updateBalance(res.new_balance);
    queryClient.invalidateQueries({ queryKey: ['battles'] });
    queryClient.invalidateQueries({ queryKey: ['battles-mine'] });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    onBack();
  };

  const handleBotFill = async () => {
    if (!user) return alert('Sign in first');
    try {
      const res = await apiFetch<{ battle: Battle }>(`/battles/${battleId}/join-bot`, {
        method: 'POST',
      });
      queryClient.setQueryData(['battle', battleId], { battle: res.battle });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    }
  };

  if (!battle) {
    return <SnowLoader className="p-8" />;
  }

  const isWaiting = battle.status === 'waiting';
  const isCancelled = battle.status === 'cancelled';
  const isOwner = !!user && battle.creator_id === user.id;
  const showResults = battle.status === 'live' && revealed;
  const anySpinning = Object.values(spinning).some(Boolean);
  const isAnimating = countdown !== null || anySpinning || (battle.status === 'live' && !revealed);
  const winnerParticipant =
    showResults && battle.winner_slot !== null
      ? battle.participants.find((p) => p.slot_index === battle.winner_slot) ?? null
      : null;
  const userInBattle = user && battle.participants.some((p) => p.user_id === user.id);

  const slots = Array.from({ length: battle.max_players }, (_, idx) => {
    return battle.participants.find((p) => p.slot_index === idx) || null;
  });

  const gridColsClass =
    battle.max_players === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : battle.max_players === 3
      ? 'grid-cols-1 md:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4';

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{translate(language, 'back')}</span>
          </button>

          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-base font-semibold text-bs-text">Battle #{battle.id}</span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                  isCancelled
                    ? 'bg-bs-raised text-bs-muted'
                    : isWaiting
                    ? 'bg-bs-accent/15 text-bs-accent'
                    : isAnimating
                    ? 'bg-bs-accent text-white'
                    : 'bg-bs-raised text-bs-muted'
                }`}
              >
                {isCancelled
                  ? translate(language, 'cbCancelled')
                  : isWaiting
                  ? translate(language, 'waiting')
                  : isAnimating
                  ? translate(language, 'spinning')
                  : translate(language, 'finished')}
              </span>
            </div>
            <div className="text-xs text-bs-muted mt-0.5">
              {translate(language, 'entry')} {formatCoins(battle.entry_price)} · {battle.max_players}{' '}
              {translate(language, 'players').toLowerCase()} · {translate(language, 'lowestRollWins')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {battle.pot_items.length > 0 && (
            <div className="flex items-center gap-2.5 bg-bs-bg border border-bs-line rounded-xl px-3 py-1.5">
              <div className="flex items-center -space-x-2">
                {battle.pot_items.slice(0, 4).map((item, i) => (
                  <div
                    key={`${item.id}-${i}`}
                    title={`${item.name} (${formatCoins(item.price_coins)})`}
                  >
                    <SkinImage
                      src={item.image_url}
                      alt={item.name}
                      className="w-11 h-8 rounded bg-bs-surface/80 border border-bs-line/60"
                    />
                  </div>
                ))}
                {battle.pot_items.length > 4 && (
                  <span className="text-[11px] text-bs-muted pl-3">
                    +{battle.pot_items.length - 4}
                  </span>
                )}
              </div>
              <div className="text-xs">
                <div className="text-bs-muted text-[11px]">{translate(language, 'totalPot')}</div>
                <div className="font-semibold text-bs-text flex items-center gap-1 tabular-nums">
                  <Coin className="w-3.5 h-3.5" />
                  <span>{formatCoins(battle.total_pot)}</span>
                </div>
              </div>
            </div>
          )}

          {isWaiting && (
            <div className="flex items-center gap-2">
              {!userInBattle && (
                <button
                  onClick={handleJoin}
                  className="px-4 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer"
                >
                  {translate(language, 'join')} ({formatCoins(battle.entry_price)})
                </button>
              )}
              {isOwner && (
                <>
                  <button
                    onClick={handleBotFill}
                    className="px-4 py-2.5 rounded-xl border border-bs-accent/40 bg-bs-accent/10 hover:bg-bs-accent/20 text-bs-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    <span>{translate(language, 'addBotStart')}</span>
                  </button>
                  <button
                    onClick={() => setDeleteOpen(true)}
                    className="px-4 py-2.5 rounded-xl border border-bs-fail/40 bg-bs-fail/10 hover:bg-bs-fail/20 text-bs-fail text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{translate(language, 'cbDelete')}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {isCancelled && (
        <div className="ui-card p-6 text-center text-sm text-bs-muted">{translate(language, 'sbDeleted')}</div>
      )}

      {joinOpen && (
        <SkinJoinConfirmModal battle={battle} onClose={() => setJoinOpen(false)} onConfirm={confirmJoin} />
      )}

      {deleteOpen && (
        <DeleteBattleModal onClose={() => setDeleteOpen(false)} onConfirm={confirmDelete} language={language} />
      )}

      {countdown !== null && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm pointer-events-none">
          <div className="text-sm uppercase tracking-[0.3em] text-bs-muted mb-4">
            {translate(language, 'battleStarts')}
          </div>
          <div
            key={countdown}
            className="text-[120px] leading-none font-bold text-bs-accent animate-count-pop"
          >
            {countdown}
          </div>
        </div>
      )}

      {burst && (
        <div className="fixed inset-0 z-40 pointer-events-none overflow-hidden">
          {confetti.map((c) => (
            <span
              key={c.id}
              className="confetti-piece"
              style={
                {
                  left: `${c.left}%`,
                  background: c.color,
                  animationDelay: `${c.delay}s`,
                  animationDuration: `${c.dur}s`,
                  '--rot': `${c.rot}deg`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {winnerParticipant && (
        <div className="ui-card border-bs-accent/60 p-4 flex flex-wrap items-center justify-center gap-3 animate-winner-in">
          <Crown className="w-5 h-5 text-bs-accent" />
          <span className="text-sm font-semibold text-bs-text">{winnerParticipant.username}</span>
          <span className="text-xs text-bs-muted">· {translate(language, 'winner')}</span>
          <span className="px-2.5 py-1 rounded-lg bg-bs-accent text-white text-xs font-semibold tabular-nums flex items-center gap-1">
            <Coin className="w-3.5 h-3.5" />
            <span>+{formatCoins(battle.total_pot)}</span>
          </span>
        </div>
      )}

      <div className={`grid ${gridColsClass} gap-5`}>
        {slots.map((participant, idx) => {
          const isWinner = showResults && battle.winner_slot === idx;
          const isLoser = showResults && battle.winner_slot !== idx;
          const rollScore = participant?.roll_score;
          const hitZone = rollScore !== null && rollScore !== undefined && rollScore < 50;

          return (
            <div
              key={idx}
              className={`ui-card p-5 flex flex-col items-center justify-between transition-all duration-300 ${
                isWinner
                  ? 'border-bs-accent/70 shadow-[0_0_32px_-8px_rgba(63,124,234,0.6)] scale-[1.02]'
                  : isLoser
                  ? 'opacity-50'
                  : ''
              }`}
            >
              <div className="w-full flex items-center justify-between pb-3 border-b border-bs-line">
                {participant ? (
                  <div className="flex items-center gap-2.5">
                    <div className="relative">
                      {isWinner && (
                        <Crown className="w-4 h-4 text-bs-accent absolute -top-3 left-1/2 -translate-x-1/2" />
                      )}
                      <img
                        src={participant.avatar_url}
                        alt={participant.username}
                        className={`w-9 h-9 rounded-full object-cover border ${
                          isWinner ? 'border-bs-accent' : 'border-bs-line'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-bs-text flex items-center gap-1.5">
                        <span>{participant.username}</span>
                        {participant.is_bot && (
                          <span className="px-1.5 py-0.5 rounded bg-bs-bg border border-bs-line text-[10px] text-bs-muted">
                            {translate(language, 'bot')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-bs-dim">
                        {translate(language, 'player')} {idx + 1}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 text-bs-dim">
                    <div className="w-9 h-9 rounded-full border border-dashed border-bs-line flex items-center justify-center text-sm">
                      +
                    </div>
                    <div className="text-xs">{translate(language, 'waitingPlayer')}</div>
                  </div>
                )}

                {isWinner && (
                  <div className="flex items-center gap-2">
                    {battle.pot_items.length > 0 && (
                      <div className="flex items-center -space-x-1.5">
                        {battle.pot_items.slice(0, 3).map((item, i) => (
                          <div
                            key={`win-${item.id}-${i}`}
                            title={`${item.name} (${formatCoins(item.price_coins)})`}
                          >
                            <SkinImage
                              src={item.image_url}
                              alt={item.name}
                              className="w-9 h-7 rounded bg-bs-bg border border-bs-accent/40"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-bs-accent text-white text-xs font-semibold tabular-nums">
                      +{formatCoins(battle.total_pot)}
                    </span>
                  </div>
                )}
              </div>

              <div className="my-5">
                <UpgradeWheel
                  winChance={50}
                  rotationDeg={rotations[idx] ?? 0}
                  isSpinning={!!spinning[idx]}
                  durationSec={durations[idx]}
                  turboMode={turboMode}
                  lastResult={slotDone[idx] ? (hitZone ? 'win' : 'lose') : null}
                  size="md"
                />
              </div>

              <div className="w-full text-center pt-3 border-t border-bs-line text-xs">
                {!participant ? (
                  <span className="text-bs-dim">{translate(language, 'emptySlot')}</span>
                ) : isWaiting ? (
                  <span className="text-bs-accent font-medium">{translate(language, 'ready')}</span>
                ) : spinning[idx] ? (
                  <span className="text-bs-muted tabular-nums">
                    {translate(language, 'roll')} {(flicker[idx] ?? 0).toFixed(2)}
                  </span>
                ) : !slotDone[idx] ? (
                  <span className="text-bs-accent font-medium">{translate(language, 'ready')}</span>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-bs-muted">
                      {translate(language, 'roll')} {rollScore?.toFixed(2)}
                    </span>
                    <span
                      className={`font-semibold ${
                        isWinner ? 'text-bs-accent' : hitZone ? 'text-bs-text' : 'text-bs-fail'
                      }`}
                    >
                      {isWinner
                        ? translate(language, 'winner')
                        : hitZone
                        ? translate(language, 'hit')
                        : translate(language, 'missed')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
