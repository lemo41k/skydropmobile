import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SkinImage } from '../../components/SkinImage';
import type { CatalogItem } from '../../types';
import { STAR_CSS } from '../cases/StarDrop';

const GOLD = '#f5b742';
const GOLD_HI = '#ffd978';

interface Props {
  /** the skin the reel stopped on */
  from: CatalogItem;
  /** the upgraded skin */
  item: CatalogItem;
  /** whole effect, real ms */
  durationMs: number;
  /** how far into the effect we already are when this mounts (page opened / tab woke up mid-round) */
  offsetMs?: number;
  height: number;
}

/**
 * The same "remelting" as when opening a case, played on top of one player's reel:
 * the skin comes closer to the screen, trembles while golden rays grow out of it, then bursts into sparks
 * and turns into the upgraded skin (x2).
 */
export function StarFx({ from, item, durationMs, offsetMs = 0, height }: Props) {
  const strikeAt = durationMs * 0.58;
  const [stage, setStage] = useState(offsetMs >= strikeAt ? 2 : 1);

  useEffect(() => {
    if (offsetMs >= strikeAt) return;
    const id = window.setTimeout(() => setStage(2), strikeAt - offsetMs);
    return () => window.clearTimeout(id);
  }, [strikeAt, offsetMs]);

  const sparks = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const d = 60 + (i % 3) * 28;
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: 3 + (i % 3) };
      }),
    []
  );

  const shown = stage >= 2 ? item : from;
  const remaining = Math.max(200, durationMs - offsetMs);
  const growMs = Math.max(300, strikeAt - offsetMs);

  return (
    <div
      className="absolute inset-0 z-30 rounded-xl overflow-hidden flex items-center justify-center bg-black/80 backdrop-blur-[1px] sdfx"
      style={{ height, border: `2px solid ${GOLD}`, boxShadow: `inset 0 0 28px -6px ${GOLD}`, animationDuration: `160ms, 220ms`, animationDelay: `0ms, ${Math.max(0, remaining - 220)}ms` }}
    >
      <style>{STAR_CSS}</style>
      <style>{FX_CSS}</style>

      {/* rays */}
      <div
        key={stage >= 2 ? 'burst' : 'grow'}
        className={`absolute left-1/2 top-1/2 pointer-events-none ${stage >= 2 ? 'sd-rays-burst' : 'sd-rays-grow'}`}
        style={{
          ...(stage >= 2 ? { animationDuration: '700ms' } : { animationDuration: `${growMs}ms` }),
          width: 300,
          height: 300,
          margin: '-150px 0 0 -150px',
        }}
      />

      {stage >= 2 && (
        <>
          <div className="absolute inset-0 pointer-events-none sd-flash" style={{ animationDuration: '600ms' }} />
          <div className="absolute left-1/2 top-1/2 pointer-events-none">
            <div className="sd-ring" style={{ animationDuration: '800ms' }} />
            {sparks.map((p, i) => (
              <span
                key={i}
                className="absolute rounded-full sd-spark"
                style={
                  {
                    width: p.size,
                    height: p.size,
                    marginLeft: -p.size / 2,
                    marginTop: -p.size / 2,
                    background: i % 3 === 0 ? '#fff' : GOLD,
                    '--dx': `${p.dx}px`,
                    '--dy': `${p.dy}px`,
                    animationDuration: '800ms',
                  } as CSSProperties
                }
              />
            ))}
          </div>
        </>
      )}

      {/* the skin comes closer to the screen */}
      <div className="relative w-[70%] h-[58%] -mt-1 sdfx-closer" style={{ animationDuration: `${Math.min(450, growMs * 0.6)}ms` }}>
        <div
          key={stage >= 2 ? 'after' : 'before'}
          className={`w-full h-full ${stage >= 2 ? 'sd-pop' : 'sd-charge'}`}
          style={stage >= 2 ? { animationDuration: '550ms' } : undefined}
        >
          <div
            className="w-full h-full"
            style={{
              filter: `drop-shadow(0 0 ${stage >= 2 ? 22 : 16}px ${stage >= 2 ? 'rgba(245,183,66,.6)' : 'rgba(255,217,120,.8)'})`,
            }}
          >
            <SkinImage src={shown.image_url} alt={shown.name} className="w-full h-full" />
          </div>
        </div>
      </div>

      {/* header: what is happening */}
      <div className="absolute top-2 inset-x-0 flex justify-center z-10 pointer-events-none">
        <div
          key={stage >= 2 ? 'done' : 'wait'}
          className={`px-3 py-1 rounded-full text-[15px] font-extrabold tracking-wide ${stage >= 2 ? 'sd-badge' : 'sdfx-pulse'}`}
          style={{
            color: '#2a1c00',
            background: `linear-gradient(135deg, ${GOLD_HI}, ${GOLD})`,
            boxShadow: `0 0 ${stage >= 2 ? 26 : 16}px rgba(245,183,66,.75)`,
          }}
        >
          ★ ×2
        </div>
      </div>

      {/* price: was -> became */}
      <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-2 z-10 pointer-events-none text-[13px] font-bold tabular-nums">
        <span
          className="flex items-center gap-1"
          style={{
            color: stage >= 2 ? 'var(--color-bs-muted)' : '#fff',
            textDecoration: stage >= 2 ? 'line-through' : 'none',
            opacity: stage >= 2 ? 0.7 : 1,
          }}
        >
          <Coin className="w-3.5 h-3.5" />
          {formatCoins(from.price_coins)}
        </span>
        {stage >= 2 && (
          <>
            <span style={{ color: GOLD_HI }}>➜</span>
            <span
              key="new"
              className="flex items-center gap-1 text-[16px] sd-badge"
              style={{ color: GOLD_HI, textShadow: `0 0 12px ${GOLD}` }}
            >
              <Coin className="w-4 h-4" />
              {formatCoins(item.price_coins)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

const FX_CSS = `
.sdfx{animation-name:sdfx-in,sdfx-out;animation-timing-function:ease-out,ease-in;animation-fill-mode:both,forwards}
@keyframes sdfx-in{from{opacity:0}to{opacity:1}}
@keyframes sdfx-out{from{opacity:1}to{opacity:0}}
.sdfx-pulse{animation:sdfx-pulse .5s ease-in-out infinite alternate}
@keyframes sdfx-pulse{from{transform:scale(.94);opacity:.8}to{transform:scale(1.08);opacity:1}}
.sdfx-closer{animation:sdfx-closer .45s cubic-bezier(.16,1,.3,1) both}
@keyframes sdfx-closer{from{transform:scale(.85)}to{transform:scale(1.14)}}
@media (prefers-reduced-motion: reduce){
  .sdfx{animation-duration:.2s !important}
  .sdfx-closer{animation-duration:.45s !important}
  .sdfx-pulse{animation-duration:.5s !important;animation-iteration-count:infinite !important}
}
`;
