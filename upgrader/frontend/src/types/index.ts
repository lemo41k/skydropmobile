export type TabKey = 'cases' | 'upgrade' | 'battle' | 'inventory' | 'market' | 'vip' | 'ops';

export interface CatalogItem {
  id: number;
  market_hash_name: string;
  name: string;
  item_type: string;
  category: string | null;
  wear: string | null;
  rarity_name: string | null;
  rarity_color: string;
  stattrak: boolean;
  souvenir: boolean;
  image_url: string;
  price_usd: number;
  price_coins: number;
}

export interface InventoryItem {
  inventory_id: number;
  acquired_price: number;
  source: string;
  item: CatalogItem;
}

export interface UserProfile {
  id: number;
  steam_id: string;
  username: string;
  avatar_url: string;
  trade_url: string | null;
  balance: number;
  xp: number;
  rakeback_claimable: number;
  pending_deposit_bonus_pct?: number;
  referral_code?: string | null;
  server_seed_hash: string | null;
  is_admin?: boolean;
}

export interface LiveDrop {
  id: string;
  /** не приходит с сервера: ники в ленте выигрышей скрыты */
  username?: string;
  mode: 'upgrade' | 'pack' | 'battle';
  item: CatalogItem;
  ts?: number;
}

export interface BattleParticipant {
  slot_index: number;
  user_id: number | null;
  username: string;
  avatar_url: string;
  is_bot: boolean;
  roll_score: number | null;
}

export interface Battle {
  id: number;
  creator_id: number;
  max_players: number;
  status: 'waiting' | 'live' | 'cancelled';
  entry_price: number;
  total_pot: number;
  pot_items: Array<{
    id: number;
    name: string;
    image_url: string;
    rarity_color: string;
    price_coins: number;
  }>;
  winner_slot: number | null;
  winner_user_id: number | null;
  is_private: boolean;
  participants: BattleParticipant[];
}

export interface CaseItemPreview {
  image_url: string;
  name: string;
  rarity_color: string;
}

export interface CaseSummary {
  id: number;
  slug: string;
  title: string;
  category: string;
  image_url: string;
  price_coins: number;
  items_count: number;
  color: string;
  color2: string;
  theme: string;
  badge: string | null;
  skins: string[];
  rtp: number;
  profit_chance: number;
  max_price: number;
  min_price: number;
  top_item: {
    name: string;
    image_url: string;
    rarity_color: string;
    price_coins: number;
  } | null;
  preview: CaseItemPreview[];
}

export interface CaseDetail extends CaseSummary {
  items: Array<{ drop_chance: number; item: CatalogItem }>;
}

export interface CaseOpenResult {
  inventory_id: number;
  roll: number;
  nonce: number;
  item: CatalogItem;
  star?: boolean; // "falling star": the dropped skin was upgraded (~x2)
  base_item?: CatalogItem | null; // the skin that really dropped, before the star upgraded it
}
