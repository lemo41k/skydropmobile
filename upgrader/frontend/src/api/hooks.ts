import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './client';
import { useAppStore } from '../stores/useAppStore';
import type { CatalogItem, InventoryItem } from '../types';

export interface CatalogResponse {
  total: number;
  page: number;
  limit: number;
  items: CatalogItem[];
}

export interface InventoryResponse {
  items: InventoryItem[];
}

export interface CatalogParams {
  q?: string;
  itemType?: string;
  rarity?: string;
  priceFrom?: string;
  priceTo?: string;
  sort?: string;
  targetPrice?: string;
  page?: number;
  limit?: number;
}

export function useCatalog(params: CatalogParams, enabled = true, key = 'catalog') {
  return useQuery({
    queryKey: [key, params],
    enabled,
    placeholderData: (prev) => prev,
    queryFn: () => {
      const sp = new URLSearchParams({
        sort: params.sort || 'price_desc',
        page: String(params.page || 1),
        limit: String(params.limit || 24),
      });
      if (params.q?.trim()) sp.set('q', params.q.trim());
      if (params.itemType && params.itemType !== 'all') sp.set('item_type', params.itemType);
      if (params.rarity && params.rarity !== 'all') sp.set('rarity', params.rarity);
      if (params.priceFrom) sp.set('price_from', params.priceFrom);
      if (params.priceTo) sp.set('price_to', params.priceTo);
      if (params.targetPrice) sp.set('target_price', params.targetPrice);
      return apiFetch<CatalogResponse>(`/catalog/items?${sp.toString()}`);
    },
  });
}

export function useInventory() {
  const user = useAppStore((s) => s.user);
  return useQuery({
    queryKey: ['inventory', user?.id],
    queryFn: () => apiFetch<InventoryResponse>('/inventory'),
    enabled: !!user,
  });
}

/** Buy a catalog item with balance; inserts into inventory cache instantly. */
export function useBuyItem() {
  const queryClient = useQueryClient();
  const { user, updateBalance } = useAppStore();
  const [buyingId, setBuyingId] = useState<number | null>(null);

  const buy = async (itemId: number): Promise<number | null> => {
    if (!user) throw new Error('Please sign in first');
    setBuyingId(itemId);
    try {
      const res = await apiFetch<{ inventory_id: number; balance: number; item: CatalogItem }>(
        `/inventory/buy/${itemId}`,
        { method: 'POST' }
      );
      updateBalance(res.balance);
      queryClient.setQueryData<InventoryResponse>(['inventory', user.id], (old) => ({
        items: [
          { inventory_id: res.inventory_id, acquired_price: res.item.price_coins, source: 'shop', item: res.item },
          ...(old?.items ?? []),
        ],
      }));
      return res.inventory_id;
    } finally {
      setBuyingId(null);
    }
  };

  return { buy, buyingId };
}

/** Sell an inventory item for balance; removes from cache instantly. */
export function useSellItem() {
  const queryClient = useQueryClient();
  const { user, updateBalance } = useAppStore();
  const [sellingId, setSellingId] = useState<number | null>(null);

  const sell = async (inventoryId: number) => {
    if (!user) return;
    setSellingId(inventoryId);
    try {
      const res = await apiFetch<{ balance: number }>(`/inventory/${inventoryId}/sell`, { method: 'POST' });
      updateBalance(res.balance);
      queryClient.setQueryData<InventoryResponse>(['inventory', user.id], (old) => ({
        items: (old?.items ?? []).filter((it) => it.inventory_id !== inventoryId),
      }));
    } finally {
      setSellingId(null);
    }
  };

  return { sell, sellingId };
}

/** Sell many inventory items at once; removes them from the cache. */
export function useSellMany() {
  const queryClient = useQueryClient();
  const { user, updateBalance } = useAppStore();
  const [selling, setSelling] = useState(false);

  const sellMany = async (ids: number[]): Promise<boolean> => {
    if (!user || ids.length === 0) return false;
    setSelling(true);
    try {
      const res = await apiFetch<{ sold_ids: number[]; balance: number }>('/inventory/sell-many', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
      updateBalance(res.balance);
      const sold = new Set(res.sold_ids);
      queryClient.setQueryData<InventoryResponse>(['inventory', user.id], (old) => ({
        items: (old?.items ?? []).filter((it) => !sold.has(it.inventory_id)),
      }));
      return true;
    } finally {
      setSelling(false);
    }
  };

  return { sellMany, selling };
}
