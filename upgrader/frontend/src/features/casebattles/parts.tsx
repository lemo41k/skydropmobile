import type { ReactNode } from 'react';
import { Bot, Check, Crown } from 'lucide-react';
import { translate } from '../../lib/i18n';
import type { Language } from '../../lib/i18n';
import { MODE_BY_KEY, hexToRgba, splitMode } from './modes';
import type { CbCase, CbMode, CbPlayer } from './types';

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="ui-card p-6 w-full max-w-md space-y-4 animate-fade-up max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function ModeTag({
  mode,
  language,
  withDesc = false,
  hideDescOnPhone = false,
}: {
  mode: CbMode;
  language: Language;
  withDesc?: boolean;
  hideDescOnPhone?: boolean;
}) {
  const { base, team } = splitMode(mode);
  const meta = MODE_BY_KEY[base];
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className="w-9 h-9 shrink-0 rounded-xl border flex items-center justify-center"
        style={{ color: meta.color, borderColor: hexToRgba(meta.color, 0.4), background: hexToRgba(meta.color, 0.12) }}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-semibold text-bs-text truncate">{translate(language, meta.name)}</span>
          {team && (
            <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-bs-accent/15 border border-bs-accent/30 text-[10px] font-bold text-bs-accent">
              2v2
            </span>
          )}
        </div>
        {withDesc && (
          <div className={`text-[11px] text-bs-muted leading-snug ${hideDescOnPhone ? 'max-sm:hidden' : ''}`}>
            {translate(language, meta.desc)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Avatar({ player, className = 'w-9 h-9', ring }: { player: Pick<CbPlayer, 'avatar_url' | 'username' | 'is_bot'>; className?: string; ring?: string }) {
  return (
    <div className="relative shrink-0">
      <img
        src={player.avatar_url}
        alt={player.username}
        className={`${className} rounded-full object-cover border bg-bs-bg`}
        style={{ borderColor: ring || 'var(--color-bs-line)' }}
      />
      {player.is_bot && (
        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-bs-raised border border-bs-line flex items-center justify-center text-bs-muted">
          <Bot className="w-2.5 h-2.5" />
        </span>
      )}
    </div>
  );
}

export function CaseThumbs({ cases, max = 6 }: { cases: CbCase[]; max?: number }) {
  const shown = cases.slice(0, max);
  const rest = cases.length - shown.length;
  return (
    <div className="flex items-center gap-1.5">
      {shown.map((c, i) => (
        <div
          key={`${c.slug}-${i}`}
          title={c.title}
          className={`relative w-12 h-11 rounded-xl border bg-bs-bg flex items-center justify-center p-1 overflow-hidden ${i >= 3 ? 'max-sm:hidden' : ''}`}
          style={{ borderColor: hexToRgba(c.color, 0.45) }}
        >
          <div className="absolute inset-0 opacity-40" style={{ background: `radial-gradient(circle at 50% 100%, ${c.color}, transparent 70%)` }} />
          <img
            src={c.preview[0]?.image_url || c.image_url}
            alt={c.title}
            loading="lazy"
            className="relative w-full h-full object-contain"
          />
        </div>
      ))}
      {rest > 0 && <span className="text-[11px] font-semibold text-bs-muted px-1">+{rest}</span>}
    </div>
  );
}

export function StatusPill({ status, language }: { status: string; language: Language }) {
  const map: Record<string, { key: string; cls: string }> = {
    waiting: { key: 'cbWaiting', cls: 'text-bs-accent border-bs-accent/40 bg-bs-accent/10' },
    live: { key: 'cbLive', cls: 'text-amber-300 border-amber-300/40 bg-amber-300/10' },
    finished: { key: 'cbFinished', cls: 'text-bs-muted border-bs-line bg-bs-bg' },
    cancelled: { key: 'cbCancelled', cls: 'text-bs-fail border-bs-fail/40 bg-bs-fail/10' },
  };
  const m = map[status] ?? map.finished;
  return (
    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${m.cls}`}>{translate(language, m.key)}</span>
  );
}

export function ReadyDot({ ready, language }: { ready: boolean; language: Language }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-semibold ${ready ? 'text-emerald-400' : 'text-bs-dim'}`}
    >
      {ready ? <Check className="w-3 h-3" /> : <span className="w-1.5 h-1.5 rounded-full bg-bs-dim" />}
      {ready ? translate(language, 'cbReady') : translate(language, 'cbNotReady')}
    </span>
  );
}

export function WinnerCrown({ className = '' }: { className?: string }) {
  return <Crown className={`w-4 h-4 text-amber-300 ${className}`} />;
}
