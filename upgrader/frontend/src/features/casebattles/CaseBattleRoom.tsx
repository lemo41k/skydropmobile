import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, Check, Clock, Crown, ShieldCheck, SkipForward, Trash2, X, Zap } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SkinImage } from '../../components/SkinImage';
import { SnowLoader } from '../../components/SnowLoader';
import { translate } from '../../lib/i18n';
import { fmt } from '../../lib/i18nCaseBattles';
import { splitItemName } from '../../lib/items';
import { sfx } from '../../lib/sound';
import { useAppStore } from '../../stores/useAppStore';
import type { CaseDetail, CatalogItem } from '../../types';
import { StarFx } from './StarFx';
import { CaseReel } from '../cases/CaseRoller';
import { cbFetch, post } from './api';
import { JoinConfirmModal } from './JoinConfirmModal';
import { MODE_BY_KEY, hexToRgba, joinMode, splitMode, teamOf, teamScore } from './modes';
import { Avatar, Modal, ModeTag, StatusPill } from './parts';
import type { CaseBattle, CbPlayer } from './types';

interface Props {
  battleId: number;
  onBack: () => void;
  onOpenBattle?: (id: number) => void;
}

const NOOP = () => {};
/** how long (ms, un-scaled) a reel spins inside one round; the rest of the round is the "look at it" pause */
const SPIN_MS = 4600;
const STAR_START = SPIN_MS + 200; // the falling star starts a moment after the reels have stopped
const TIEBREAK_MS = 5200; // random-winner roulette that plays when the totals are tied
const ITEM_H = 76;
const REEL_H = ITEM_H * 3 + 12;

const GRID_COLS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
};

type Phase = 'lobby' | 'countdown' | 'round' | 'tiebreak' | 'done';
type ApiRes = { battle?: CaseBattle; new_balance?: number };

export function CaseBattleRoom({ battleId, onBack, onOpenBattle }: Props) {
  const queryClient = useQueryClient();
  const { user, language, updateBalance, turboMode, soundEnabled } = useAppStore();

  const [skipped, setSkipped] = useState(false);
  const [joinSlot, setJoinSlot] = useState<number | null>(null);
  const [confirmKind, setConfirmKind] = useState<'delete' | 'leave' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const sawLiveRef = useRef(false);

  const { data, dataUpdatedAt, isError } = useQuery({
    queryKey: ['cbattle', battleId],
    queryFn: () => cbFetch<{ battle: CaseBattle }>(`/${battleId}`),
    refetchInterval: (query) => {
      const b = query.state.data?.battle;
      if (!b || b.status === 'waiting') return 2500;
      return b.status === 'live' ? 3000 : false;
    },
  });
  const battle = data?.battle;

  // ---- animation clock (server time = local time + skew; skew is fixed when the data arrived) ----
  const speed = turboMode ? 2.2 : 1;
  const skew = battle ? battle.server_now - dataUpdatedAt : 0;
  const rounds = battle?.cases.length ?? 0;
  const roundMs = battle?.round_ms ?? 6500;

  let phase: Phase = 'lobby';
  let cur = 0;
  let inRound = 0;
  let countdownLeft = 0;
  let tbElapsed = 0;
  let t = 0;
  if (battle && (battle.status === 'live' || battle.status === 'finished') && battle.started_at != null) {
    t = skipped ? Number.POSITIVE_INFINITY : (Date.now() + skew - battle.started_at) * speed;
    if (t < 0) {
      phase = 'countdown';
      countdownLeft = Math.max(1, Math.ceil(-t / 1000));
    } else if (t < rounds * roundMs) {
      phase = 'round';
      cur = Math.floor(t / roundMs);
      inRound = t - cur * roundMs;
    } else if (battle.tiebreak && t < rounds * roundMs + TIEBREAK_MS) {
      phase = 'tiebreak';
      cur = Math.max(0, rounds - 1);
      tbElapsed = t - rounds * roundMs;
    } else {
      phase = 'done';
      cur = Math.max(0, rounds - 1);
    }
  }

  // re-render while something is animating
  const [, setTick] = useState(0);
  const animating = phase === 'countdown' || phase === 'round' || phase === 'tiebreak';
  const tickMs = phase === 'tiebreak' ? 70 : 120;
  useEffect(() => {
    if (!animating) return;
    const id = window.setInterval(() => setTick((n) => n + 1), tickMs);
    return () => window.clearInterval(id);
  }, [animating, tickMs]);

  // ---- case pools for the reels ----
  const slugKey = battle ? battle.cases.map((c) => c.slug).join('|') : '';
  const slugs = useMemo(() => (slugKey ? [...new Set(slugKey.split('|'))] : []), [slugKey]);
  const packQueries = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ['pack-detail', slug],
      queryFn: () => apiFetch<CaseDetail>(`/packs/${slug}`),
      staleTime: 5 * 60_000,
      enabled: phase !== 'lobby',
    })),
  });
  const poolKey = packQueries.map((q) => q.dataUpdatedAt).join(',');
  const pools = useMemo(() => {
    const m = new Map<string, CaseDetail['items']>();
    slugs.forEach((slug, i) => {
      const d = packQueries[i]?.data;
      if (d) m.set(slug, d.items);
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolKey, slugKey]);

  const dropsLen = battle?.drops.length ?? 0;
  const fallbackPool = useMemo(
    () => (battle ? battle.drops.filter((d) => d.round === cur).map((d) => ({ drop_chance: 1, item: d.base_item ?? d.item })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [battle?.id, cur, dropsLen]
  );

  const dropMap = useMemo(() => {
    const m = new Map<string, CatalogItem>();
    battle?.drops.forEach((d) => m.set(`${d.round}:${d.slot}`, d.item));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.id, dropsLen]);

  // falling star: the reel stops on the skin that really dropped (base), the star then turns it into `item`
  const baseMap = useMemo(() => {
    const m = new Map<string, CatalogItem>();
    battle?.drops.forEach((d) => {
      if (d.star && d.base_item) m.set(`${d.round}:${d.slot}`, d.base_item);
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.id, dropsLen]);
  const starFxMs = Math.max(800, Math.min(1500, roundMs - STAR_START - 200)); // un-scaled

  const spinDur = useMemo(
    () => Math.max(600, (SPIN_MS - inRound) / speed),
    // computed once when a round starts (reels must not restart on every tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, phase === 'round', speed]
  );

  // ---- derived state ----
  const mySlot = battle && user ? battle.players.find((p) => p.user_id === user.id)?.slot_index : undefined;
  const isMember = mySlot !== undefined;
  const isOwner = !!battle && !!user && battle.creator_id === user.id;
  const iWon = !!battle && mySlot !== undefined && battle.winners.includes(mySlot);

  let revealed = 0;
  if (phase === 'done' || phase === 'tiebreak') revealed = rounds;
  else if (phase === 'round') {
    for (let r = 0; r <= cur; r++) if (t >= r * roundMs + SPIN_MS + 300) revealed = r + 1;
  }

  // per player: a round counts as revealed when its reel has stopped; star drops wait until the star has played
  const revealedOf = (slot: number): number => {
    if (phase === 'done' || phase === 'tiebreak') return rounds;
    if (phase !== 'round') return 0;
    let n = 0;
    for (let r = 0; r <= cur; r++) {
      const delay = baseMap.has(`${r}:${slot}`) ? STAR_START + starFxMs : SPIN_MS + 300;
      if (t >= r * roundMs + delay) n = r + 1;
    }
    return n;
  };

  // sound + inventory refresh once an animated battle finishes
  useEffect(() => {
    if (phase === 'countdown' || phase === 'round' || phase === 'tiebreak') sawLiveRef.current = true;
    if (phase === 'done' && sawLiveRef.current) {
      sawLiveRef.current = false;
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      if (soundEnabled && iWon) sfx.win();
    }
  }, [phase, iWon, soundEnabled, queryClient]);

  // ---- actions ----
  const run = async (fn: () => Promise<ApiRes>): Promise<boolean> => {
    setBusy(true);
    setActionError('');
    try {
      const res = await fn();
      if (res.new_balance !== undefined) updateBalance(res.new_balance);
      if (res.battle) queryClient.setQueryData(['cbattle', battleId], { battle: res.battle });
      queryClient.invalidateQueries({ queryKey: ['cbattles'] });
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addBot = (slot: number) => run(() => post<ApiRes>(`/${battleId}/bots`, { slot_index: slot }));
  const fillBots = () => run(() => post<ApiRes>(`/${battleId}/bots`, { fill: true }));
  const startWithBots = () => run(() => post<ApiRes>(`/${battleId}/bots`, { start: true }));
  const removeBot = (slot: number) => run(() => cbFetch<ApiRes>(`/${battleId}/bots/${slot}`, { method: 'DELETE' }));

  // owner of a finished battle: create the same one again (same cases, mode and player count)
  const rematch = async () => {
    if (!battle || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await post<{ battle: CaseBattle; new_balance: number }>('', {
        mode: (() => {
          const m = splitMode(battle.mode);
          return joinMode(m.base, m.team);
        })(),
        max_players: battle.max_players,
        cases: battle.cases.map((c) => c.slug),
      });
      updateBalance(res.new_balance);
      queryClient.setQueryData(['cbattle', res.battle.id], { battle: res.battle });
      queryClient.invalidateQueries({ queryKey: ['cbattles'] });
      onOpenBattle?.(res.battle.id);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const requireUser = (): boolean => {
    if (user) return true;
    alert(translate(language, 'cbSignInFirst'));
    return false;
  };

  // ---- early returns (after every hook) ----
  if (!battle) {
    return (
      <div className="p-3 sm:p-6 lg:p-8 max-w-[1520px] mx-auto">
        {isError ? (
          <div className="ui-card p-8 text-center space-y-4">
            <div className="text-sm text-bs-muted">{translate(language, 'cbNoBattles')}</div>
            <BackButton onBack={onBack} label={translate(language, 'cbBackToList')} />
          </div>
        ) : (
          <SnowLoader className="py-24" />
        )}
      </div>
    );
  }

  const { base: baseMode, team: isTeam } = splitMode(battle.mode);
  const waiting = battle.status === 'waiting';
  const cancelled = battle.status === 'cancelled';
  const freeCount = battle.max_players - battle.players.length;
  const currentCase = battle.cases[Math.min(cur, Math.max(0, rounds - 1))];
  const accent = currentCase?.color ?? '#3f7cea';
  const bySlot = new Map(battle.players.map((p) => [p.slot_index, p]));
  const slots = Array.from({ length: battle.max_players }, (_, i) => i);
  const totalSum = battle.scores.reduce((a, b) => a + b, 0);
  const teamTotals = [0, 0];
  if (isTeam && (phase === 'done' || phase === 'tiebreak')) {
    // the number that decides a team in this mode (sum / combined last drops / best single drop)
    teamTotals[0] = teamScore(baseMode, battle.scores, 0);
    teamTotals[1] = teamScore(baseMode, battle.scores, 1);
  }

  // who is tied (for the random-winner roulette): one unit per tied player, or per team in team mode
  const tieUnits: number[][] = (() => {
    if (!battle.tiebreak || battle.winners.length === 0) return [];
    if (isTeam) return [[0, 1], [2, 3]];
    const ref = battle.scores[battle.winners[0]];
    return slots.filter((sl) => bySlot.has(sl) && Math.abs((battle.scores[sl] ?? 0) - ref) <= 0.005).map((sl) => [sl]);
  })();
  const tieWinnerIdx = Math.max(0, tieUnits.findIndex((u) => u.includes(battle.winners[0])));

  const slotTotal = (slot: number): number => {
    let sum = 0;
    const rev = revealedOf(slot);
    for (let r = 0; r < rev; r++) sum += dropMap.get(`${r}:${slot}`)?.price_coins ?? 0;
    return sum;
  };

  const renderColumn = (slot: number) => {
    const p = bySlot.get(slot);
    const isWinner = phase === 'done' && battle.winners.includes(slot);
    const style: CSSProperties = isWinner
      ? { borderColor: '#fcd34d', boxShadow: '0 0 0 1px #fcd34d, 0 16px 40px -18px #fcd34d' }
      : phase === 'done'
        ? { opacity: 0.8 }
        : {};
    return (
      <div key={slot} className="ui-card p-3 flex flex-col gap-3 relative min-w-0 transition-all" style={style}>
        {isWinner && <Crown className="w-5 h-5 text-amber-300 absolute -top-3 left-1/2 -translate-x-1/2 drop-shadow" />}

        {p ? <ColumnHeader p={p} battle={battle} userId={user?.id} language={language} /> : <EmptyHeader />}

        {/* body */}
        {phase === 'lobby' && (
          <LobbyBody
            p={p}
            waiting={waiting}
            isOwner={isOwner}
            isMember={isMember}
            busy={busy}
            language={language}
            onJoin={() => requireUser() && setJoinSlot(slot)}
            onAddBot={() => addBot(slot)}
            onRemoveBot={() => removeBot(slot)}
            cancelled={cancelled}
          />
        )}

        {(phase === 'countdown' || phase === 'round') && (
          <>
            {phase === 'round' ? (
              <div className="relative">
                <CaseReel
                  key={`${battle.id}-${cur}-${slot}`}
                  pool={pools.get(currentCase.slug) ?? fallbackPool}
                  winner={baseMap.get(`${cur}:${slot}`) ?? dropMap.get(`${cur}:${slot}`) ?? fallbackPool[0].item}
                  star={baseMap.has(`${cur}:${slot}`)}
                  durationMs={spinDur}
                  color={accent}
                  height={REEL_H}
                  itemH={ITEM_H}
                  onDone={NOOP}
                />
                {(() => {
                  const base = baseMap.get(`${cur}:${slot}`);
                  const final = dropMap.get(`${cur}:${slot}`);
                  const off = inRound - STAR_START;
                  if (!base || !final || off < 0 || off >= starFxMs) return null;
                  return (
                    <StarFx
                      key={`${battle.id}-${cur}-${slot}-star`}
                      from={base}
                      item={final}
                      durationMs={starFxMs / speed}
                      offsetMs={off / speed}
                      height={REEL_H}
                    />
                  );
                })()}
              </div>
            ) : (
              <div
                className="rounded-xl border border-bs-line bg-[#070a0f] flex items-center justify-center"
                style={{ height: REEL_H }}
              >
                <Clock className="w-6 h-6 text-bs-dim animate-soft-pulse" />
              </div>
            )}
            <RevealedChips slot={slot} revealed={revealedOf(slot)} dropMap={dropMap} starKeys={baseMap} />
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-bs-muted">{translate(language, 'cbTotal')}</span>
              <span className="flex items-center gap-1 font-semibold text-bs-text tabular-nums">
                <Coin className="w-3.5 h-3.5" />
                {formatCoins(slotTotal(slot))}
              </span>
            </div>
          </>
        )}

        {(phase === 'done' || phase === 'tiebreak') && p && (
          <DoneBody
            slot={slot}
            battle={battle}
            dropMap={dropMap}
            isWinner={isWinner}
            totalSum={totalSum}
            language={language}
          />
        )}
      </div>
    );
  };

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-5 max-w-[1520px] mx-auto">
      {/* header */}
      <div className="ui-surface p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <BackButton onBack={onBack} label={translate(language, 'cbBackToList')} />
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-bs-text">
                {translate(language, 'cbRoom')} #{battle.id}
              </span>
              <StatusPill status={phase === 'done' && battle.status === 'live' ? 'finished' : battle.status} language={language} />
            </div>
            <ModeTag mode={battle.mode} language={language} withDesc hideDescOnPhone />
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] text-bs-dim">{translate(language, 'cbEntry')}</div>
              <div className="flex items-center gap-1 text-sm font-semibold text-bs-text tabular-nums">
                <Coin className="w-4 h-4" />
                {formatCoins(battle.cost_per_player)}
              </div>
            </div>
            {(phase === 'countdown' || phase === 'round' || phase === 'tiebreak') && (
              <button
                onClick={() => setSkipped(true)}
                className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {translate(language, 'cbSkip')}
              </button>
            )}
          </div>
        </div>

        {/* round track */}
        <div className="flex flex-wrap items-center gap-2">
          {battle.cases.map((c, i) => {
            const active = phase === 'round' && i === cur;
            const doneRound = i < revealed || phase === 'done';
            return (
              <div
                key={`${c.slug}-${i}`}
                title={c.title}
                className="relative w-[68px] rounded-xl border bg-bs-bg px-1.5 pt-1.5 pb-1 text-center transition-all"
                style={{
                  borderColor: active ? c.color : hexToRgba(c.color, 0.3),
                  boxShadow: active ? `0 0 0 1px ${c.color}, 0 10px 24px -12px ${c.color}` : undefined,
                  opacity: doneRound && !active ? 0.55 : 1,
                }}
              >
                <div className="h-8 flex items-center justify-center">
                  <img src={c.preview[0]?.image_url || c.image_url} alt={c.title} className="max-h-full object-contain" />
                </div>
                <div className="text-[9px] text-bs-muted truncate mt-0.5">{c.title}</div>
                {doneRound && !active && (
                  <Check className="w-3 h-3 text-emerald-400 absolute right-1 top-1" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cancelled && (
        <div className="ui-card p-6 text-center text-sm text-bs-muted">{translate(language, 'cbWasDeleted')}</div>
      )}

      {/* countdown banner */}
      {phase === 'countdown' && (
        <div className="ui-card p-5 text-center">
          <div className="text-[11px] text-bs-muted">{translate(language, 'cbStartsIn')}</div>
          <div key={countdownLeft} className="text-5xl font-bold text-bs-accent-hi tabular-nums animate-count-pop">
            {countdownLeft}
          </div>
        </div>
      )}
      {phase === 'round' && (
        <div className="text-center text-[12px] text-bs-muted">
          {fmt(translate(language, 'cbRoundOf'), { a: cur + 1, b: rounds })} · {currentCase.title}
        </div>
      )}

      {phase === 'tiebreak' && tieUnits.length > 1 && (
        <TiebreakRoulette
          units={tieUnits.map((u) => u.map((sl) => bySlot.get(sl)).filter((x): x is CbPlayer => !!x))}
          winnerIdx={tieWinnerIdx}
          progress={Math.min(1, tbElapsed / TIEBREAK_MS)}
          language={language}
        />
      )}

      {/* result banner */}
      {phase === 'done' && !cancelled && (
        <ResultBanner battle={battle} mySlot={mySlot} iWon={iWon} language={language} />
      )}
      {phase === 'done' && !cancelled && isOwner && (
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={rematch}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {translate(language, 'cbRematch')}
            <span className="flex items-center gap-1 opacity-90">
              <Coin className="w-4 h-4" />
              {formatCoins(battle.cost_per_player)}
            </span>
          </button>
          {actionError && <div className="text-[12px] text-bs-fail">{actionError}</div>}
        </div>
      )}

      {/* players */}
      {!cancelled &&
        (isTeam ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
            <TeamGroup team={0} language={language} total={phase === 'done' ? teamTotals[0] : null}>
              {slots.filter((s) => teamOf(s) === 0).map(renderColumn)}
            </TeamGroup>
            <VsBadge />
            <TeamGroup team={1} language={language} total={phase === 'done' ? teamTotals[1] : null}>
              {slots.filter((s) => teamOf(s) === 1).map(renderColumn)}
            </TeamGroup>
          </div>
        ) : (
          <div className={`grid gap-3 ${GRID_COLS[battle.max_players] ?? 'grid-cols-2'}`}>{slots.map(renderColumn)}</div>
        ))}

      {/* lobby controls */}
      {waiting && (
        <div className="ui-surface p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 text-[12px] text-bs-muted">
            <Clock className="w-3.5 h-3.5" />
            {translate(language, 'cbWaitingPlayers')}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 max-sm:flex-col max-sm:items-stretch max-sm:[&>button]:justify-center max-sm:[&>.flex-1]:hidden">
            {isOwner && freeCount > 0 && (
              <>
                <button
                  onClick={startWithBots}
                  disabled={busy}
                  className="px-5 py-3 rounded-xl border border-bs-accent/40 bg-bs-accent/10 hover:bg-bs-accent/20 text-bs-accent text-[13px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Zap className="w-4 h-4" />
                  {translate(language, 'cbStartBots')}
                </button>
                <button
                  onClick={fillBots}
                  disabled={busy}
                  className="ui-input px-4 py-3 text-bs-muted hover:text-bs-text flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Bot className="w-4 h-4" />
                  {translate(language, 'cbFillBots')}
                </button>
              </>
            )}

            <div className="flex-1" />

            {isOwner && (
              <button
                onClick={() => setConfirmKind('delete')}
                disabled={busy}
                className="px-4 py-3 rounded-xl border border-bs-fail/40 bg-bs-fail/10 hover:bg-bs-fail/20 text-bs-fail text-[13px] font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {translate(language, 'cbDelete')}
              </button>
            )}
            {isMember && !isOwner && (
              <button
                onClick={() => setConfirmKind('leave')}
                disabled={busy}
                className="ui-input px-4 py-3 text-bs-muted hover:text-bs-fail flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <X className="w-4 h-4" />
                {translate(language, 'cbLeave')}
              </button>
            )}
          </div>

          {actionError && <div className="text-[12px] text-bs-fail">{actionError}</div>}
        </div>
      )}

      {/* fairness */}
      <div className="ui-surface p-4 sm:p-5 space-y-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-bs-text">
          <ShieldCheck className="w-4 h-4 text-bs-accent" />
          {translate(language, 'cbVerify')}
        </div>
        <p className="text-[11px] text-bs-muted leading-relaxed">{translate(language, 'cbVerifyText')}</p>
        <div className="grid grid-cols-1 md:grid-cols-[130px_1fr] gap-x-3 gap-y-1 text-[11px]">
          <span className="text-bs-dim">{translate(language, 'cbSeedHash')}</span>
          <code className="text-bs-muted break-all">{battle.server_seed_hash}</code>
          <span className="text-bs-dim">{translate(language, 'cbServerSeed')}</span>
          <code className="text-bs-muted break-all">
            {battle.server_seed && phase === 'done' ? battle.server_seed : '••••••••'}
          </code>
          <span className="text-bs-dim">client seed</span>
          <code className="text-bs-muted break-all">{battle.client_seed}</code>
        </div>
      </div>

      {joinSlot !== null && (
        <JoinConfirmModal
          battle={battle}
          onClose={() => setJoinSlot(null)}
          onConfirm={async () => {
            const res = await post<{ battle: CaseBattle; new_balance: number }>(`/${battleId}/join`, {
              confirm: true,
              slot_index: joinSlot,
            });
            updateBalance(res.new_balance);
            queryClient.setQueryData(['cbattle', battleId], { battle: res.battle });
            queryClient.invalidateQueries({ queryKey: ['cbattles'] });
            setJoinSlot(null);
          }}
        />
      )}

      {confirmKind && (
        <Modal onClose={() => setConfirmKind(null)}>
          <div className="text-base font-semibold text-bs-text">
            {translate(language, confirmKind === 'delete' ? 'cbDelete' : 'cbLeave')}
          </div>
          <p className="text-xs text-bs-muted leading-relaxed">
            {translate(language, confirmKind === 'delete' ? 'cbDeleteConfirm' : 'cbLeaveConfirm')}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmKind(null)}
              className="flex-1 py-2.5 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-text text-xs font-medium cursor-pointer"
            >
              {translate(language, 'cbCancel')}
            </button>
            <button
              onClick={async () => {
                const kind = confirmKind;
                const ok = await run(() =>
                  kind === 'delete'
                    ? cbFetch<ApiRes>(`/${battleId}`, { method: 'DELETE' })
                    : post<ApiRes>(`/${battleId}/leave`)
                );
                setConfirmKind(null);
                if (ok) onBack();
              }}
              disabled={busy}
              className="flex-1 py-2.5 rounded-xl bg-bs-fail/90 hover:bg-bs-fail text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {translate(language, confirmKind === 'delete' ? 'cbDelete' : 'cbLeave')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  small pieces                                                       */
/* ------------------------------------------------------------------ */

function BackButton({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <button
      onClick={onBack}
      className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

function VsBadge() {
  return (
    <div className="flex lg:flex-col items-center justify-center">
      <div className="w-10 h-10 rounded-full border border-bs-line bg-bs-bg flex items-center justify-center text-[11px] font-bold text-bs-muted">
        VS
      </div>
    </div>
  );
}

function TeamGroup({
  team,
  total,
  language,
  children,
}: {
  team: number;
  total: number | null;
  language: Parameters<typeof translate>[0];
  children: ReactNode;
}) {
  const color = team === 0 ? '#3f7cea' : '#f5b742';
  return (
    <div className="rounded-2xl border p-3 space-y-3" style={{ borderColor: hexToRgba(color, 0.35), background: hexToRgba(color, 0.04) }}>
      <div className="flex items-center justify-between px-1">
        <span className="text-[12px] font-semibold" style={{ color }}>
          {translate(language, team === 0 ? 'cbTeamA' : 'cbTeamB')}
        </span>
        {total !== null && (
          <span className="flex items-center gap-1 text-[12px] font-semibold text-bs-text tabular-nums">
            <Coin className="w-3.5 h-3.5" />
            {formatCoins(total)}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

function ColumnHeader({
  p,
  battle,
  userId,
  language,
}: {
  p: CbPlayer;
  battle: CaseBattle;
  userId: number | undefined;
  language: Parameters<typeof translate>[0];
}) {
  const isMe = userId !== undefined && p.user_id === userId;
  const isOwner = p.user_id !== null && p.user_id === battle.creator_id;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Avatar player={p} className="w-10 h-10" />
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold text-bs-text truncate">{p.username}</div>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          {isMe && <Tag text={translate(language, 'cbYou')} cls="text-bs-accent-hi border-bs-accent/40 bg-bs-accent/10" />}
          {isOwner && <Tag text={translate(language, 'cbOwner')} cls="text-amber-300 border-amber-300/40 bg-amber-300/10" />}
          {p.is_bot && <Tag text={translate(language, 'cbBot')} cls="text-bs-muted border-bs-line bg-bs-bg" />}
        </div>
      </div>
    </div>
  );
}

function EmptyHeader() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-10 h-10 rounded-full border border-dashed border-bs-line bg-bs-bg" />
      <div className="h-3 w-20 rounded bg-white/[0.04]" />
    </div>
  );
}

function Tag({ text, cls }: { text: string; cls: string }) {
  return <span className={`px-1.5 py-px rounded border text-[9px] font-semibold ${cls}`}>{text}</span>;
}

function LobbyBody({
  p,
  waiting,
  cancelled,
  isOwner,
  isMember,
  busy,
  language,
  onJoin,
  onAddBot,
  onRemoveBot,
}: {
  p: CbPlayer | undefined;
  waiting: boolean;
  cancelled: boolean;
  isOwner: boolean;
  isMember: boolean;
  busy: boolean;
  language: Parameters<typeof translate>[0];
  onJoin: () => void;
  onAddBot: () => void;
  onRemoveBot: () => void;
}) {
  if (p) {
    return (
      <div className="flex-1 min-h-[150px] flex flex-col items-center justify-center gap-2 rounded-xl border border-bs-line bg-[#070a0f]">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center border ${
            p.ready ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300' : 'border-bs-line bg-bs-bg text-bs-dim'
          }`}
        >
          {p.ready ? <Check className="w-6 h-6" /> : <Clock className="w-5 h-5" />}
        </div>
        {waiting && p.is_bot && isOwner && (
          <button
            onClick={onRemoveBot}
            disabled={busy}
            className="text-[11px] text-bs-dim hover:text-bs-fail flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <X className="w-3 h-3" />
            {translate(language, 'cbRemoveBot')}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex-1 min-h-[150px] flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-bs-line bg-[#070a0f] p-3">
      <span className="text-[11px] text-bs-dim">{translate(language, 'cbEmptySlot')}</span>
      {waiting && !cancelled && !isMember && (
        <button
          onClick={onJoin}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-bs-accent hover:bg-bs-accent-hi text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
        >
          {translate(language, 'cbJoinHere')}
        </button>
      )}
      {waiting && !cancelled && isOwner && (
        <button
          onClick={onAddBot}
          disabled={busy}
          className="px-3 py-1.5 rounded-lg border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-muted hover:text-bs-text text-[11px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Bot className="w-3.5 h-3.5" />
          {translate(language, 'cbAddBot')}
        </button>
      )}
    </div>
  );
}

function RevealedChips({
  slot,
  revealed,
  dropMap,
  starKeys,
}: {
  slot: number;
  revealed: number;
  dropMap: Map<string, CatalogItem>;
  starKeys: Map<string, CatalogItem>;
}) {
  const items: CatalogItem[] = [];
  const stars: boolean[] = [];
  for (let r = 0; r < revealed; r++) {
    const it = dropMap.get(`${r}:${slot}`);
    if (it) {
      items.push(it);
      stars.push(starKeys.has(`${r}:${slot}`));
    }
  }
  return (
    <div className="flex flex-wrap gap-1.5 min-h-[40px]">
      {items.map((it, i) => (
        <div
          key={i}
          title={`${it.name} · ${formatCoins(it.price_coins)}`}
          className="relative w-11 h-9 rounded-lg border bg-bs-bg p-0.5"
          style={
            stars[i]
              ? { borderColor: '#f5b742', borderBottomWidth: 2, boxShadow: '0 0 10px -2px #f5b742' }
              : { borderColor: it.rarity_color, borderBottomWidth: 2 }
          }
        >
          {stars[i] && (
            <span className="absolute -top-1.5 -right-1 z-10 text-[8px] font-extrabold leading-none px-1 py-0.5 rounded bg-[#f5b742] text-[#2a1c00]">
              ×2
            </span>
          )}
          <SkinImage src={it.image_url} alt={it.name} className="w-full h-full" />
        </div>
      ))}
    </div>
  );
}

function DoneBody({
  slot,
  battle,
  dropMap,
  isWinner,
  totalSum,
  language,
}: {
  slot: number;
  battle: CaseBattle;
  dropMap: Map<string, CatalogItem>;
  isWinner: boolean;
  totalSum: number;
  language: Parameters<typeof translate>[0];
}) {
  const { base, team: isTeam } = splitMode(battle.mode);
  const meta = MODE_BY_KEY[base];
  const items: CatalogItem[] = [];
  for (let r = 0; r < battle.cases.length; r++) {
    const it = dropMap.get(`${r}:${slot}`);
    if (it) items.push(it);
  }
  const player = battle.players.find((p) => p.slot_index === slot);
  const total = player?.total_value ?? 0;
  const score = battle.scores[slot] ?? 0;
  // jackpot: in 2v2 the chance belongs to the whole team
  const chanceScore = isTeam ? teamScore('jackpot', battle.scores, teamOf(slot)) : score;
  const chance = totalSum > 0 ? (chanceScore / totalSum) * 100 : 0;
  const lastRound = battle.cases.length - 1;
  return (
    <>
      <div className="space-y-1.5">
        {items.map((it, i) => {
          const { skin } = splitItemName(it.name);
          // highlight the drop that matters for the mode
          const matters =
            (base === 'last_high' || base === 'last_low') ? i === lastRound
            : base === 'best_drop' ? it.price_coins === Math.max(...items.map((x) => x.price_coins))
            : false;
          const isStar = !!battle.drops.find((d) => d.round === i && d.slot === slot)?.star;
          return (
            <div
              key={i}
              className={`flex items-center gap-2 rounded-lg border px-1.5 py-1 bg-bs-bg ${
                isStar ? 'border-[#f5b742]' : matters ? 'border-amber-300/60' : 'border-bs-line'
              }`}
              style={{
                borderLeftColor: isStar ? '#f5b742' : it.rarity_color,
                borderLeftWidth: 2,
                boxShadow: isStar ? '0 0 10px -3px #f5b742' : undefined,
              }}
            >
              <SkinImage src={it.image_url} alt={it.name} className="w-10 h-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] text-bs-text truncate">{skin}</div>
              </div>
              {isStar && <span className="text-[9px] font-extrabold px-1 rounded bg-[#f5b742] text-[#2a1c00]">★ ×2</span>}
              <span className="text-[10px] font-semibold text-bs-text tabular-nums">{formatCoins(it.price_coins)}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-auto space-y-1 border-t border-bs-line pt-2.5 text-[12px]">
        <div className="flex items-center justify-between">
          <span className="text-bs-muted">{translate(language, 'cbTotal')}</span>
          <span className="flex items-center gap-1 font-semibold text-bs-text tabular-nums">
            <Coin className="w-3.5 h-3.5" />
            {formatCoins(total)}
          </span>
        </div>
        {meta && base !== 'sum_high' && base !== 'sum_low' && (
          <div className="flex items-center justify-between">
            <span className="text-bs-muted">
              {base === 'jackpot' ? translate(language, 'cbJackpotChance') : translate(language, meta.scoreLabel)}
            </span>
            <span className="font-semibold tabular-nums text-bs-text">
              {base === 'jackpot' ? (
                `${chance.toFixed(1)}%`
              ) : (
                <span className="flex items-center gap-1">
                  <Coin className="w-3 h-3" />
                  {formatCoins(score)}
                </span>
              )}
            </span>
          </div>
        )}
        {isWinner && (
          <div className="flex items-center gap-1 text-amber-300 font-semibold">
            <Crown className="w-3.5 h-3.5" />
            {translate(language, isTeam ? 'cbWinners' : 'cbWinner')}
          </div>
        )}
      </div>
    </>
  );
}

function TiebreakRoulette({
  units,
  winnerIdx,
  progress,
  language,
}: {
  units: CbPlayer[][];
  winnerIdx: number;
  progress: number;
  language: Parameters<typeof translate>[0];
}) {
  // the highlight runs a few laps, slows down (ease-out) and lands exactly on the real winner
  const total = units.length * 4 + winnerIdx;
  const step = progress >= 1 ? total : Math.floor((1 - Math.pow(1 - progress, 3)) * total);
  const active = step % units.length;
  return (
    <div className="ui-card p-5 space-y-4 text-center">
      <div className="text-[13px] font-semibold text-amber-300">{translate(language, 'cbTieRoll')}</div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {units.map((u, i) => {
          const on = i === active;
          return (
            <div
              key={i}
              className="flex items-center gap-2 px-4 py-3 rounded-xl border transition-all duration-100"
              style={{
                borderColor: on ? '#fcd34d' : 'var(--color-bs-line)',
                boxShadow: on ? '0 0 0 1px #fcd34d, 0 12px 32px -14px #fcd34d' : undefined,
                opacity: on ? 1 : 0.45,
                transform: on ? 'scale(1.06)' : 'scale(1)',
              }}
            >
              {u.map((pl) => (
                <Avatar key={pl.slot_index} player={pl} className="w-10 h-10" ring={on ? '#fcd34d' : undefined} />
              ))}
              <span className="text-[13px] font-semibold text-bs-text">{u.map((pl) => pl.username).join(' + ')}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ResultBanner({
  battle,
  mySlot,
  iWon,
  language,
}: {
  battle: CaseBattle;
  mySlot: number | undefined;
  iWon: boolean;
  language: Parameters<typeof translate>[0];
}) {
  const winners = battle.players.filter((p) => battle.winners.includes(p.slot_index));
  const prizeItems = battle.winners.flatMap((s) => battle.prizes[String(s)] ?? []);
  const prizeValue = prizeItems.reduce((sum, it) => sum + it.price_coins, 0);
  const myPrize = mySlot !== undefined ? (battle.prizes[String(mySlot)] ?? []).reduce((s, it) => s + it.price_coins, 0) : 0;
  const isMember = mySlot !== undefined;
  const isTeam = splitMode(battle.mode).team;
  return (
    <div
      className="ui-card p-5 space-y-4 animate-winner-in"
      style={iWon ? { borderColor: '#fcd34d', boxShadow: '0 0 0 1px #fcd34d, 0 20px 50px -24px #fcd34d' } : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {winners.map((p) => (
              <Avatar key={p.slot_index} player={p} className="w-12 h-12" ring="#fcd34d" />
            ))}
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold">
              <Crown className="w-3.5 h-3.5" />
              {translate(language, isTeam ? 'cbWinners' : 'cbWinner')}
            </div>
            <div className="text-[15px] font-semibold text-bs-text">{winners.map((p) => p.username).join(' + ')}</div>
            {battle.tiebreak && <div className="text-[11px] text-bs-muted mt-0.5">{translate(language, 'cbTie')}</div>}
          </div>
        </div>

        <div className="text-right">
          {isMember && (
            <div className={`text-[15px] font-semibold ${iWon ? 'text-amber-300' : 'text-bs-muted'}`}>
              {iWon ? translate(language, 'cbYouWon') : translate(language, 'cbYouLost')}
            </div>
          )}
          <div className="flex items-center justify-end gap-1 text-sm font-semibold text-bs-text tabular-nums">
            <span className="text-[11px] text-bs-muted font-normal mr-1">{translate(language, 'cbPrize')}</span>
            <Coin className="w-4 h-4" />
            {formatCoins(iWon ? myPrize : prizeValue)}
          </div>
          <div className="text-[10px] text-bs-dim mt-0.5">
            {isTeam ? translate(language, 'cbTeamSplits') : translate(language, 'cbWinnerTakes')}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {prizeItems
          .slice()
          .sort((a, b) => b.price_coins - a.price_coins)
          .map((it, i) => (
            <div
              key={i}
              title={`${it.name} · ${formatCoins(it.price_coins)}`}
              className="w-14 h-11 rounded-lg border bg-bs-bg p-1"
              style={{ borderColor: it.rarity_color, borderBottomWidth: 2 }}
            >
              <SkinImage src={it.image_url} alt={it.name} className="w-full h-full" />
            </div>
          ))}
      </div>
      {iWon && <div className="text-[11px] text-bs-muted">{translate(language, 'cbPrizesInInv')}</div>}
    </div>
  );
}
