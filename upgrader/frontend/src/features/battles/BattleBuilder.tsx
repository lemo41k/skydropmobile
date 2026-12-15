import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpDown, ArrowLeft, Backpack, Search, ShoppingBag, Swords, Users, X } from 'lucide-react';
import { apiFetch, displayInputToUsd, formatCoins } from '../../api/client';
import { useBuyItem, useCatalog, useInventory } from '../../api/hooks';
import { Coin } from '../../components/Coin';
import { ItemCard } from '../../components/ItemCard';
import { SkinImage } from '../../components/SkinImage';
import { CardSkeletonGrid, EmptyState, PanelHeader, SheetBar } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { L, isDesktopNow } from '../../lib/mobile';
import { RARITY_OPTIONS, rarityColor, splitItemName, wearLabel } from '../../lib/items';
import { useAppStore } from '../../stores/useAppStore';
import type { Battle } from '../../types';

interface BattleBuilderProps {
  onBack: () => void;
  onCreated: (battle: Battle) => void;
}

export function BattleBuilder({ onBack, onCreated }: BattleBuilderProps) {
  const queryClient = useQueryClient();
  const { user, language, currency, rates, updateBalance } = useAppStore();
  const rate = rates[currency] ?? 1;

  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [selectedInvIds, setSelectedInvIds] = useState<number[]>([]);
  const [balanceStakeDisplay, setBalanceStakeDisplay] = useState<number>(0);
  const [leftTab, setLeftTab] = useState<'inv' | 'shop'>('inv');
  const [invSearch, setInvSearch] = useState('');
  const [invRarity, setInvRarity] = useState('All');
  const [shopSearch, setShopSearch] = useState('');
  const [shopRarity, setShopRarity] = useState('all');
  const [shopPriceFrom, setShopPriceFrom] = useState('');
  const [shopPriceTo, setShopPriceTo] = useState('');
  const [shopSort, setShopSort] = useState<'price_desc' | 'price_asc'>('price_desc');
  const [submitting, setSubmitting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false); // phones: skin picker is a full-screen sheet

  const { data: invData, isLoading: invLoading } = useInventory();
  const { data: shopData, isLoading: shopLoading } = useCatalog(
    {
      q: shopSearch,
      rarity: shopRarity,
      priceFrom: displayInputToUsd(shopPriceFrom, rate),
      priceTo: displayInputToUsd(shopPriceTo, rate),
      sort: shopSort,
      limit: 24,
    },
    leftTab === 'shop',
    'battle-shop'
  );
  const { buy, buyingId } = useBuyItem();

  const inventoryItems = invData?.items ?? [];
  const selectedInvItems = inventoryItems.filter((i) =>
    selectedInvIds.includes(i.inventory_id)
  );
  const itemsStakeUsd = selectedInvItems.reduce((sum, i) => sum + i.item.price_coins, 0);

  const userBalanceDisplay = (user?.balance ?? 0) * rate;
  const maxBalanceDisplay = Math.max(0, Math.floor(userBalanceDisplay * 100) / 100);
  const clampedBalanceDisplay = Math.min(Math.max(0, balanceStakeDisplay), maxBalanceDisplay);
  const balanceStakeUsd = clampedBalanceDisplay / rate;

  // If skins are selected, entry_price is itemsStakeUsd (backend takes skins);
  // if no skins are selected, entry_price is balanceStakeUsd.
  const totalEntryUsd = selectedInvIds.length > 0 ? itemsStakeUsd : balanceStakeUsd;
  const canCreate = Boolean(user) && totalEntryUsd > 0 && !submitting;

  const toggleInvItem = (invId: number) => {
    setSelectedInvIds((prev) =>
      prev.includes(invId) ? prev.filter((id) => id !== invId) : [...prev, invId]
    );
  };

  const handleCreate = async () => {
    if (!user || !canCreate) return;
    setSubmitting(true);
    try {
      const usdAmount = Math.round(totalEntryUsd * 100) / 100;
      const res = await apiFetch<{ battle: Battle; new_balance: number }>('/battles', {
        method: 'POST',
        body: JSON.stringify({
          max_players: maxPlayers,
          entry_price: usdAmount,
          inventory_item_ids: selectedInvIds,
        }),
      });
      updateBalance(res.new_balance);
      queryClient.invalidateQueries({ queryKey: ['battles'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      onCreated(res.battle);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredInv = inventoryItems.filter((i) => {
    const matchSearch =
      !invSearch || i.item.name.toLowerCase().includes(invSearch.toLowerCase());
    const matchRarity =
      invRarity === 'All' || i.item.rarity_name === invRarity;
    return matchSearch && matchRarity;
  });

  const primarySource = selectedInvItems[0]?.item ?? null;
  const sourceName = primarySource ? splitItemName(primarySource.name) : null;

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="ui-input px-3.5 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{translate(language, 'back')}</span>
          </button>
          <div>
            <h1 className="text-lg font-semibold text-bs-text tracking-tight">
              {translate(language, 'createBattle')}
            </h1>
            <p className="max-sm:hidden text-xs text-bs-muted mt-0.5">
              {translate(language, 'selectSkinHint')}
            </p>
          </div>
        </div>
      </div>

      {/* Central Stage — mirrors UpgradePage */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-stretch">
        {/* Left Card: Your Stake (Skins or Balance) */}
        <div
          onClick={() => {
            if (!isDesktopNow()) setPickerOpen(true);
          }}
          className="lg:col-span-5 ui-card p-4 sm:p-5 lg:min-h-[340px] flex flex-col justify-between gap-3 max-lg:cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-bs-muted">
              {translate(language, 'yourItem')}
            </span>
            {selectedInvItems.length > 0 && (
              <button
                type="button"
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
              className="flex-1 flex flex-col items-center justify-center py-2 sm:py-4 cursor-pointer group"
            >
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute w-40 h-20 rounded-full blur-3xl opacity-20 group-hover:opacity-35 transition-opacity pointer-events-none"
                  style={{ background: rarityColor(primarySource) }}
                />
                <SkinImage
                  src={primarySource.image_url}
                  alt={primarySource.name}
                  className="relative w-40 h-24 sm:w-56 sm:h-36 drop-shadow-[0_16px_26px_rgba(0,0,0,0.55)] group-hover:scale-[1.04] transition-transform duration-300"
                />
              </div>
              <div className="text-xs text-bs-muted mt-2">
                {sourceName.weapon || primarySource.category}
              </div>
              <div className="text-[15px] font-semibold text-bs-text text-center line-clamp-1 mt-0.5">
                {sourceName.skin}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-bs-text tabular-nums">
                  <Coin className="w-3.5 h-3.5" />
                  {formatCoins(primarySource.price_coins)}
                </span>
                {primarySource.wear && (
                  <span className="px-2 py-0.5 rounded-md bg-bs-bg border border-bs-line text-[11px] font-medium text-bs-muted">
                    {wearLabel(primarySource.wear)}
                  </span>
                )}
              </div>
            </div>
          ) : selectedInvItems.length > 1 ? (
            <div className="flex-1 flex flex-col justify-center py-3">
              <div className="grid grid-cols-3 gap-2 max-h-[168px] overflow-y-auto">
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
                {selectedInvItems.length} {translate(language, 'items')} ·{' '}
                <span className="text-bs-text font-semibold">{formatCoins(itemsStakeUsd)}</span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-2 sm:py-6">
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl border border-bs-line bg-bs-bg/60 flex items-center justify-center text-bs-dim mb-3">
                <Backpack className="w-7 h-7" />
              </div>
              <div className="text-sm font-medium text-bs-text">
                {translate(language, 'selectSkin')}
              </div>
              <div className="max-sm:hidden text-xs text-bs-muted mt-1 max-w-[240px]">
                {translate(language, 'selectSkinHint')}
              </div>
              <div className="lg:hidden text-[11px] text-bs-accent mt-1">{L(language, 'Нажми, чтобы выбрать скины', 'Tap to choose skins')}</div>
            </div>
          )}

          {/* Balance Stake Fallback when no skins selected */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-xl border border-bs-line bg-bs-bg/60 p-3 space-y-2 ${
              selectedInvIds.length > 0 ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-bs-muted font-medium">
                {translate(language, 'entryPrice')} ({currency})
              </span>
              {user && maxBalanceDisplay > 0 && (
                <button
                  type="button"
                  onClick={() => setBalanceStakeDisplay(maxBalanceDisplay)}
                  className="font-semibold text-bs-accent hover:text-bs-accent-hi cursor-pointer"
                >
                  {translate(language, 'max')} ({formatCoins(user.balance)})
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <Coin className="w-4 h-4 shrink-0" />
              <input
                type="number"
                min={0}
                max={maxBalanceDisplay}
                step="0.5"
                value={clampedBalanceDisplay || ''}
                placeholder="0.00"
                disabled={!user || selectedInvIds.length > 0}
                onChange={(e) => setBalanceStakeDisplay(Number(e.target.value) || 0)}
                className="ui-input w-full px-3 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Center Card: Battle Controls */}
        <div className="lg:col-span-3 ui-card p-4 sm:p-5 flex flex-col items-center justify-center gap-3 sm:gap-5 text-center">
          <div className="max-lg:hidden w-14 h-14 rounded-2xl bg-bs-accent/15 border border-bs-accent/30 flex items-center justify-center text-bs-accent">
            <Swords className="w-7 h-7" />
          </div>

          <div className="w-full space-y-2">
            <div className="text-xs text-bs-muted flex items-center justify-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>{translate(language, 'players')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setMaxPlayers(count)}
                  className={`py-3 lg:py-2 rounded-xl text-sm lg:text-xs font-semibold border transition-colors cursor-pointer ${
                    maxPlayers === count
                      ? 'bg-bs-accent text-white border-bs-accent'
                      : 'bg-bs-bg text-bs-muted border-bs-line hover:text-bs-text'
                  }`}
                >
                  {count}P
                </button>
              ))}
            </div>
          </div>

          <div className="w-full rounded-xl border border-bs-line bg-bs-bg/60 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-bs-muted">
              <span>{translate(language, 'entry')}</span>
              <span className="font-semibold text-bs-text tabular-nums">
                {formatCoins(totalEntryUsd)}
              </span>
            </div>
            <div className="flex items-center justify-between text-bs-muted">
              <span>{translate(language, 'totalPot')}</span>
              <span className="font-semibold text-bs-accent tabular-nums">
                {formatCoins(totalEntryUsd * maxPlayers)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!canCreate}
            onClick={handleCreate}
            className="w-full h-14 lg:h-auto lg:py-3 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:opacity-40 disabled:cursor-not-allowed text-white text-base lg:text-sm font-bold lg:font-semibold transition-colors cursor-pointer"
          >
            {translate(language, 'createBattle')} ({formatCoins(totalEntryUsd)})
          </button>
        </div>

        {/* Right Card: Battle Slots Preview */}
        <div className="max-lg:hidden lg:col-span-4 ui-card p-4 sm:p-5 lg:min-h-[340px] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-bs-muted">
              {translate(language, 'players')} ({maxPlayers})
            </span>
            <span className="text-[11px] text-bs-accent font-medium">
              {translate(language, 'lowestRollWins')}
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-center gap-2.5 py-3">
            {Array.from({ length: maxPlayers }, (_, idx) => {
              const isYou = idx === 0;
              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 flex items-center justify-between ${
                    isYou
                      ? 'border-bs-accent/40 bg-bs-accent/5'
                      : 'border-bs-line bg-bs-bg/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {isYou && user ? (
                      <img
                        src={user.avatar_url}
                        alt={user.username}
                        className="w-8 h-8 rounded-full border border-bs-accent/50 object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full border border-dashed border-bs-line flex items-center justify-center text-xs text-bs-dim">
                        ?
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-medium text-bs-text">
                        {isYou ? user?.username ?? translate(language, 'player') : translate(language, 'waitingPlayer')}
                      </div>
                      <div className="text-[10px] text-bs-dim">
                        {translate(language, 'player')} {idx + 1}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-semibold tabular-nums text-bs-text flex items-center gap-1">
                    <Coin className="w-3 h-3" />
                    <span>{formatCoins(totalEntryUsd)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-bs-line bg-bs-bg/60 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-bs-muted">{translate(language, 'totalPot')}</span>
            <span className="font-semibold text-bs-accent tabular-nums flex items-center gap-1.5">
              <Coin className="w-3.5 h-3.5" />
              {formatCoins(totalEntryUsd * maxPlayers)}
            </span>
          </div>
        </div>
      </section>

      {/* Bottom Inventory / Buy Skins Panel — mirrors UpgradePage */}
      <section
        className={`ui-surface p-3 sm:p-5 flex flex-col min-h-[420px] ${
          pickerOpen
            ? 'max-lg:fixed max-lg:inset-0 max-lg:z-[60] max-lg:rounded-none! max-lg:border-0! max-lg:min-h-0 max-lg:pt-[calc(0.75rem+env(safe-area-inset-top))] max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
            : 'max-lg:hidden'
        }`}
      >
        <SheetBar
          onClose={() => setPickerOpen(false)}
          right={
            <>
              <Coin className="w-3.5 h-3.5" />
              {formatCoins(itemsStakeUsd)}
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
              <div className="relative flex-1 min-w-[180px]">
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
                value={invRarity}
                onChange={(e) => setInvRarity(e.target.value)}
                className="ui-input px-3 py-2"
              >
                {RARITY_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={translate(language, 'search')}
                  value={shopSearch}
                  onChange={(e) => setShopSearch(e.target.value)}
                  className="ui-input w-full pl-9 pr-3 py-2"
                />
              </div>
              <select
                value={shopRarity}
                onChange={(e) => setShopRarity(e.target.value)}
                className="ui-input px-3 py-2"
              >
                <option value="all">{translate(language, 'allRarities')}</option>
                {RARITY_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder={translate(language, 'from')}
                value={shopPriceFrom}
                onChange={(e) => setShopPriceFrom(e.target.value)}
                className="ui-input w-24 px-2.5 py-2"
              />
              <input
                type="number"
                placeholder={
                  user ? String(Math.floor(user.balance * rate)) : translate(language, 'to')
                }
                value={shopPriceTo}
                onChange={(e) => setShopPriceTo(e.target.value)}
                className="ui-input w-24 px-2.5 py-2"
              />
              <button
                type="button"
                onClick={() =>
                  setShopSort((s) => (s === 'price_desc' ? 'price_asc' : 'price_desc'))
                }
                className="ui-input px-3 py-2 flex items-center gap-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>
                  {shopSort === 'price_desc'
                    ? translate(language, 'highLow')
                    : translate(language, 'lowHigh')}
                </span>
              </button>
            </>
          )}
        </div>

        <div className="mt-4 flex-1">
          {leftTab === 'inv' ? (
            invLoading ? (
              <CardSkeletonGrid count={6} />
            ) : filteredInv.length === 0 ? (
              <EmptyState
                icon={<Backpack className="w-6 h-6" />}
                title={translate(language, 'noItems')}
                hint={translate(language, 'selectSkinHint')}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {filteredInv.map((inv) => (
                  <ItemCard
                    key={inv.inventory_id}
                    item={inv.item}
                    selected={selectedInvIds.includes(inv.inventory_id)}
                    onClick={() => toggleInvItem(inv.inventory_id)}
                  />
                ))}
              </div>
            )
          ) : shopLoading ? (
            <CardSkeletonGrid count={6} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {(shopData?.items ?? []).map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  onClick={async () => {
                    if (buyingId === item.id) return;
                    try {
                      await buy(item.id);
                      setLeftTab('inv');
                    } catch (e) {
                      alert(e instanceof Error ? e.message : 'Error');
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen(false)}
          className="lg:hidden mt-3 h-12 shrink-0 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-[15px] font-bold cursor-pointer"
        >
          {selectedInvItems.length > 0
            ? `${L(language, 'Готово', 'Done')} · ${selectedInvItems.length}`
            : L(language, 'Готово', 'Done')}
        </button>
      </section>
    </div>
  );
}
