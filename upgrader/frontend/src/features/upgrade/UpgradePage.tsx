import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Backpack,
  Crosshair,
  Search,
  ShoppingBag,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, displayInputToUsd, formatCoins } from '../../api/client';
import { useBuyItem, useCatalog, useInventory, useSellItem } from '../../api/hooks';
import { Coin } from '../../components/Coin';
import { ItemCard } from '../../components/ItemCard';
import { SkinImage } from '../../components/SkinImage';
import { CardSkeletonGrid, EmptyState, MobileFilters, PanelHeader, SheetBar } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { L, isDesktopNow } from '../../lib/mobile';
import { rarityColor, splitItemName, wearLabel } from '../../lib/items';
import { sfx } from '../../lib/sound';
import { useAppStore } from '../../stores/useAppStore';
import type { CatalogItem } from '../../types';
import { UpgradeWheel } from './UpgradeWheel';

interface UpgradePlayResponse {
  id: number;
  is_win: boolean;
  roll: number;
  target_angle: number;
  win_chance: number;
  total_stake: number;
  new_balance: number;
  xp: number;
  won_inventory_id: number | null;
  target_item: CatalogItem;
}

export function UpgradePage() {
  const queryClient = useQueryClient();
  const {
    user,
    language,
    currency,
    rates,
    updateBalance,
    promoteDrop,
    soundEnabled,
    toggleSound,
    turboMode,
    toggleTurbo,
  } = useAppStore();
  const rate = rates[currency] ?? 1;

  const [selectedInvIds, setSelectedInvIds] = useState<number[]>([]);
  const [balanceStake, setBalanceStake] = useState<number>(0);
  const [targetItem, setTargetItem] = useState<CatalogItem | null>(null);
  const [multiplier, setMultiplier] = useState<number | null>(null);
  const [side, setSide] = useState<'top' | 'bottom'>('top');
  // phones: the skin / target pickers open as full-screen sheets instead of long panels under the wheel
  const [sheet, setSheet] = useState<null | 'source' | 'target'>(null);

  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastResult, setLastResult] = useState<'win' | 'lose' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [leftTab, setLeftTab] = useState<'inv' | 'shop'>('inv');
  const [invSearch, setInvSearch] = useState('');
  const [invSort, setInvSort] = useState<'price_desc' | 'price_asc'>('price_desc');
  const [shopSearch, setShopSearch] = useState('');
  const [shopPriceFrom, setShopPriceFrom] = useState('');
  const [shopPriceTo, setShopPriceTo] = useState('');

  const [search, setSearch] = useState('');
  const [itemType, setItemType] = useState('all');
  const [priceFrom, setPriceFrom] = useState('');
  const [priceTo, setPriceTo] = useState('');
  const [sort, setSort] = useState<'price_desc' | 'price_asc'>('price_desc');
  const [page, setPage] = useState(1);

  const { data: inventoryData } = useInventory();
  const { buy, buyingId } = useBuyItem();
  const { sell, sellingId } = useSellItem();

  const effectiveShopTo = shopPriceTo
    ? displayInputToUsd(shopPriceTo, rate)
    : user && user.balance > 0
    ? String(Math.floor(user.balance * 100) / 100)
    : '';

  const { data: shopData, isLoading: shopLoading } = useCatalog(
    {
      q: shopSearch,
      priceFrom: displayInputToUsd(shopPriceFrom, rate),
      priceTo: effectiveShopTo,
      sort: 'price_desc',
      page: 1,
      limit: 24,
    },
    leftTab === 'shop',
    'upgrade-shop'
  );

  const inventoryItems = inventoryData?.items ?? [];
  const filteredInv = inventoryItems
    .filter((inv) => {
      const q = invSearch.trim().toLowerCase();
      if (q && !inv.item.market_hash_name.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) =>
      invSort === 'price_desc' ? b.item.price_coins - a.item.price_coins : a.item.price_coins - b.item.price_coins
    );

  const selectedInvItems = inventoryItems.filter((it) =>
    selectedInvIds.includes(it.inventory_id)
  );
  const itemsStake = selectedInvItems.reduce((sum, it) => sum + it.item.price_coins, 0);

  const maxTotalStakeForTarget = targetItem
    ? (targetItem.price_coins * 0.8) / 0.95
    : Infinity;
  const maxAllowedBalance = user
    ? Math.max(
        0,
        Math.floor(Math.min(user.balance, maxTotalStakeForTarget - itemsStake) * 100) / 100
      )
    : 0;
  const effectiveBalanceStake = Math.min(balanceStake, maxAllowedBalance);
  const totalStake = itemsStake + effectiveBalanceStake;

  const activeMult = multiplier ?? 1.9;
  const autoTargetActive = totalStake > 0 && !priceFrom && !priceTo;
  const effectiveSort = autoTargetActive ? 'closest' : sort;
  const priceFromUsd = displayInputToUsd(priceFrom, rate);
  const priceToUsd = displayInputToUsd(priceTo, rate);
  // auto mode: only skins close to the chosen multiplier (±15%), never above the 80% chance cap.
  // Prices keep their cents: rounding to whole coins turned tiny stakes into 0 and pulled in
  // the cheapest skins (chance far above the cap).
  const effectivePriceFrom = autoTargetActive
    ? (Math.max(totalStake * 1.19, totalStake * activeMult * 0.85)).toFixed(2)
    : priceFromUsd;
  const effectivePriceTo = autoTargetActive
    ? (totalStake * activeMult * 1.15).toFixed(2)
    : priceToUsd;
  const effectiveTargetPrice = autoTargetActive
    ? (totalStake * activeMult).toFixed(2)
    : '';

  const { data: catalogData, isLoading: catalogLoading } = useCatalog(
    {
      q: search,
      itemType,
      rarity: 'all',
      priceFrom: effectivePriceFrom,
      priceTo: effectivePriceTo,
      sort: effectiveSort,
      targetPrice: effectiveTargetPrice,
      page,
      limit: 24,
    },
    true,
    'upgrade-targets'
  );

  const rawChance =
    targetItem && targetItem.price_coins > 0 && totalStake > 0
      ? (totalStake / targetItem.price_coins) * 0.95 * 100
      : 0;
  const winChance = Math.min(80, Math.max(0, Number(rawChance.toFixed(2))));

  const toggleInvItem = (id: number) => {
    if (isSpinning) return;
    if (soundEnabled) sfx.select();
    if (lastResult !== null) {
      setTargetItem(null);
      setLastResult(null);
    }
    setSelectedInvIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSellItem = async (invId: number) => {
    if (isSpinning) return;
    try {
      await sell(invId);
      setSelectedInvIds((prev) => prev.filter((x) => x !== invId));
    } catch (err) {
      console.error(err);
    }
  };

  const handleBuyItem = async (itemId: number) => {
    setErrorMsg(null);
    try {
      const invId = await buy(itemId);
      if (invId) {
        if (soundEnabled) sfx.select();
        if (lastResult !== null) {
          setTargetItem(null);
          setLastResult(null);
        }
        setSelectedInvIds((prev) => [...prev, invId]);
        setLeftTab('inv');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Purchase failed');
    }
  };

  const handleImprove = async () => {
    if (!user) {
      setErrorMsg('Please sign in first');
      return;
    }
    if (!targetItem || totalStake <= 0) return;

    setErrorMsg(null);
    setLastResult(null);
    setIsSpinning(true);
    if (soundEnabled) sfx.charge(turboMode ? 0.8 : 2.2);

    try {
      const res = await apiFetch<UpgradePlayResponse>('/upgrade/play', {
        method: 'POST',
        body: JSON.stringify({
          inventory_item_ids: selectedInvIds,
          balance_amount: effectiveBalanceStake,
          target_item_id: targetItem.id,
          side,
        }),
      });

      const chanceDeg = (res.win_chance / 100) * 360;
      const baseOffset = res.is_win
        ? (res.roll / Math.max(0.01, res.win_chance / 100)) * chanceDeg - chanceDeg / 2
        : chanceDeg / 2 + 15 + res.roll * (360 - chanceDeg - 30);
      const offsetWithinZone = baseOffset + (side === 'bottom' ? 180 : 0);

      const baseSpins = turboMode ? 720 : 1800;
      const currentMod = rotationDeg % 360;
      const nextRot = rotationDeg - currentMod + baseSpins + offsetWithinZone;
      setRotationDeg(nextRot);

      const durationMs = turboMode ? 850 : 4250;
      setTimeout(() => {
        setIsSpinning(false);
        setLastResult(res.is_win ? 'win' : 'lose');
        if (soundEnabled) {
          if (res.is_win) sfx.win();
          else sfx.fail();
        }
        updateBalance(res.new_balance);
        if (res.is_win) {
          promoteDrop({
            id: `upg-${res.id}`,
            username: user.username,
            mode: 'upgrade',
            item: res.target_item,
          });
        }
        setSelectedInvIds([]);
        setBalanceStake(0);
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
      }, durationMs);
    } catch (err: unknown) {
      setIsSpinning(false);
      setErrorMsg(err instanceof Error ? err.message : 'Upgrade failed');
    }
  };

  const sliderFill =
    maxAllowedBalance > 0 ? Math.min(100, (effectiveBalanceStake / maxAllowedBalance) * 100) : 0;
  const primarySource = selectedInvItems[0]?.item ?? null;
  const sourceName = primarySource ? splitItemName(primarySource.name) : null;
  const targetName = targetItem ? splitItemName(targetItem.name) : null;

  const openSheet = (which: 'source' | 'target') => {
    if (isSpinning || isDesktopNow()) return;
    setSheet(which);
  };
  // on desktop both panels stay inline; on phones only the opened one is shown, full screen
  const sheetCls = (which: 'source' | 'target') =>
    sheet === which
      ? 'max-lg:fixed max-lg:inset-0 max-lg:z-[60] max-lg:rounded-none! max-lg:border-0! max-lg:h-auto max-lg:p-3 max-lg:pt-[calc(0.75rem+env(safe-area-inset-top))] max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
      : 'max-lg:hidden';
  // finishing the skin pick leads straight into picking the target
  const finishSourcePick = () => setSheet(!targetItem && totalStake > 0 ? 'target' : null);
  const shopFiltersActive =
    (itemType !== 'all' ? 1 : 0) + (priceFrom ? 1 : 0) + (priceTo ? 1 : 0) + (sort !== 'price_desc' ? 1 : 0);

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-bs-text tracking-tight">
            {translate(language, 'skinUpgrade')}
          </h1>
          <p className="hidden sm:block text-xs text-bs-muted mt-0.5">
            {translate(language, 'skinUpgradeSub')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleSound}
            title="Sound"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
              soundEnabled
                ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                : 'border-bs-line bg-bs-card text-bs-dim hover:text-bs-text'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={toggleTurbo}
            title="Fast animation"
            className={`h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              turboMode
                ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                : 'border-bs-line bg-bs-card text-bs-muted hover:text-bs-text'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{translate(language, 'fast')}</span>
          </button>
        </div>
      </div>

      {/* Central Upgrade Stage */}
      <section className="grid grid-cols-2 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-6 items-center">
        {/* Source Card */}
        <div onClick={() => openSheet('source')}
          className="order-2 lg:order-none lg:col-start-1 lg:col-span-4 lg:row-start-1 lg:row-span-2 ui-card p-3 lg:p-5 min-h-[170px] lg:min-h-[340px] flex flex-col justify-between min-w-0 max-lg:cursor-pointer max-lg:active:border-bs-line-strong">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-bs-muted whitespace-nowrap">{translate(language, 'yourItem')}</span>
            {selectedInvItems.length > 0 && (
              <button
                type="button"
                disabled={isSpinning}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedInvIds([]);
                }}
                className="text-xs font-medium text-bs-muted hover:text-bs-text flex items-center gap-1 cursor-pointer max-lg:h-8 max-lg:px-2"
              >
                <X className="w-3.5 h-3.5" />
                <span className="max-sm:hidden">{translate(language, 'clear')}</span>
              </button>
            )}
          </div>

          {selectedInvItems.length === 1 && primarySource && sourceName ? (
            <div
              onClick={() => {
                if (isDesktopNow()) toggleInvItem(selectedInvItems[0].inventory_id);
              }}
              title="Click to remove"
              className="flex-1 flex flex-col items-center justify-center py-2 lg:py-4 cursor-pointer group"
            >
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute w-40 h-20 rounded-full blur-3xl opacity-20 group-hover:opacity-35 transition-opacity pointer-events-none"
                  style={{ background: rarityColor(primarySource) }}
                />
                <SkinImage
                  src={primarySource.image_url}
                  alt={primarySource.name}
                  className="relative w-28 h-[72px] sm:w-44 sm:h-28 lg:w-60 lg:h-40 drop-shadow-[0_16px_26px_rgba(0,0,0,0.55)] group-hover:scale-[1.04] transition-transform duration-300"
                />
              </div>
              <div className="text-[11px] lg:text-xs text-bs-muted mt-1.5 lg:mt-3">
                {sourceName.weapon || primarySource.category}
              </div>
              <div className="text-[13px] lg:text-[15px] font-semibold text-bs-text text-center line-clamp-1 mt-0.5">
                {sourceName.skin}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1.5 lg:mt-2.5">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-bs-text tabular-nums">
                  <Coin className="w-3.5 h-3.5" />
                  {formatCoins(primarySource.price_coins)}
                </span>
                {primarySource.wear && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-bs-bg border border-bs-line text-[11px] font-medium text-bs-muted">
                    {wearLabel(primarySource.wear)}
                  </span>
                )}
                {primarySource.rarity_name && (
                  <span
                    className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border"
                    style={{
                      color: rarityColor(primarySource),
                      borderColor: `${rarityColor(primarySource)}40`,
                      background: `${rarityColor(primarySource)}12`,
                    }}
                  >
                    {primarySource.rarity_name}
                  </span>
                )}
              </div>
            </div>
          ) : selectedInvItems.length > 1 ? (
            <div className="flex-1 flex flex-col justify-center py-3">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 max-h-[110px] lg:max-h-[168px] overflow-y-auto">
                {selectedInvItems.map((it) => (
                  <div
                    key={it.inventory_id}
                    onClick={() => {
                      if (isDesktopNow()) toggleInvItem(it.inventory_id);
                    }}
                    className="rounded-xl border border-bs-line bg-bs-bg/60 p-2 flex flex-col items-center cursor-pointer hover:border-bs-fail/50 transition-colors"
                  >
                    <SkinImage src={it.item.image_url} alt={it.item.name} className="w-16 h-11" />
                    <span className="text-[11px] font-medium text-bs-text tabular-nums mt-1">
                      {formatCoins(it.item.price_coins)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-center text-xs text-bs-muted mt-2.5">
                {selectedInvItems.length} items ·{' '}
                <span className="text-bs-text font-semibold">{formatCoins(itemsStake)}</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-3 lg:py-8">
              <div className="w-11 h-11 lg:w-16 lg:h-16 rounded-2xl border border-bs-line bg-bs-bg/60 flex items-center justify-center text-bs-dim mb-2 lg:mb-3">
                <Backpack className="w-7 h-7" />
              </div>
              <div className="text-xs lg:text-sm font-medium text-bs-text">{translate(language, 'selectSkin')}</div>
              <div className="lg:hidden text-[11px] text-bs-accent mt-1">{L(language, 'Нажми, чтобы выбрать', 'Tap to choose')}</div>
              <div className="hidden lg:block text-xs text-bs-muted mt-1 max-w-[210px]">
                {translate(language, 'selectSkinHint')}
              </div>
            </div>
          )}

          {/* Balance slider (desktop: inside the card; phones: its own row below the cards) */}
          <div className="hidden lg:block">
          <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3 space-y-2 overflow-hidden">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-bs-muted font-medium">
                {targetItem
                  ? `${translate(language, 'max')} (80%): ${formatCoins(maxAllowedBalance)}`
                  : translate(language, 'addBalance')}
              </span>
              {user && maxAllowedBalance > 0 && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => setBalanceStake(maxAllowedBalance)}
                  className="font-semibold text-bs-accent hover:text-bs-accent-hi cursor-pointer"
                >
                  {translate(language, 'max')}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <Coin className="w-4 h-4 shrink-0" />
              <input
                type="range"
                min={0}
                max={maxAllowedBalance}
                step={Math.max(1, Math.floor(maxAllowedBalance / 100))}
                value={effectiveBalanceStake}
                disabled={!user || isSpinning || maxAllowedBalance <= 0}
                onChange={(e) => setBalanceStake(Number(e.target.value))}
                style={{ '--fill': `${sliderFill}%` } as React.CSSProperties}
                className="ui-range flex-1 min-w-0 w-full"
              />
              <input
                type="number"
                min={0}
                max={maxAllowedBalance}
                value={effectiveBalanceStake}
                disabled={!user || isSpinning || maxAllowedBalance <= 0}
                onChange={(e) =>
                  setBalanceStake(
                    Math.max(0, Math.min(maxAllowedBalance, Number(e.target.value) || 0))
                  )
                }
                className="ui-input w-20 shrink-0 px-2.5 py-1.5 text-right tabular-nums"
              />
            </div>
          </div>
          </div>
        </div>

        {/* Center Probability & Upgrade CTA */}
        <div className="order-1 col-span-2 lg:order-none lg:col-span-4 lg:col-start-5 lg:row-start-1 flex flex-col items-center justify-center">
          <UpgradeWheel
            winChance={winChance}
            rotationDeg={rotationDeg}
            isSpinning={isSpinning}
            turboMode={turboMode}
            lastResult={lastResult}
            side={side}
            size="lg"
          />
        </div>

        <div className="order-4 col-span-2 lg:hidden">
          <div className="rounded-xl border border-bs-line bg-bs-bg/60 p-3 space-y-2 overflow-hidden">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-bs-muted font-medium">
                {targetItem
                  ? `${translate(language, 'max')} (80%): ${formatCoins(maxAllowedBalance)}`
                  : translate(language, 'addBalance')}
              </span>
              {user && maxAllowedBalance > 0 && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => setBalanceStake(maxAllowedBalance)}
                  className="font-semibold text-bs-accent hover:text-bs-accent-hi cursor-pointer"
                >
                  {translate(language, 'max')}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <Coin className="w-4 h-4 shrink-0" />
              <input
                type="range"
                min={0}
                max={maxAllowedBalance}
                step={Math.max(1, Math.floor(maxAllowedBalance / 100))}
                value={effectiveBalanceStake}
                disabled={!user || isSpinning || maxAllowedBalance <= 0}
                onChange={(e) => setBalanceStake(Number(e.target.value))}
                style={{ '--fill': `${sliderFill}%` } as React.CSSProperties}
                className="ui-range flex-1 min-w-0 w-full"
              />
              <input
                type="number"
                min={0}
                max={maxAllowedBalance}
                value={effectiveBalanceStake}
                disabled={!user || isSpinning || maxAllowedBalance <= 0}
                onChange={(e) =>
                  setBalanceStake(
                    Math.max(0, Math.min(maxAllowedBalance, Number(e.target.value) || 0))
                  )
                }
                className="ui-input w-20 shrink-0 px-2.5 py-1.5 text-right tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Upgrade controls (below the cards on phones) */}
        <div className="order-5 col-span-2 lg:order-none lg:col-span-4 lg:col-start-5 lg:row-start-2 flex flex-col items-center">
          <div className="lg:mt-1 flex items-center gap-2 w-full lg:max-w-[260px]">
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setSide((s) => (s === 'top' ? 'bottom' : 'top'))}
              title={side === 'top' ? translate(language, 'top') : translate(language, 'bottom')}
              className="max-lg:hidden h-11 px-3.5 rounded-xl border border-bs-line bg-bs-card hover:border-bs-line-strong text-bs-muted hover:text-bs-text flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
            >
              <ArrowUpDown className="w-4 h-4 text-bs-accent" />
              <span>{side === 'top' ? translate(language, 'top') : translate(language, 'bottom')}</span>
            </button>

            <button
              onClick={handleImprove}
              disabled={isSpinning || !targetItem || totalStake <= 0 || winChance < 1}
              className="flex-1 h-14 lg:h-11 rounded-xl bg-bs-accent hover:bg-bs-accent-hi active:scale-[0.98] disabled:bg-bs-raised disabled:text-bs-dim text-white font-bold lg:font-semibold text-base lg:text-sm transition-all cursor-pointer disabled:cursor-not-allowed shadow-[0_0_24px_-6px_rgba(63,124,234,0.65)] disabled:shadow-none"
            >
              {isSpinning ? translate(language, 'upgrading') : translate(language, 'upgrade')}
            </button>
          </div>

          <div className="mt-2 flex items-center gap-4 text-xs text-bs-muted tabular-nums">
            <span>
              {translate(language, 'stake')}:{' '}
              <strong className="text-bs-text font-medium">{formatCoins(totalStake)}</strong>
            </span>
            {targetItem && totalStake > 0 && (
              <span>
                {translate(language, 'multiplier')}:{' '}
                <strong className="text-bs-accent font-semibold">
                  {(targetItem.price_coins / totalStake).toFixed(2)}x
                </strong>
              </span>
            )}
          </div>

          {errorMsg && (
            <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-bs-fail/10 border border-bs-fail/30 text-xs font-medium text-bs-fail">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Target Card */}
        <div onClick={() => openSheet('target')}
          className="order-3 lg:order-none lg:col-start-9 lg:col-span-4 lg:row-start-1 lg:row-span-2 ui-card p-3 lg:p-5 min-h-[170px] lg:min-h-[340px] flex flex-col justify-between min-w-0 max-lg:cursor-pointer max-lg:active:border-bs-line-strong">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-bs-muted whitespace-nowrap">{translate(language, 'targetItem')}</span>
            {targetItem && (
              <button
                type="button"
                disabled={isSpinning}
                onClick={(e) => {
                  e.stopPropagation();
                  setTargetItem(null);
                }}
                className="text-xs font-medium text-bs-muted hover:text-bs-text flex items-center gap-1 cursor-pointer max-lg:h-8 max-lg:px-2"
              >
                <X className="w-3.5 h-3.5" />
                <span className="max-sm:hidden">{translate(language, 'clear')}</span>
              </button>
            )}
          </div>

          {targetItem && targetName ? (
            <div className="flex-1 flex flex-col items-center justify-center py-2 lg:py-4">
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute w-40 h-20 rounded-full blur-3xl opacity-20 pointer-events-none"
                  style={{ background: rarityColor(targetItem) }}
                />
                <SkinImage
                  src={targetItem.image_url}
                  alt={targetItem.name}
                  className="relative w-28 h-[72px] sm:w-44 sm:h-28 lg:w-60 lg:h-40 drop-shadow-[0_16px_26px_rgba(0,0,0,0.55)]"
                />
              </div>
              <div className="text-[11px] lg:text-xs text-bs-muted mt-1.5 lg:mt-3">
                {targetName.weapon || targetItem.category}
              </div>
              <div className="text-[13px] lg:text-[15px] font-semibold text-bs-text text-center line-clamp-1 mt-0.5">
                {targetName.skin}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1.5 lg:mt-2.5">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-bs-text tabular-nums">
                  <Coin className="w-3.5 h-3.5" />
                  {formatCoins(targetItem.price_coins)}
                </span>
                {targetItem.wear && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-bs-bg border border-bs-line text-[11px] font-medium text-bs-muted">
                    {wearLabel(targetItem.wear)}
                  </span>
                )}
                {targetItem.rarity_name && (
                  <span
                    className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border"
                    style={{
                      color: rarityColor(targetItem),
                      borderColor: `${rarityColor(targetItem)}40`,
                      background: `${rarityColor(targetItem)}12`,
                    }}
                  >
                    {targetItem.rarity_name}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-3 lg:py-8">
              <div className="w-11 h-11 lg:w-16 lg:h-16 rounded-2xl border border-bs-line bg-bs-bg/60 flex items-center justify-center text-bs-dim mb-2 lg:mb-3">
                <Crosshair className="w-7 h-7" />
              </div>
              <div className="text-xs lg:text-sm font-medium text-bs-text">{translate(language, 'selectTarget')}</div>
              <div className="lg:hidden text-[11px] text-bs-accent mt-1">{L(language, 'Нажми, чтобы выбрать', 'Tap to choose')}</div>
              <div className="hidden lg:block text-xs text-bs-muted mt-1 max-w-[210px]">
                {translate(language, 'selectTargetHint')}
              </div>
            </div>
          )}

          <div className="hidden lg:flex rounded-xl border border-bs-line bg-bs-bg/60 px-3.5 py-2.5 items-center justify-between text-xs">
            <span className="text-bs-muted">{translate(language, 'targetValue')}</span>
            <span className="font-semibold text-bs-text tabular-nums flex items-center gap-1.5">
              <Coin className="w-3.5 h-3.5" />
              {targetItem ? formatCoins(targetItem.price_coins) : '0.00'}
            </span>
          </div>
        </div>
      </section>

      {/* Bottom Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* MY INVENTORY */}
        <div className={`xl:col-span-6 ui-surface p-5 flex flex-col h-[430px] xl:h-[510px] ${sheetCls('source')}`}>
          <SheetBar
            onClose={() => setSheet(null)}
            right={
              <>
                <Coin className="w-3.5 h-3.5" />
                {formatCoins(itemsStake)}
              </>
            }
          />
          <PanelHeader
            title={
              leftTab === 'inv'
                ? translate(language, 'myInventory')
                : translate(language, 'buySkins')
            }
            subtitle={
              leftTab === 'inv'
                ? `${inventoryItems.length} ${translate(language, 'items')}`
                : translate(language, 'buySkins')
            }
            right={
              <div className="flex items-center gap-1 bg-bs-bg border border-bs-line rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setLeftTab('inv')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    leftTab === 'inv'
                      ? 'bg-bs-card text-bs-text shadow-sm'
                      : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  <Backpack className="w-3.5 h-3.5" />
                  <span>{translate(language, 'inventory')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('shop')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    leftTab === 'shop'
                      ? 'bg-bs-card text-bs-text shadow-sm'
                      : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{translate(language, 'buy')}</span>
                </button>
              </div>
            }
          />

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {leftTab === 'inv' ? (
              <>
                <div className="relative flex-1 min-w-[150px]">
                  <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={translate(language, 'search')}
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    className="ui-input w-full pl-9 pr-3 py-2"
                  />
                </div>
                <select
                  value={invSort}
                  onChange={(e) => setInvSort(e.target.value as 'price_desc' | 'price_asc')}
                  className="ui-input px-3 py-2"
                >
                  <option value="price_desc">{translate(language, 'highToLow')}</option>
                  <option value="price_asc">{translate(language, 'lowToHigh')}</option>
                </select>
              </>
            ) : (
              <>
                <div className="relative flex-1 min-w-[140px]">
                  <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={translate(language, 'search')}
                    value={shopSearch}
                    onChange={(e) => setShopSearch(e.target.value)}
                    className="ui-input w-full pl-9 pr-3 py-2"
                  />
                </div>
                <input
                  type="number"
                  placeholder={translate(language, 'from')}
                  value={shopPriceFrom}
                  onChange={(e) => setShopPriceFrom(e.target.value)}
                  className="ui-input w-20 px-2.5 py-2"
                />
                <input
                  type="number"
                  placeholder={user ? String(Math.floor(user.balance * rate)) : translate(language, 'to')}
                  value={shopPriceTo}
                  onChange={(e) => setShopPriceTo(e.target.value)}
                  className="ui-input w-24 px-2.5 py-2"
                />
              </>
            )}
          </div>

          <div className="flex-1 overflow-y-auto mt-4 pr-1">
            {leftTab === 'inv' ? (
              !user ? (
                <EmptyState
                  icon={<Backpack className="w-5 h-5" />}
                  title={translate(language, 'signInInv')}
                  hint={translate(language, 'signInInvHint')}
                />
              ) : filteredInv.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag className="w-5 h-5" />}
                  title={translate(language, 'invEmpty')}
                  hint={translate(language, 'invEmptyHint')}
                  action={
                    <button
                      type="button"
                      onClick={() => setLeftTab('shop')}
                      className="px-4 py-2 rounded-xl bg-bs-accent text-white text-xs font-semibold hover:bg-bs-accent-hi cursor-pointer"
                    >
                      {translate(language, 'buySkins')}
                    </button>
                  }
                />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredInv.map((inv) => (
                    <ItemCard
                      key={inv.inventory_id}
                      item={inv.item}
                      selected={selectedInvIds.includes(inv.inventory_id)}
                      onClick={() => toggleInvItem(inv.inventory_id)}
                      action={{
                        label: sellingId === inv.inventory_id ? '…' : translate(language, 'sell'),
                        disabled: sellingId === inv.inventory_id || isSpinning,
                        onClick: () => handleSellItem(inv.inventory_id),
                      }}
                    />
                  ))}
                </div>
              )
            ) : shopLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <CardSkeletonGrid count={6} />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {shopData?.items.map((item) => {
                  const canAfford = !!user && user.balance >= item.price_coins;
                  return (
                    <ItemCard
                      key={item.id}
                      item={item}
                      action={{
                        label: buyingId === item.id ? '…' : translate(language, 'buy'),
                        variant: 'primary',
                        disabled: !canAfford || buyingId === item.id,
                        onClick: () => handleBuyItem(item.id),
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={finishSourcePick}
            className="lg:hidden mt-3 h-12 shrink-0 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-[15px] font-bold cursor-pointer"
          >
            {selectedInvItems.length > 0
              ? `${L(language, 'Готово', 'Done')} · ${selectedInvItems.length}`
              : L(language, 'Готово', 'Done')}
          </button>
        </div>

        {/* TARGET SKINS */}
        <div className={`xl:col-span-6 ui-surface p-5 flex flex-col h-[430px] xl:h-[510px] ${sheetCls('target')}`}>
          <SheetBar
            onClose={() => setSheet(null)}
            right={
              <>
                {L(language, 'Ставка', 'Stake')}
                <Coin className="w-3.5 h-3.5" />
                {formatCoins(totalStake)}
              </>
            }
          />
          <PanelHeader
            title={translate(language, 'targetSkins')}
            subtitle={
              autoTargetActive
                ? `${activeMult}x (${formatCoins(totalStake * activeMult)})`
                : `${(catalogData?.total ?? 0).toLocaleString('ru-RU')} ${translate(language, 'items')}`
            }
            right={
              <div className="flex items-center gap-1 bg-bs-bg border border-bs-line rounded-xl p-1">
                {[1.5, 2, 3, 5, 10].map((m) => {
                  const active = multiplier === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMultiplier((prev) => (prev === m ? null : m));
                        setPage(1);
                      }}
                      className={`px-3 py-2 lg:px-2.5 lg:py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-bs-accent text-white'
                          : 'text-bs-muted hover:text-bs-text'
                      }`}
                    >
                      {m}x
                    </button>
                  );
                })}
              </div>
            }
          />

          <div className="mt-4">
            <MobileFilters
              activeCount={shopFiltersActive}
              search={
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={translate(language, 'search')}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="ui-input w-full pl-9 pr-3 py-2"
                  />
                </div>
              }
            >
              <div className="flex items-center gap-1.5 ui-input pl-3 pr-1 py-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-bs-accent" />
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as 'price_desc' | 'price_asc');
                    setPage(1);
                  }}
                  className="bg-transparent py-2 pr-1 outline-none cursor-pointer"
                >
                  <option value="price_desc">{translate(language, 'highToLow')}</option>
                  <option value="price_asc">{translate(language, 'lowToHigh')}</option>
                </select>
              </div>

              <select
                value={itemType}
                onChange={(e) => {
                  setItemType(e.target.value);
                  setPage(1);
                }}
                className="ui-input px-2.5 py-2"
              >
                <option value="all">{translate(language, 'allTypes')}</option>
                <option value="skin">{translate(language, 'typeSkins')}</option>
                <option value="sticker">{translate(language, 'typeStickers')}</option>
                <option value="crate">{translate(language, 'typeCrates')}</option>
                <option value="agent">{translate(language, 'typeAgents')}</option>
                <option value="keychain">{translate(language, 'typeKeychains')}</option>
              </select>

              <input
                type="number"
                placeholder={translate(language, 'from')}
                value={priceFrom}
                onChange={(e) => {
                  setPriceFrom(e.target.value);
                  setPage(1);
                }}
                className="ui-input w-20 px-2.5 py-2"
              />
              <input
                type="number"
                placeholder={translate(language, 'to')}
                value={priceTo}
                onChange={(e) => {
                  setPriceTo(e.target.value);
                  setPage(1);
                }}
                className="ui-input w-20 px-2.5 py-2"
              />
            </MobileFilters>
          </div>

          <div className="flex-1 overflow-y-auto mt-4 pr-1">
            {catalogLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <CardSkeletonGrid count={6} />
              </div>
            ) : catalogData && catalogData.items.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-sm text-bs-muted px-6">
                {translate(language, 'noTargetSkin')}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {catalogData?.items.map((item) => {
                  const chance =
                    totalStake > 0
                      ? Math.min(80, (totalStake / item.price_coins) * 95).toFixed(1)
                      : null;
                  return (
                    <ItemCard
                      key={item.id}
                      item={item}
                      selected={targetItem?.id === item.id}
                      onClick={() => {
                        if (isSpinning) return;
                        if (soundEnabled) sfx.select();
                        setTargetItem(item);
                        setSheet(null);
                      }}
                      meta={
                        chance ? (
                          <div className="text-[11px] font-medium text-bs-accent tabular-nums">
                            {chance}% {translate(language, 'chance')}
                          </div>
                        ) : undefined
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>

          {catalogData && catalogData.total > 24 && (
            <div className="pt-3 mt-2 border-t border-bs-line flex items-center justify-between text-xs text-bs-muted">
              <span>
                {catalogData.total.toLocaleString('ru-RU')} {translate(language, 'items')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="ui-input px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  <span className="max-sm:hidden">{translate(language, 'prev')}</span>
                  <span className="sm:hidden">←</span>
                </button>
                <span className="font-medium text-bs-text">{page}</span>
                <button
                  disabled={page * 24 >= catalogData.total}
                  onClick={() => setPage((p) => p + 1)}
                  className="ui-input px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  <span className="max-sm:hidden">{translate(language, 'next')}</span>
                  <span className="sm:hidden">→</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
