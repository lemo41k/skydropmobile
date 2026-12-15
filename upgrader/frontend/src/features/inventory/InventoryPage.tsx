import { useState } from 'react';
import { SnowLoader } from '../../components/SnowLoader';
import { ArrowUpDown, Backpack, CheckSquare, Search, ShoppingBag, X } from 'lucide-react';
import { formatCoins } from '../../api/client';
import { useInventory, useSellItem, useSellMany } from '../../api/hooks';
import { Coin } from '../../components/Coin';
import { ItemCard } from '../../components/ItemCard';
import { EmptyState, MobileFilters, PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { RARITY_OPTIONS } from '../../lib/items';
import { useAppStore } from '../../stores/useAppStore';

export function InventoryPage() {
  const { user, language, setActiveTab } = useAppStore();
  const { data, isLoading } = useInventory();
  const { sell, sellingId } = useSellItem();
  const { sellMany, selling } = useSellMany();

  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState('all');
  const [sort, setSort] = useState<'price_desc' | 'price_asc'>('price_desc');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sellError, setSellError] = useState('');

  const items = data?.items ?? [];
  const totalValue = items.reduce((s, it) => s + it.item.price_coins, 0);

  const filtered = items
    .filter((inv) => {
      const q = search.trim().toLowerCase();
      if (q && !inv.item.market_hash_name.toLowerCase().includes(q)) return false;
      if (rarity !== 'all' && inv.item.rarity_name !== rarity) return false;
      return true;
    })
    .sort((a, b) =>
      sort === 'price_desc'
        ? b.item.price_coins - a.item.price_coins
        : a.item.price_coins - b.item.price_coins
    );

  // only count what is still in the inventory and visible under the current filters
  const selectedItems = filtered.filter((inv) => selected.has(inv.inventory_id));
  const selectedValue = selectedItems.reduce((sum, inv) => sum + inv.item.price_coins, 0);
  const allSelected = filtered.length > 0 && selectedItems.length === filtered.length;

  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
    setSellError('');
  };
  const toggleOne = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(filtered.map((inv) => inv.inventory_id)));
  const sellSelected = async () => {
    if (selectedItems.length === 0 || selling) return;
    const ok = window.confirm(
      `${translate(language, 'invSellConfirm')} ${selectedItems.length} · ${formatCoins(selectedValue)}`
    );
    if (!ok) return;
    setSellError('');
    try {
      if (await sellMany(selectedItems.map((inv) => inv.inventory_id))) exitSelect();
    } catch (e) {
      setSellError(e instanceof Error ? e.message : 'Error');
    }
  };

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5 space-y-3 sm:space-y-4">
        <PanelHeader
          title={translate(language, 'inventory')}
          subtitle={translate(language, 'invSub')}
          right={
            <div className="flex items-center gap-3">
              <div className="px-3 sm:px-3.5 py-2 rounded-xl border border-bs-line bg-bs-bg flex items-center gap-2 text-xs">
                <span className="text-bs-muted max-sm:hidden">{translate(language, 'totalValue')}</span>
                <Coin className="w-3.5 h-3.5" />
                <span className="font-semibold text-bs-text tabular-nums">
                  {formatCoins(totalValue)}
                </span>
              </div>
              <button
                onClick={() => setActiveTab('market')}
                className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{translate(language, 'market')}</span>
              </button>
            </div>
          }
        />

        <MobileFilters
          activeCount={(rarity !== 'all' ? 1 : 0) + (sort !== 'price_desc' ? 1 : 0)}
          leading={
            user && items.length > 0 ? (
              <button
                onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
                className={`ui-input px-3 py-2 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${selectMode ? 'text-bs-accent' : ''}`}
              >
                {selectMode ? <X className="w-3.5 h-3.5" /> : <CheckSquare className="w-3.5 h-3.5 text-bs-accent" />}
                <span>{translate(language, selectMode ? 'invCancelSelect' : 'invSelect')}</span>
              </button>
            ) : undefined
          }
          search={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={translate(language, 'searchSkins')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ui-input w-full pl-9 pr-3 py-2"
              />
            </div>
          }
        >
          <button
            onClick={() => setSort((s) => (s === 'price_desc' ? 'price_asc' : 'price_desc'))}
            className="ui-input px-3 py-2 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-bs-accent" />
            <span>
              {sort === 'price_desc'
                ? translate(language, 'highestFirst')
                : translate(language, 'lowestFirst')}
            </span>
          </button>

          <select
            value={rarity}
            onChange={(e) => setRarity(e.target.value)}
            className="ui-input px-3 py-2"
          >
            <option value="all">{translate(language, 'allRarities')}</option>
            {RARITY_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </MobileFilters>
      </div>

      {selectMode && (
        <div className="ui-surface p-3 sm:p-4 flex flex-wrap items-center gap-x-3 gap-y-2 max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:z-40 max-md:shadow-[0_12px_40px_rgba(0,0,0,0.7)]">
          <button onClick={toggleAll} className="ui-input px-3 py-2 flex items-center gap-1.5 cursor-pointer">
            <CheckSquare className="w-3.5 h-3.5 text-bs-accent" />
            <span>
              {translate(language, allSelected ? 'invDeselectAll' : 'invSelectAll')} ({filtered.length})
            </span>
          </button>
          <div className="text-xs text-bs-muted flex items-center gap-1.5">
            <span>{translate(language, 'invSelected')}:</span>
            <span className="font-semibold text-bs-text tabular-nums">{selectedItems.length}</span>
            <Coin className="w-3.5 h-3.5" />
            <span className="font-semibold text-bs-text tabular-nums">{formatCoins(selectedValue)}</span>
          </div>
          <button
            onClick={sellSelected}
            disabled={selectedItems.length === 0 || selling}
            className="ml-auto max-sm:h-11 px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {selling ? '…' : `${translate(language, 'invSellSelected')} (${selectedItems.length})`}
          </button>
          {sellError && <div className="w-full text-[12px] text-bs-fail">{sellError}</div>}
        </div>
      )}

      {selectMode && <div className="h-24 md:hidden" aria-hidden />}
      <div className="ui-surface p-3 sm:p-5 min-h-[420px] flex flex-col">
        {!user ? (
          <EmptyState
            icon={<Backpack className="w-5 h-5" />}
            title="Sign in to view inventory"
            hint="Your CS2 skins will appear here"
          />
        ) : isLoading ? (
          <SnowLoader />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Backpack className="w-5 h-5" />}
            title={items.length === 0 ? translate(language, 'invEmpty') : 'No matching skins'}
            hint={translate(language, 'invEmptyHint')}
            action={
              <button
                onClick={() => setActiveTab('market')}
                className="px-4 py-2 rounded-xl bg-bs-accent text-white text-xs font-semibold cursor-pointer"
              >
                {translate(language, 'openMarket')}
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
            {filtered.map((inv) => (
              <ItemCard
                key={inv.inventory_id}
                item={inv.item}
                selected={selectMode && selected.has(inv.inventory_id)}
                onClick={() => (selectMode ? toggleOne(inv.inventory_id) : setActiveTab('upgrade'))}
                action={
                  selectMode
                    ? undefined
                    : {
                        label: sellingId === inv.inventory_id ? '…' : translate(language, 'sell'),
                        disabled: sellingId === inv.inventory_id,
                        onClick: () => sell(inv.inventory_id),
                      }
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
