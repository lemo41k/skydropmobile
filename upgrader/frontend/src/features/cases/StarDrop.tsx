import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { SkinImage } from '../../components/SkinImage';
import { translate } from '../../lib/i18n';
import { splitItemName } from '../../lib/items';
import { sfx } from '../../lib/sound';
import { useAppStore } from '../../stores/useAppStore';
import type { CatalogItem } from '../../types';

const GOLD = '#f5b742';
const GOLD_HI = '#ffd978';
const EASE_SOFT = 'cubic-bezier(0.16, 1, 0.3, 1)';

/**
 * "Remelting": the roulette has stopped on the skin that really dropped. It starts to tremble and golden rays
 * stream out of it, growing stronger; then it bursts into sparks and the upgraded skin (about x2 the price)
 * takes its place while the price counts up.
 *
 * stage 0 = the dropped skin waits, 1 = it trembles and emits rays, 2 = strike / swap / count-up, 3 = button is shown
 */
interface StarDropProps {
  /** the skin that actually dropped (what the roulette stopped on) */
  from: CatalogItem;
  /** the skin it was upgraded into */
  item: CatalogItem;
  /** e.g. "2 / 3" when several stars fell in one opening */
  counter?: string;
  /** shorter timeline (turbo mode / next star) */
  fast?: boolean;
  onClose: () => void;
}

export function StarDrop({ from, item, counter, fast = false, onClose }: StarDropProps) {
  const { language, soundEnabled } = useAppStore();
  useAppStore((s) => s.currency);
  const [stage, setStage] = useState(0);
  const [price, setPrice] = useState(from.price_coins);

  const k = fast ? 0.55 : 1;
  const shown = stage >= 2 ? item : from;
  const { weapon, skin } = splitItemName(shown.name);

  const sparks = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2 + (i % 2) * 0.15;
        const d = 90 + (i % 4) * 38;
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: 3 + (i % 3) };
      }),
    []
  );

  // timeline
  useEffect(() => {
    const ids = [
      window.setTimeout(() => setStage(1), 600 * k),
      window.setTimeout(() => {
        setStage(2);
        if (soundEnabled) sfx.win();
      }, 1900 * k),
      window.setTimeout(() => setStage(3), 3100 * k),
    ];
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [k, soundEnabled]);

  // price counts up from the dropped skin to the upgraded one
  useEffect(() => {
    if (stage < 2) return;
    const dur = 900 * k;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      setPrice(from.price_coins + (item.price_coins - from.price_coins) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage >= 2, k, from.price_coins, item.price_coins]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stage >= 3 && (e.key === 'Escape' || e.key === 'Enter')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, stage]);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px] overflow-hidden select-none sd-root"
      role="dialog"
      aria-modal="true"
    >
      <style>{STAR_CSS}</style>

      <div
        className="relative w-full max-w-[520px] rounded-3xl border p-6 sm:p-8 text-center sd-card"
        style={{
          borderColor: stage >= 2 ? 'rgba(245,183,66,0.6)' : 'rgba(255,255,255,0.12)',
          background: `radial-gradient(70% 60% at 50% 28%, rgba(245,183,66,${stage >= 2 ? 0.22 : 0.08}), transparent 70%), var(--color-bs-card)`,
          boxShadow: stage >= 2 ? '0 0 80px -20px rgba(245,183,66,0.6)' : '0 0 40px -24px rgba(0,0,0,0.8)',
          transition: 'border-color .5s, box-shadow .5s',
        }}
      >
        {counter && (
          <div className="text-[12px] uppercase tracking-[0.22em] font-semibold" style={{ color: GOLD_HI }}>
            ★ {counter}
          </div>
        )}

        <div className="relative mt-3 flex items-center justify-center" style={{ height: 230 }}>
          {/* rays streaming out of the skin: grow while it trembles, burst outwards on the strike */}
          {stage >= 1 && (
            <div
              key={stage >= 2 ? 'burst' : 'grow'}
              className={`absolute left-1/2 top-1/2 pointer-events-none z-0 ${stage >= 2 ? 'sd-rays-burst' : 'sd-rays-grow'}`}
              style={stage >= 2 ? undefined : { animationDuration: `${1300 * k}ms` }}
            />
          )}

          {/* strike: flash, ring, sparks */}
          {stage >= 2 && (
            <>
              <div className="absolute inset-0 pointer-events-none z-20 sd-flash" />
              <div className="absolute left-1/2 top-1/2 pointer-events-none z-20">
                <div className="sd-ring" />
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
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
              <div
                className="absolute inset-10 rounded-full blur-3xl sd-glow pointer-events-none"
                style={{ background: GOLD }}
              />
            </>
          )}

          {/* the skin: trembles while the rays grow, then swaps */}
          <div
            key={stage >= 2 ? 'after' : 'before'}
            className={`relative w-full h-full ${stage >= 2 ? 'sd-pop' : stage === 1 ? 'sd-charge' : 'sd-hover'}`}
          >
            <SkinImage
              src={shown.image_url}
              alt={shown.name}
              className={`w-full h-full ${
                stage >= 2
                  ? 'drop-shadow-[0_0_22px_rgba(245,183,66,0.55)]'
                  : stage === 1
                    ? 'drop-shadow-[0_0_26px_rgba(255,217,120,0.85)]'
                    : 'drop-shadow-[0_8px_18px_rgba(0,0,0,0.5)]'
              }`}
            />
          </div>

          {stage >= 2 && (
            <div
              className="absolute right-2 top-0 px-3 py-1 rounded-full text-[15px] font-extrabold z-30 sd-badge"
              style={{
                color: '#2a1c00',
                background: `linear-gradient(135deg, ${GOLD_HI}, ${GOLD})`,
                boxShadow: '0 0 22px rgba(245,183,66,0.7)',
              }}
            >
              ★ ×2
            </div>
          )}
        </div>

        <div className="space-y-1.5 mt-1">
          <div className="text-xs text-bs-muted">{weapon}</div>
          <div className="text-2xl font-bold text-bs-text">{skin || shown.name}</div>
          <div className="text-sm font-semibold flex items-center justify-center gap-1.5 text-bs-text">
            <Coin className="w-4 h-4" />
            <span className="tabular-nums" style={{ color: stage >= 2 ? GOLD_HI : undefined }}>
              {formatCoins(price)}
            </span>
          </div>
          <div className="text-[12px] text-bs-muted" style={{ opacity: stage >= 2 ? 1 : 0, transition: 'opacity .4s' }}>
            {translate(language, 'starSub')}
          </div>
        </div>

        <button
          onClick={onClose}
          disabled={stage < 3}
          className="mt-5 px-8 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-sm font-semibold cursor-pointer transition-all"
          style={{ opacity: stage >= 3 ? 1 : 0, transform: stage >= 3 ? 'none' : 'translateY(8px)' }}
        >
          {translate(language, 'starContinue')}
        </button>
      </div>
    </div>
  );
}

export const STAR_CSS = `
/* The global prefers-reduced-motion rule in index.css sets every animation to 0.01ms and would erase this show;
   the star is the point of this screen, so its animations are kept. */
@media (prefers-reduced-motion: reduce){
  .sd-root{animation-duration:.35s !important}
  .sd-card{animation-duration:.6s !important}
  .sd-hover{animation-duration:2.4s !important;animation-iteration-count:infinite !important}
  .sd-charge{animation-duration:.16s !important;animation-iteration-count:infinite !important}
  .sd-rays-grow,.sd-rays-burst{width:460px;height:460px;max-width:150%;margin:-230px 0 0 -230px;border-radius:9999px;
  background:repeating-conic-gradient(from 0deg,rgba(255,217,120,.9) 0deg 4deg,rgba(245,183,66,0) 4deg 15deg);
  -webkit-mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.6) 35%,transparent 68%);
  mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.6) 35%,transparent 68%)}
.sd-rays-grow{opacity:0;animation:sd-rays-grow 1.3s ease-in both}
@keyframes sd-rays-grow{0%{opacity:0;transform:scale(.25) rotate(0deg)}40%{opacity:.55}100%{opacity:1;transform:scale(1) rotate(70deg)}}
.sd-rays-burst{opacity:0;animation:sd-rays-burst .9s ease-out both}
@keyframes sd-rays-burst{0%{opacity:1;transform:scale(1) rotate(70deg)}100%{opacity:0;transform:scale(1.9) rotate(110deg)}}

.sd-flash{background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.95),rgba(255,217,120,.55) 35%,rgba(245,183,66,0) 70%);
  opacity:0;animation:sd-flash .7s ease-out both}
@keyframes sd-flash{0%{opacity:0;transform:scale(.4)}20%{opacity:1}100%{opacity:0;transform:scale(1.5)}}

.sd-ring{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:9999px;
  border:2px solid rgba(255,217,120,.85);opacity:0;animation:sd-ring 1s ease-out both}
@keyframes sd-ring{0%{transform:scale(.2);opacity:.9}100%{transform:scale(4.5);opacity:0}}

.sd-spark{opacity:0;box-shadow:0 0 8px 1px rgba(245,183,66,.85);animation:sd-spark 1s ease-out both}
@keyframes sd-spark{0%{transform:translate(0,0) scale(1);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}

.sd-pop{animation:sd-pop .7s ${EASE_SOFT} both}
@keyframes sd-pop{0%{opacity:0;transform:scale(.55)}60%{opacity:1;transform:scale(1.07)}100%{opacity:1;transform:scale(1)}}

.sd-badge{animation:sd-badge .6s cubic-bezier(.34,1.56,.64,1) .15s both}
@keyframes sd-badge{from{opacity:0;transform:scale(.3) rotate(-12deg)}to{opacity:1;transform:scale(1) rotate(6deg)}}

.sd-glow{opacity:.28;animation:sd-glowp 3s ease-in-out infinite}
@keyframes sd-glowp{0%,100%{opacity:.18}50%{opacity:.36}}
`;
