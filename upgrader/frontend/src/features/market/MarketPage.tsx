import { useState } from 'react';
import { ArrowUpDown, Search, Store } from 'lucide-react';
import { displayInputToUsd, formatCoins } from '../../api/client';
import { useBuyItem, useCatalog } from '../../api/hooks';
import { ItemCard } from '../../components/ItemCard';
import { CardSkeletonGrid, MobileFilters, PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { RARITY_OPTIONS } from '../../lib/items';
import { useAppStore } from '../../stores/useAppStore';

export function MarketPage() {
  const { user, language, currency, rates, setActiveTab } = useAppStore();
  const rate = rates[currency] ?? 1;
  const { buy, buyingId } = useBuyItem();

  const [search, setSearch] = useState('');
  const [itemType, setItemType] = useState('all');
  const [rarity, setRarity] = useState('all');
  const [priceFrom, setPriceFrom] = useState('');
  const [priceTo, setPriceTo] = useState('');
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [sort, setSort] = useState<'price_desc' | 'price_asc'>('price_desc');
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);

  const effectiveToDisplay =
    affordableOnly && user ? String(Math.floor(user.balance * rate)) : priceTo;
  const effectiveToUsd =
    affordableOnly && user
      ? String(Math.floor(user.balance * 100) / 100)
      : displayInputToUsd(priceTo, rate);

  const { data, isLoading } = useCatalog(
    {
      q: search,
      itemType,
      rarity,
      priceFrom: displayInputToUsd(priceFrom, rate),
      priceTo: effectiveToUsd,
      sort,
      page,
      limit: 30,
    },
    true,
    'market-catalog'
  );

  const handleBuy = async (itemId: number, name: string) => {
    try {
      await buy(itemId);
      setToast(`Added ${name} to your inventory`);
      window.setTimeout(() => setToast(null), 3000);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Purchase failed');
    }
  };

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-4 sm:p-5 space-y-3 sm:space-y-4">
        <PanelHeader
          title={translate(language, 'market')}
          subtitle={`${(data?.total ?? 0).toLocaleString('ru-RU')} ${translate(language, 'marketSub')}`}
          right={
            <div className="flex items-center gap-2">
              {user && (
                <button
                  onClick={() => {
                    setAffordableOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    affordableOnly
                      ? 'border-bs-accent/50 bg-bs-accent/10 text-bs-accent'
                      : 'border-bs-line bg-bs-bg text-bs-muted hover:text-bs-text'
                  }`}
                >
                  {translate(language, 'affordable')} ({formatCoins(user.balance)})
                </button>
              )}
              <button
                onClick={() => setActiveTab('inventory')}
                className="max-sm:hidden px-3.5 py-2 rounded-xl border border-bs-line bg-bs-bg text-xs font-medium text-bs-text hover:border-bs-line-strong flex items-center gap-1.5 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-bs-accent" />
                <span>{translate(language, 'inventory')}</span>
              </button>
            </div>
          }
        />

        <MobileFilters
          activeCount={
            (itemType !== 'all' ? 1 : 0) +
            (rarity !== 'all' ? 1 : 0) +
            (priceFrom ? 1 : 0) +
            (priceTo ? 1 : 0) +
            (sort !== 'price_desc' ? 1 : 0)
          }
          search={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={translate(language, 'searchSkins')}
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
          <button
            onClick={() => setSort((s) => (s === 'price_desc' ? 'price_asc' : 'price_desc'))}
            className="ui-input px-3 py-2 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-bs-accent" />
            <span>
              {sort === 'price_desc'
                ? translate(language, 'highToLow')
                : translate(language, 'lowToHigh')}
            </span>
          </button>

          <select
            value={itemType}
            onChange={(e) => {
              setItemType(e.target.value);
              setPage(1);
            }}
            className="ui-input px-3 py-2"
          >
            <option value="all">{translate(language, 'allTypes')}</option>
            <option value="skin">{translate(language, 'typeSkins')}</option>
            <option value="sticker">{translate(language, 'typeStickers')}</option>
            <option value="crate">{translate(language, 'typeCrates')}</option>
            <option value="agent">{translate(language, 'typeAgents')}</option>
            <option value="keychain">{translate(language, 'typeKeychains')}</option>
          </select>

          <select
            value={rarity}
            onChange={(e) => {
              setRarity(e.target.value);
              setPage(1);
            }}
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
            value={priceFrom}
            onChange={(e) => {
              setPriceFrom(e.target.value);
              setPage(1);
            }}
            className="ui-input w-24 px-3 py-2"
          />
          <input
            type="number"
            placeholder={translate(language, 'to')}
            disabled={affordableOnly}
            value={affordableOnly ? effectiveToDisplay : priceTo}
            onChange={(e) => {
              setPriceTo(e.target.value);
              setPage(1);
            }}
            className="ui-input w-24 px-3 py-2 disabled:opacity-50"
          />
        </MobileFilters>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl border border-bs-accent/30 bg-bs-accent/10 text-xs font-medium text-bs-accent animate-fade-up">
          {toast}
        </div>
      )}

      <div className="ui-surface p-3 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {isLoading ? (
            <CardSkeletonGrid count={12} />
          ) : (
            data?.items.map((item) => {
              const canAfford = !!user && user.balance >= item.price_coins;
              return (
                <ItemCard
                  key={item.id}
                  item={item}
                  action={{
                    label: buyingId === item.id ? '…' : translate(language, 'buy'),
                    variant: 'primary',
                    disabled: !canAfford || buyingId === item.id,
                    onClick: () => handleBuy(item.id, item.name),
                  }}
                />
              );
            })
          )}
        </div>

        {data && data.total > 30 && (
          <div className="pt-3 border-t border-bs-line flex items-center justify-between text-xs text-bs-muted">
            <span>
              {translate(language, 'page')} {page}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="ui-input px-3 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                {translate(language, 'prev')}
              </button>
              <button
                disabled={page * 30 >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="ui-input px-3 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                {translate(language, 'next')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
