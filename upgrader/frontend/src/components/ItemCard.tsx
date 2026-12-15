import type { MouseEvent, ReactNode } from 'react';
import { Check } from 'lucide-react';
import { formatCoins } from '../api/client';
import { rarityColor, splitItemName } from '../lib/items';
import { useAppStore } from '../stores/useAppStore';
import type { CatalogItem } from '../types';
import { Coin } from './Coin';
import { SkinImage } from './SkinImage';

interface ItemCardProps {
  item: CatalogItem;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  meta?: ReactNode;
  action?: {
    label: string;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
    variant?: 'primary' | 'ghost';
    disabled?: boolean;
  };
}

export function ItemCard({ item, selected, dimmed, onClick, meta, action }: ItemCardProps) {
  useAppStore((s) => s.currency);
  const { weapon, skin } = splitItemName(item.name);
  const color = rarityColor(item);

  return (
    <div
      onClick={onClick}
      className={`group relative h-[206px] overflow-hidden rounded-2xl border p-3.5 flex flex-col justify-between transition-all duration-200 ease-out ${
        onClick ? 'cursor-pointer' : ''
      } ${
        selected
          ? 'border-bs-accent/70 bg-bs-card shadow-[0_0_0_1px_rgba(63,124,234,0.22),0_12px_28px_-12px_rgba(63,124,234,0.4)]'
          : 'border-bs-line bg-bs-card hover:border-bs-line-strong hover:bg-[#10151f] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(0,0,0,0.7)]'
      } ${dimmed ? 'opacity-40' : ''}`}
    >
      {/* Price & wear */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-bs-text tabular-nums truncate">
          <Coin className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{formatCoins(item.price_coins)}</span>
        </div>
        {item.wear && (
          <span className="shrink-0 max-w-[68px] truncate px-1.5 py-0.5 rounded-md bg-bs-bg/80 border border-bs-line text-[10px] font-medium text-bs-muted">
            {item.wear}
          </span>
        )}
      </div>

      {/* Large clean skin image */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center my-1">
        <div
          className="absolute w-20 h-10 rounded-full blur-2xl opacity-15 group-hover:opacity-30 transition-opacity duration-300 pointer-events-none"
          style={{ background: color }}
        />
        <SkinImage
          src={item.image_url}
          alt={item.name}
          className="relative w-full h-[84px] transition-transform duration-300 ease-out group-hover:scale-[1.07] drop-shadow-[0_10px_18px_rgba(0,0,0,0.5)]"
        />
      </div>

      {/* Name & optional action */}
      <div className="min-w-0">
        <div className="text-[11px] text-bs-muted truncate leading-tight">
          {weapon || item.category || item.item_type}
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <div className="text-[12px] font-semibold text-bs-text truncate leading-tight">{skin}</div>
          {action && (
            <button
              type="button"
              disabled={action.disabled}
              onClick={(e) => {
                e.stopPropagation();
                action.onClick(e);
              }}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                action.variant === 'primary'
                  ? 'bg-bs-accent text-white hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim'
                  : 'bg-bs-raised text-bs-muted hover:text-bs-text disabled:opacity-40'
              }`}
            >
              {action.label}
            </button>
          )}
        </div>
        {meta && <div className="mt-1">{meta}</div>}
      </div>

      {/* Subtle rarity underline */}
      <div
        className="absolute left-4 right-4 bottom-0 h-[2px] rounded-full opacity-65"
        style={{ background: color }}
      />

      {selected && (
        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-bs-accent text-white flex items-center justify-center shadow-md">
          <Check className="w-3 h-3 stroke-[3]" />
        </div>
      )}
    </div>
  );
}
