import { useSiteStatus } from '../lib/useSiteStatus';
import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Crown, Gift, HelpCircle, LifeBuoy, MessageCircle, Send, X } from 'lucide-react';
import { apiFetch, formatCoins } from '../api/client';
import { translate } from '../lib/i18n';
import { L } from '../lib/mobile';
import { splitItemName, timeAgo } from '../lib/items';
import { useAppStore } from '../stores/useAppStore';
import type { LiveDrop } from '../types';
import { Coin } from './Coin';
import { InfoModal, type InfoModalTab } from './InfoModal';
import { SkinImage } from './SkinImage';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(63, 124, 234, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function FeedRow({ drop, now }: { drop: LiveDrop; now: number }) {
  useAppStore((s) => s.currency);
  const { weapon, skin } = splitItemName(drop.item.name);
  const color = drop.item.rarity_color || '#4b69ff';
  const isTop = drop.item.price_coins >= 40 || drop.item.name.includes('★');

  return (
    <div
      className="animate-drop-in group relative flex items-center gap-3 rounded-xl border border-bs-line px-3 py-2.5 overflow-hidden hover:border-bs-line-strong transition-all duration-200"
      style={{
        background: `linear-gradient(105deg, ${hexToRgba(color, 0.16)} 0%, rgba(9, 12, 18, 0.96) 62%)`,
      }}
    >
      {/* Subtle left rarity bar */}
      <div
        className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r-full"
        style={{ background: color }}
      />

      <div className="min-w-0 flex-1 pl-1">
        <div className="flex items-center gap-1.5">
          {isTop && <Crown className="w-3 h-3 text-bs-accent shrink-0" />}
          <span className="text-[12px] font-semibold text-bs-text truncate">{skin}</span>
        </div>
        <div className="text-[11px] text-bs-muted truncate mt-0.5">
          {weapon || drop.item.category}
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="text-[10px] text-bs-dim truncate">{timeAgo(drop.ts, now)}</span>
          <span className="flex items-center gap-1 text-[11px] font-semibold text-bs-text tabular-nums shrink-0">
            <Coin className="w-2.5 h-2.5" />
            {formatCoins(drop.item.price_coins)}
          </span>
        </div>
      </div>

      <div className="relative w-16 h-12 shrink-0 flex items-center justify-center">
        <div
          className="absolute w-12 h-8 rounded-full blur-xl opacity-25 pointer-events-none"
          style={{ background: color }}
        />
        <SkinImage
          src={drop.item.image_url}
          alt={drop.item.name}
          className="relative w-16 h-12 drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-110"
        />
      </div>
    </div>
  );
}

function FreeCreditsCard() {
  const { user, setUser, language } = useAppStore();
  const [busy, setBusy] = useState(false);
  const claimable = user?.rakeback_claimable ?? 0;

  const claim = async () => {
    if (!user || claimable <= 0) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ claimed: number; balance: number }>('/vip/claim-rakeback', { method: 'POST' });
      setUser({ ...user, balance: res.balance, rakeback_claimable: 0 });
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-bs-line bg-bs-card p-3.5">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-bs-accent/10 text-bs-accent flex items-center justify-center">
          <Gift className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-bs-text">{translate(language, 'freeCredits')}</div>
          <div className="text-[11px] text-bs-muted">{translate(language, 'rakebackRewards')}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums text-bs-text">
          <Coin className="w-3.5 h-3.5" />
          {formatCoins(claimable)}
        </div>
        <button
          onClick={claim}
          disabled={!user || claimable <= 0 || busy}
          className="px-3 py-1.5 rounded-lg bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          {!user ? translate(language, 'signIn') : busy ? '...' : translate(language, 'claim')}
        </button>
      </div>
    </div>
  );
}

export function Sidebar() {
  const { onlineCount, liveDrops, language } = useAppStore();
  const { data: site } = useSiteStatus();
  const feedVisible = site?.feed_visible !== false;
  const onlineVisible = site?.online_visible !== false;
  const feedRows = site?.feed_rows ?? 9;
  const [infoTab, setInfoTab] = useState<InfoModalTab>(null);
  const now = useNow();

  return (
    <aside className="hidden lg:flex w-[272px] shrink-0 flex-col min-h-0 border-r border-bs-line bg-bs-panel/50">
      <div className="px-4 pt-4 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-bs-accent" />
          <span className="text-[12px] font-semibold text-bs-text">{translate(language, 'liveFeed')}</span>
        </div>
        {onlineVisible && (
          <span className="text-[11px] text-bs-muted tabular-nums">
            {onlineCount.toLocaleString('ru-RU')} {translate(language, 'online')}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-hidden px-3 space-y-2 [mask-image:linear-gradient(180deg,#000_82%,transparent)]">
        {!feedVisible ? null : liveDrops.length === 0 ? (
          <div className="text-center text-xs text-bs-dim py-10">Waiting for drops…</div>
        ) : (
          liveDrops.slice(0, feedRows).map((drop) => <FeedRow key={drop.id} drop={drop} now={now} />)
        )}
      </div>

      <div className="p-3 space-y-3 border-t border-bs-line">
        <FreeCreditsCard />
        <div className="space-y-2 px-1 text-[11px] text-bs-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <button onClick={() => setInfoTab('faq')} className="hover:text-bs-text flex items-center gap-1 cursor-pointer">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{translate(language, 'faq')}</span>
            </button>
            <button onClick={() => setInfoTab('support')} className="hover:text-bs-text flex items-center gap-1 cursor-pointer">
              <LifeBuoy className="w-3.5 h-3.5 shrink-0" />
              <span>{translate(language, 'support')}</span>
            </button>
            <button onClick={() => setInfoTab('terms')} className="hover:text-bs-text cursor-pointer">
              {translate(language, 'terms')}
            </button>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-bs-line/60 text-bs-dim">
            <span className="text-[10px]">© SkyDrop</span>
            <div className="flex items-center gap-2.5">
              <a href="https://t.me/skydropgg" target="_blank" rel="noopener noreferrer" className="hover:text-bs-text transition-colors" title="Telegram @skydropgg">
                <Send className="w-3.5 h-3.5" />
              </a>
              <a href="#ds" className="hover:text-bs-text transition-colors" title="Discord">
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
      <InfoModal tab={infoTab} onClose={() => setInfoTab(null)} />
    </aside>
  );
}

/** Полная лента для телефона: открывается по тапу на полоску, закрывается свайпом вниз / тапом по фону. */
function MobileFeedSheet({ onClose }: { onClose: () => void }) {
  const { liveDrops, language } = useAppStore();
  const now = useNow();
  const [infoTab, setInfoTab] = useState<InfoModalTab>(null);
  const startY = useRef(0);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative max-h-[82dvh] flex flex-col rounded-t-3xl border-t border-bs-line bg-bs-panel animate-fade-up"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, transition: dragY ? 'none' : undefined }}
      >
        {/* ручка + заголовок: за них можно потянуть вниз, чтобы закрыть */}
        <div
          className="shrink-0 touch-none"
          onTouchStart={(e) => {
            startY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => setDragY(Math.max(0, e.touches[0].clientY - startY.current))}
          onTouchEnd={() => {
            if (dragY > 90) onClose();
            setDragY(0);
          }}
        >
          <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-bs-line-strong" />
          <div className="flex items-center justify-between px-4 pt-3 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-bs-accent" />
              <span className="text-[15px] font-semibold text-bs-text">{translate(language, 'liveFeed')}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={L(language, 'Закрыть', 'Close')}
              className="h-10 w-10 -mr-2 flex items-center justify-center rounded-xl text-bs-muted active:bg-bs-card cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-2">
          {liveDrops.map((drop) => (
            <FeedRow key={drop.id} drop={drop} now={now} />
          ))}
          <div className="pt-1">
            <FreeCreditsCard />
          </div>
          <div className="flex items-center justify-center gap-5 py-2 text-[12px] text-bs-muted">
            <button onClick={() => setInfoTab('faq')} className="h-9 flex items-center gap-1.5 cursor-pointer">
              <HelpCircle className="w-4 h-4" />
              {translate(language, 'faq')}
            </button>
            <button onClick={() => setInfoTab('support')} className="h-9 flex items-center gap-1.5 cursor-pointer">
              <LifeBuoy className="w-4 h-4" />
              {translate(language, 'support')}
            </button>
            <button onClick={() => setInfoTab('terms')} className="h-9 cursor-pointer">
              {translate(language, 'terms')}
            </button>
          </div>
        </div>
        <div className="shrink-0 h-[env(safe-area-inset-bottom)]" />
      </div>
      <InfoModal tab={infoTab} onClose={() => setInfoTab(null)} />
    </div>
  );
}

export function MobileFeedStrip() {
  const { liveDrops, language } = useAppStore();
  const { data: site } = useSiteStatus();
  const [open, setOpen] = useState(false);
  if (liveDrops.length === 0 || site?.feed_visible === false) return null;
  return (
    <>
      <div className="lg:hidden sticky top-0 z-20 border-b border-bs-line bg-bs-panel/90 backdrop-blur-md flex items-stretch">
        {/* вся левая часть — кнопка, открывает полную ленту */}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={L(language, 'Открыть ленту выигрышей', 'Open live feed')}
          className="shrink-0 flex items-center gap-1.5 pl-3 pr-2 text-[11px] font-semibold text-bs-muted active:text-bs-text cursor-pointer"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-bs-accent animate-soft-pulse" />
          <span>Live</span>
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <div className="flex-1 min-w-0 flex items-center gap-2 pr-3 py-2 overflow-x-auto no-scrollbar">
          {liveDrops.slice(0, 10).map((d) => {
            const color = d.item.rarity_color || '#4b69ff';
            return (
              <button
                type="button"
                key={d.id}
                onClick={() => setOpen(true)}
                className="animate-fade-up shrink-0 flex items-center gap-1.5 rounded-lg border bg-bs-card pl-1.5 pr-2.5 py-1 cursor-pointer active:scale-95 transition-transform"
                style={{
                  borderColor: hexToRgba(color, 0.45),
                  background: `linear-gradient(135deg, ${hexToRgba(color, 0.18)} 0%, var(--color-bs-card) 70%)`,
                }}
              >
                <SkinImage src={d.item.image_url} alt={d.item.name} className="w-10 h-8" />
                <span className="text-[11px] font-semibold tabular-nums text-bs-text">
                  {formatCoins(d.item.price_coins)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {open && <MobileFeedSheet onClose={() => setOpen(false)} />}
    </>
  );
}
