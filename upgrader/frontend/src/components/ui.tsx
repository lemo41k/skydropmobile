import { type ReactNode, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { L } from '../lib/mobile';
import { useAppStore } from '../stores/useAppStore';
import { SnowLoader } from './SnowLoader';

interface PanelHeaderProps {
  index?: string;
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}

export function PanelHeader({ title, subtitle, right }: PanelHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-bs-text tracking-tight">{title}</h2>
        {subtitle && <div className="hidden sm:block text-[12px] text-bs-muted mt-0.5">{subtitle}</div>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-12 px-4">
      <div className="w-11 h-11 rounded-2xl border border-bs-line bg-bs-bg/60 flex items-center justify-center text-bs-dim">
        {icon}
      </div>
      <div className="text-[14px] font-semibold text-bs-text mt-1">{title}</div>
      {hint && <div className="text-[12px] text-bs-muted max-w-[260px]">{hint}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function CardSkeletonGrid(_props: { count?: number }) {
  return (
    <div className="col-span-full">
      <SnowLoader className="py-16" />
    </div>
  );
}

/**
 * Filter row that stays tidy on phones.
 *  - phones: [leading] [search] [filters button]; the rest of the controls open under the button
 *  - sm and up: everything sits in one row exactly like before (search last)
 * `children` are the secondary controls (selects, price inputs, sort buttons).
 */
export function MobileFilters({
  search,
  leading,
  children,
  activeCount = 0,
}: {
  search: ReactNode;
  leading?: ReactNode;
  children?: ReactNode;
  activeCount?: number;
}) {
  const language = useAppStore((s) => s.language);
  const [open, setOpen] = useState(false);
  const label = L(language, 'Фильтры', 'Filters');
  return (
    <div className="flex flex-wrap items-center gap-2">
      {leading && <div className="order-1 sm:order-none flex items-center gap-2">{leading}</div>}
      <div className="order-2 sm:order-last flex-1 min-w-0 sm:min-w-[180px]">{search}</div>
      {children && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={label}
          aria-expanded={open}
          className={`order-3 sm:hidden relative w-[42px] h-[42px] shrink-0 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
            open || activeCount > 0
              ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent-hi'
              : 'border-bs-line bg-bs-bg text-bs-muted'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          {activeCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-bs-accent text-white text-[10px] font-bold flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </button>
      )}
      {children && (
        <div className={`order-4 w-full flex-wrap items-center gap-2 ${open ? 'flex' : 'hidden'} sm:contents`}>
          {children}
        </div>
      )}
    </div>
  );
}

/** Top bar of a full-screen picker on phones (hidden on desktop where the same panel sits inline). */
export function SheetBar({ onClose, right }: { onClose: () => void; right?: ReactNode }) {
  const language = useAppStore((s) => s.language);
  return (
    <div className="lg:hidden flex items-center justify-between gap-3 mb-3">
      <button
        type="button"
        onClick={onClose}
        className="h-10 px-3.5 rounded-xl border border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text flex items-center gap-1.5 text-[13px] font-medium cursor-pointer"
      >
        ← {L(language, 'Назад', 'Back')}
      </button>
      {right && <div className="text-[13px] font-semibold text-bs-text tabular-nums flex items-center gap-1.5">{right}</div>}
    </div>
  );
}
