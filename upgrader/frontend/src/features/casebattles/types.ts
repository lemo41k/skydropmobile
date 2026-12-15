import type { CaseItemPreview, CatalogItem } from '../../types';

export type BaseMode = 'sum_high' | 'sum_low' | 'last_high' | 'last_low' | 'best_drop' | 'jackpot';
/** 'team_<base>' = the same rules played as 2 vs 2; plain 'team' is a legacy 2v2 Classic battle. */
export type CbMode = BaseMode | `team_${BaseMode}` | 'team';

export interface CbCase {
  slug: string;
  title: string;
  image_url: string;
  price_coins: number;
  color: string;
  color2: string;
  theme: string;
  preview: CaseItemPreview[];
}

export interface CbPlayer {
  slot_index: number;
  user_id: number | null;
  username: string;
  avatar_url: string;
  is_bot: boolean;
  ready: boolean;
  total_value: number;
}

export interface CbDrop {
  round: number;
  slot: number;
  roll: number;
  item: CatalogItem;
  /** falling star: `item` is the upgraded skin, `base_item` is what really dropped (the reel stops on it) */
  star?: boolean;
  base_item?: CatalogItem;
}

export interface CaseBattle {
  id: number;
  creator_id: number;
  mode: CbMode;
  max_players: number;
  status: 'waiting' | 'live' | 'finished' | 'cancelled';
  cases: CbCase[];
  cost_per_player: number;
  server_seed_hash: string;
  server_seed: string | null;
  client_seed: string;
  started_at: number | null;
  ends_at: number | null;
  server_now: number;
  countdown_ms: number;
  round_ms: number;
  final_ms: number;
  players: CbPlayer[];
  drops: CbDrop[];
  winners: number[];
  scores: number[];
  prizes: Record<string, CatalogItem[]>;
  tiebreak: boolean;
}
