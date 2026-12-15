import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCoins } from '../../api/client';
import { SkinImage } from '../../components/SkinImage';
import { rarityColor, splitItemName } from '../../lib/items';
import { useAppStore } from '../../stores/useAppStore';
import type { CatalogItem } from '../../types';

interface PoolEntry {
  drop_chance: number;
  item: CatalogItem;
}

interface CaseRollerProps {
  pool: PoolEntry[];
  winner: CatalogItem;
  durationMs: number;
  compact: boolean;
  color: string;
  /** the falling star will double this skin: it gets a golden frame in the strip */
  star?: boolean;
  onDone: () => void;
}

// shorter strips = fewer <img> in the DOM = no lag even with several reels at once
const TOTAL = 40;
const WIN_INDEX = 32;
const GAP = 8;
const GOLD = '#f5b742';

/** small marker on a skin that the falling star will double */
function StarMark() {
  return (
    <span
      className="absolute top-1 right-1 z-10 px-1.5 py-px rounded-md text-[9px] font-extrabold leading-tight"
      style={{ color: '#2a1c00', background: `linear-gradient(135deg, #ffd978, ${GOLD})`, boxShadow: '0 0 10px rgba(245,183,66,.7)' }}
    >
      ★ ×2
    </span>
  );
}

function pickWeighted(pool: PoolEntry[]): CatalogItem {
  const total = pool.reduce((sum, p) => sum + p.drop_chance, 0);
  let r = Math.random() * total;
  for (const p of pool) {
    r -= p.drop_chance;
    if (r <= 0) return p.item;
  }
  return pool[pool.length - 1].item;
}

function buildStrip(pool: PoolEntry[], winner: CatalogItem, total: number, winIndex: number): CatalogItem[] {
  const arr: CatalogItem[] = [];
  for (let i = 0; i < total; i++) arr.push(i === winIndex ? winner : pickWeighted(pool));
  return arr;
}

/** Horizontal CS-style roulette. The winner is already decided server-side; this only animates it. */
export function CaseRoller({ pool, winner, durationMs, compact, color, star, onDone }: CaseRollerProps) {
  useAppStore((s) => s.currency);
  const itemW = compact ? 112 : 150;
  const rowH = compact ? 118 : 164;

  const strip = useMemo(() => buildStrip(pool, winner, TOTAL, WIN_INDEX), [pool, winner]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  const [offset, setOffset] = useState(0);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const center = wrap.clientWidth / 2;
    const jitter = (Math.random() - 0.5) * itemW * 0.62;
    const target = WIN_INDEX * (itemW + GAP) + itemW / 2 + jitter - center;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setOffset(target));
    });
    const timer = window.setTimeout(() => {
      setLanded(true);
      doneRef.current();
    }, durationMs + 250);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [durationMs, itemW]);

  return (
    <div
      ref={wrapRef}
      className="relative overflow-hidden rounded-2xl border border-bs-line bg-[#070a0f]"
      style={{ height: rowH }}
    >
      <div
        className="absolute inset-y-0 left-0 flex items-center will-change-transform"
        style={{
          gap: GAP,
          transform: `translateX(${-offset}px)`,
          transition:
            offset === 0 ? 'none' : `transform ${durationMs}ms cubic-bezier(0.08, 0.6, 0.12, 1)`,
        }}
      >
        {strip.map((it, i) => {
          const isWinner = i === WIN_INDEX;
          const c = rarityColor(it);
          const gold = !!star && isWinner;
          const { skin } = splitItemName(it.name);
          return (
            <div
              key={i}
              className={`relative shrink-0 rounded-xl border flex flex-col items-center justify-between p-2 bg-bs-card transition-all duration-300 ${
                landed && isWinner ? 'animate-case-win' : ''
              }`}
              style={{
                width: itemW,
                height: rowH - 22,
                borderColor: gold ? GOLD : landed && isWinner ? c : 'var(--color-bs-line)',
                opacity: landed && !isWinner ? 0.35 : 1,
                boxShadow: gold
                  ? `0 0 0 1px ${GOLD}, 0 0 ${landed ? 32 : 18}px -2px ${GOLD}`
                  : landed && isWinner ? `0 0 0 1px ${c}, 0 0 28px -4px ${c}` : undefined,
                borderBottom: `2px solid ${c}`,
              }}
            >
              {gold && <StarMark />}
              <SkinImage src={it.image_url} alt={it.name} className="w-full flex-1 min-h-0" />
              {!compact && (
                <div className="w-full text-[10px] text-bs-muted truncate text-center leading-tight">{skin}</div>
              )}
              <div className="text-[11px] font-semibold text-bs-text tabular-nums">{formatCoins(it.price_coins)}</div>
            </div>
          );
        })}
      </div>

      <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#070a0f] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#070a0f] to-transparent" />

      <div
        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px]"
        style={{ background: color, boxShadow: `0 0 14px ${color}` }}
      />
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[7px] border-x-transparent border-t-[9px]"
        style={{ borderTopColor: color }}
      />
      <div
        className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[7px] border-x-transparent border-b-[9px]"
        style={{ borderBottomColor: color }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vertical reels: used for x4 … x10 so a big opening still has the   */
/*  same roulette visual (one spinning column per case, side by side). */
/* ------------------------------------------------------------------ */

const V_TOTAL = 30;
const V_WIN = 24;
const V_GAP = 6;

interface CaseReelProps {
  pool: PoolEntry[];
  winner: CatalogItem;
  durationMs: number;
  color: string;
  height: number;
  itemH: number;
  star?: boolean;
  onDone: () => void;
}

export function CaseReel({ pool, winner, durationMs, color, height, itemH, star, onDone }: CaseReelProps) {
  useAppStore((s) => s.currency);
  const strip = useMemo(() => buildStrip(pool, winner, V_TOTAL, V_WIN), [pool, winner]);
  const doneRef = useRef(onDone);
  const [offset, setOffset] = useState(0);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const jitter = (Math.random() - 0.5) * itemH * 0.5;
    const target = V_WIN * (itemH + V_GAP) + itemH / 2 + jitter - height / 2;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setOffset(target));
    });
    const timer = window.setTimeout(() => {
      setLanded(true);
      doneRef.current();
    }, durationMs + 250);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [durationMs, itemH, height]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-bs-line bg-[#070a0f]" style={{ height }}>
      <div
        className="absolute inset-x-0 top-0 flex flex-col items-stretch will-change-transform px-1.5"
        style={{
          gap: V_GAP,
          paddingTop: 0,
          transform: `translateY(${-offset}px)`,
          transition:
            offset === 0 ? 'none' : `transform ${durationMs}ms cubic-bezier(0.08, 0.6, 0.12, 1)`,
        }}
      >
        {strip.map((it, i) => {
          const isWinner = i === V_WIN;
          const c = rarityColor(it);
          const gold = !!star && isWinner;
          return (
            <div
              key={i}
              className={`relative shrink-0 rounded-lg border flex flex-col items-center justify-between px-1 py-1 bg-bs-card transition-all duration-300 ${
                landed && isWinner ? 'animate-case-win' : ''
              }`}
              style={{
                height: itemH,
                borderColor: gold ? GOLD : landed && isWinner ? c : 'var(--color-bs-line)',
                opacity: landed && !isWinner ? 0.3 : 1,
                boxShadow: gold
                  ? `0 0 0 1px ${GOLD}, 0 0 ${landed ? 24 : 14}px -2px ${GOLD}`
                  : landed && isWinner ? `0 0 0 1px ${c}, 0 0 20px -4px ${c}` : undefined,
                borderBottom: `2px solid ${c}`,
              }}
            >
              {gold && <StarMark />}
              <SkinImage src={it.image_url} alt={it.name} className="w-full flex-1 min-h-0" />
              <div className="text-[10px] font-semibold text-bs-text tabular-nums leading-tight">
                {formatCoins(it.price_coins)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#070a0f] to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#070a0f] to-transparent" />

      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px]"
        style={{ background: color, boxShadow: `0 0 12px ${color}` }}
      />
      <div
        className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[6px] border-y-transparent border-l-[8px]"
        style={{ borderLeftColor: color }}
      />
      <div
        className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[6px] border-y-transparent border-r-[8px]"
        style={{ borderRightColor: color }}
      />
    </div>
  );
}

/** Grid of vertical reels for multi-openings (4–10 cases). */
export function CaseReelGrid({
  pool,
  winners,
  baseMs,
  color,
  onDone,
}: {
  pool: PoolEntry[];
  winners: Array<{ key: string | number; item: CatalogItem; star?: boolean }>;
  baseMs: number;
  color: string;
  onDone: () => void;
}) {
  const n = winners.length;
  const cols = n <= 5 ? n : 5;
  const itemH = 84;
  const height = itemH * 3 + V_GAP * 2;
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {winners.map((w, i) => (
        <CaseReel
          key={w.key}
          pool={pool}
          winner={w.item}
          star={w.star}
          durationMs={baseMs + i * 180}
          color={color}
          height={height}
          itemH={itemH}
          onDone={onDone}
        />
      ))}
    </div>
  );
}
