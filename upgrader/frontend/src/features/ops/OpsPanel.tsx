import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Gift,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { PanelHeader } from '../../components/ui';

const OPS = '/ops-7f3a';

type SubTab =
  | 'overview'
  | 'settings'
  | 'items'
  | 'users'
  | 'battles'
  | 'promos'
  | 'transactions'
  | 'logs';

interface OpsStats {
  online: number;
  users_count: number;
  upgrades_count: number;
  battles_count: number;
  battle_volume: number;
  total_wagered: number;
  total_payout: number;
  ggr: number;
  actual_rtp: number;
  cases_opened: number;
  cases_wagered: number;
  cases_payout: number;
  cases_ggr: number;
  star_drops: number;
  case_battles_started: number;
  case_battles_waiting: number;
  case_battle_volume: number;
  case_battle_payout: number;
  case_battle_ggr: number;
  recent_wins: Array<{
    id: number;
    user_id: number;
    stake: number;
    chance: number;
    target_name: string;
    target_price: number;
    created_at: string;
  }>;
}

interface OpsSettings {
  house_edge: number;
  min_chance: number;
  max_chance: number;
  rakeback_percent: number;
  referral_percent: number;
  referral_signup_bonus: number;
  live_feed_enabled: boolean;
  live_feed_interval: number;
  live_feed_visible: boolean;
  live_feed_rows: number;
  live_feed_show_real: boolean;
  live_feed_real_min_price: number;
  live_feed_min_price: number;
  live_feed_big_min_price: number;
  live_feed_big_share: number;
  online_visible: boolean;
  online_base: number;
  online_jitter: number;
  sim_battles_enabled: boolean;
  sim_battles_min_open: number;
  sim_battles_min_price: number;
  sim_battles_max_price: number;
  sim_battles_resolve_sec: number;
  battles_enabled: boolean;
  case_battles_enabled: boolean;
  cases_enabled: boolean;
  star_drop_chance: number;
  battle_star_chance: number;
  maintenance_mode: boolean;
  announcement_text: string;
}

interface OpsCaseBattle {
  id: number;
  mode: string;
  status: string;
  max_players: number;
  cases: string[];
  cost_per_player: number;
  players: Array<{ slot: number; user_id: number | null; username: string; is_bot: boolean; total_value: number }>;
  winners: number[];
  prizes_value: Record<string, number>;
  tiebreak: boolean;
  star_drops: number;
  server_seed_hash: string;
  server_seed: string | null;
  client_seed: string;
  created_at: string | null;
}

interface OpsUserRow {
  id: number;
  steam_id: string;
  username: string;
  avatar_url: string;
  balance: number;
  xp: number;
  role: string;
  is_banned: boolean;
  trade_url?: string | null;
}

interface UserDetails {
  user: OpsUserRow & {
    referral_code?: string | null;
    referral_earnings: number;
    referrals_count: number;
    pending_deposit_bonus_pct: number;
  };
  inventory: Array<{
    inventory_id: number;
    item_id: number;
    name: string;
    price_coins: number;
    image_url: string;
    source: string;
  }>;
  upgrades: Array<{
    id: number;
    target_name: string;
    target_price: number;
    stake: number;
    chance: number;
    is_win: boolean;
    created_at: string;
  }>;
  transactions: Array<{
    id: number;
    tx_type: string;
    amount: number;
    balance_after: number;
    reference_id: string | null;
    created_at: string;
  }>;
}

export function OpsPanel() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SubTab>('overview');
  const [statsDays, setStatsDays] = useState<number>(0);

  // Settings form state
  const [draftSettings, setDraftSettings] = useState<OpsSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Items state
  const [itemSearch, setItemSearch] = useState('');
  const [itemFilter, setItemFilter] = useState<'all' | 'disabled' | 'locked'>('all');
  const [itemPage, setItemPage] = useState(1);
  const [bulkPct, setBulkPct] = useState(0);
  const [syncing, setSyncing] = useState(false);

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [balanceDelta, setBalanceDelta] = useState('');
  const [balanceReason, setBalanceReason] = useState('manual_ops');
  const [giveItemSearch, setGiveItemSearch] = useState('');

  // Promos state
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoType, setNewPromoType] = useState<'deposit_bonus' | 'balance'>('deposit_bonus');
  const [newPromoVal, setNewPromoVal] = useState(20);
  const [newPromoMax, setNewPromoMax] = useState(100);

  // Battles: lookup by number (what a player quotes to support)
  const [battleLookup, setBattleLookup] = useState('');

  // Tx & Logs filters
  const [txFilter, setTxFilter] = useState('all');
  const [logFilter, setLogFilter] = useState('all');

  const [msg, setMsg] = useState<string | null>(null);
  const notify = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 3500);
  };

  // any failed admin request used to be swallowed silently (buttons just "did nothing") - show the reason
  useEffect(() => {
    const onReject = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason;
      if (reason instanceof Error) {
        ev.preventDefault();
        setMsg(`Ошибка: ${reason.message}`);
        window.setTimeout(() => setMsg(null), 5000);
      }
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  }, []);

  const { data: stats } = useQuery({
    queryKey: ['ops-stats', statsDays],
    queryFn: () => apiFetch<OpsStats>(`${OPS}/stats?days=${statsDays}`),
    enabled: tab === 'overview',
    refetchInterval: 10000,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['ops-settings'],
    queryFn: () => apiFetch<OpsSettings>(`${OPS}/settings`),
    enabled: tab === 'settings',
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (settingsData) {
      setDraftSettings(settingsData);
    }
  }, [settingsData]);

  const { data: itemsData } = useQuery({
    queryKey: ['ops-items', itemSearch, itemFilter, itemPage],
    queryFn: () => {
      const sp = new URLSearchParams({ limit: '25', page: String(itemPage) });
      if (itemSearch.trim()) sp.set('q', itemSearch.trim());
      if (itemFilter === 'disabled') sp.set('only_disabled', 'true');
      if (itemFilter === 'locked') sp.set('only_locked', 'true');
      return apiFetch<{
        total: number;
        page: number;
        limit: number;
        items: Array<{
          id: number;
          name: string;
          item_type: string;
          price_coins: number;
          is_active: boolean;
          price_locked: boolean;
          image_url: string;
        }>;
      }>(`${OPS}/items?${sp.toString()}`);
    },
    enabled: tab === 'items',
  });

  const { data: giveItemsData } = useQuery({
    queryKey: ['ops-give-items', giveItemSearch],
    queryFn: () => {
      const sp = new URLSearchParams({ limit: '8' });
      if (giveItemSearch.trim()) sp.set('q', giveItemSearch.trim());
      return apiFetch<{
        items: Array<{ id: number; name: string; price_coins: number; image_url: string }>;
      }>(`${OPS}/items?${sp.toString()}`);
    },
    enabled: selectedUserId !== null && giveItemSearch.trim().length >= 2,
  });

  const { data: usersData } = useQuery({
    queryKey: ['ops-users', userSearch, userPage],
    queryFn: () => {
      const sp = new URLSearchParams({ limit: '25', page: String(userPage) });
      if (userSearch.trim()) sp.set('q', userSearch.trim());
      return apiFetch<{ total: number; page: number; limit: number; users: OpsUserRow[] }>(
        `${OPS}/users?${sp.toString()}`
      );
    },
    enabled: tab === 'users',
  });

  const { data: userDetails } = useQuery({
    queryKey: ['ops-user-details', selectedUserId],
    queryFn: () => apiFetch<UserDetails>(`${OPS}/users/${selectedUserId}/details`),
    enabled: selectedUserId !== null,
  });

  const lookupId = /^\d+$/.test(battleLookup.trim()) ? battleLookup.trim() : '';
  const { data: caseBattlesData } = useQuery({
    queryKey: ['ops-case-battles', lookupId],
    queryFn: () => apiFetch<{ battles: OpsCaseBattle[] }>(`${OPS}/case-battles${lookupId ? `?id=${lookupId}` : ''}`),
    enabled: tab === 'battles',
    refetchInterval: 8000,
  });

  const { data: battlesData } = useQuery({
    queryKey: ['ops-battles', lookupId],
    queryFn: () =>
      apiFetch<{
        battles: Array<{
          id: number;
          status: string;
          max_players: number;
          entry_price: number;
          total_pot: number;
          winner_user_id?: number | null;
          participants: Array<{ username: string; is_bot: boolean; user_id: number | null }>;
          created_at: string | null;
        }>;
      }>(`${OPS}/battles${lookupId ? `?id=${lookupId}` : ''}`),
    enabled: tab === 'battles',
  });

  const { data: promosData } = useQuery({
    queryKey: ['ops-promos'],
    queryFn: () =>
      apiFetch<{
        promos: Array<{
          id: number;
          code: string;
          promo_type: 'balance' | 'deposit_bonus';
          value: number;
          max_uses: number;
          used_count: number;
          is_active: boolean;
        }>;
      }>(`${OPS}/promos`),
    enabled: tab === 'promos',
  });

  const { data: txData } = useQuery({
    queryKey: ['ops-transactions', txFilter],
    queryFn: () =>
      apiFetch<{
        transactions: Array<{
          id: number;
          user_id: number;
          tx_type: string;
          amount: number;
          balance_before: number;
          balance_after: number;
          reference_id: string | null;
          created_at: string;
        }>;
      }>(`${OPS}/transactions?tx_type=${txFilter}`),
    enabled: tab === 'transactions',
  });

  const { data: logsData } = useQuery({
    queryKey: ['ops-logs', logFilter],
    queryFn: () =>
      apiFetch<{
        logs: Array<{
          id: number;
          admin_steam_id: string;
          action: string;
          target: string;
          details: string;
          created_at: string;
        }>;
      }>(`${OPS}/audit-logs?action=${logFilter}`),
    enabled: tab === 'logs',
  });

  const saveAllSettings = async () => {
    if (!draftSettings) return;
    setSavingSettings(true);
    try {
      const saved = await apiFetch<OpsSettings>(`${OPS}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(draftSettings),
      });
      setDraftSettings(saved);
      queryClient.setQueryData(['ops-settings'], saved);
      notify('Все настройки сохранены');
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncPrices = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<{ updated: number }>(`${OPS}/sync-prices`, { method: 'POST' });
      queryClient.invalidateQueries({ queryKey: ['ops-items'] });
      notify(
        res.updated > 0
          ? `Синхронизировано ${res.updated} цен из Skinport`
          : 'Skinport не вернул цены (лимит запросов или нет сети) — попробуйте позже'
      );
    } catch (e) {
      notify(`Ошибка синхронизации: ${e instanceof Error ? e.message : 'неизвестная ошибка'}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleBulkAdjust = async () => {
    if (!bulkPct || !confirm(`Изменить цену всех незалоченных скинов на ${bulkPct}%?`)) return;
    const res = await apiFetch<{ updated: number }>(`${OPS}/items/bulk-adjust`, {
      method: 'POST',
      body: JSON.stringify({ percent: bulkPct, q: itemSearch.trim() || null }),
    });
    queryClient.invalidateQueries({ queryKey: ['ops-items'] });
    notify(`Обновлено ${res.updated} скинов (${bulkPct > 0 ? '+' : ''}${bulkPct}%)`);
    setBulkPct(0);
  };

  const tabsList: Array<{ key: SubTab; label: string }> = [
    { key: 'overview', label: 'Обзор' },
    { key: 'settings', label: 'Настройки' },
    { key: 'items', label: 'Предметы' },
    { key: 'users', label: 'Игроки' },
    { key: 'battles', label: 'Баттлы' },
    { key: 'promos', label: 'Промокоды' },
    { key: 'transactions', label: 'Транзакции' },
    { key: 'logs', label: 'Логи' },
  ];

  const totalItemPages = itemsData ? Math.max(1, Math.ceil(itemsData.total / itemsData.limit)) : 1;
  const totalUserPages = usersData ? Math.max(1, Math.ceil(usersData.total / usersData.limit)) : 1;

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <PanelHeader
          title="Управление проектом"
          subtitle="Экономика, кейсы и звезда, батлы, боты, каталог, игроки и промокоды"
        />
        <div className="flex flex-wrap items-center gap-1 bg-bs-bg border border-bs-line rounded-xl p-1 text-xs font-medium">
          {tabsList.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                tab === t.key
                  ? 'bg-bs-accent text-white font-semibold'
                  : 'text-bs-muted hover:text-bs-text'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-xl border border-bs-accent/30 bg-bs-accent/10 text-xs font-medium text-bs-accent animate-fade-up">
          {msg}
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 bg-bs-bg border border-bs-line rounded-xl p-1 text-xs">
              {[
                { d: 1, label: '24 часа' },
                { d: 7, label: '7 дней' },
                { d: 30, label: '30 дней' },
                { d: 0, label: 'Всё время' },
              ].map((p) => (
                <button
                  key={p.d}
                  onClick={() => setStatsDays(p.d)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    statsDays === p.d
                      ? 'bg-bs-card text-bs-text font-semibold'
                      : 'text-bs-muted hover:text-bs-text'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {stats && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'GGR (Прибыль)', value: formatCoins(stats.ggr), accent: true },
                  { label: 'Оборот Upgrade', value: formatCoins(stats.total_wagered) },
                  { label: 'Оборот Battles', value: formatCoins(stats.battle_volume) },
                  { label: 'Actual RTP', value: `${stats.actual_rtp}%` },
                  { label: 'Игроки / Онлайн', value: `${stats.users_count} / ${stats.online}` },
                  { label: 'Игр (Upg / Btl)', value: `${stats.upgrades_count} / ${stats.battles_count}` },
                ].map((card) => (
                  <div key={card.label} className="ui-card p-4">
                    <div className="text-[11px] text-bs-muted">{card.label}</div>
                    <div
                      className={`text-lg font-semibold mt-1.5 tabular-nums ${
                        card.accent ? 'text-bs-accent' : 'text-bs-text'
                      }`}
                    >
                      {card.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Кейсы: открыто', value: String(stats.cases_opened) },
                  { label: 'Кейсы: оборот', value: formatCoins(stats.cases_wagered) },
                  { label: 'Кейсы: выдано скинами', value: formatCoins(stats.cases_payout) },
                  { label: 'Кейсы: GGR', value: formatCoins(stats.cases_ggr), accent: true },
                  { label: '★ Звёзд выпало', value: String(stats.star_drops) },
                  { label: 'Батлы кейсами (идут / ждут)', value: `${stats.case_battles_started} / ${stats.case_battles_waiting}` },
                  { label: 'Батлы кейсами: оборот', value: formatCoins(stats.case_battle_volume) },
                  { label: 'Батлы кейсами: выдано игрокам', value: formatCoins(stats.case_battle_payout) },
                  { label: 'Батлы кейсами: GGR', value: formatCoins(stats.case_battle_ggr), accent: true },
                ].map((card) => (
                  <div key={card.label} className="ui-card p-4">
                    <div className="text-[11px] text-bs-muted">{card.label}</div>
                    <div
                      className={`text-lg font-semibold mt-1.5 tabular-nums ${
                        'accent' in card && card.accent ? 'text-bs-accent' : 'text-bs-text'
                      }`}
                    >
                      {card.value}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-bs-dim">
                GGR кейсов = потрачено на открытия − стоимость выпавших скинов. GGR батлов кейсами = взносы реальных игроков −
                стоимость призов, выданных реальным игрокам (призы ботов не считаются).
              </div>

              <div className="ui-surface p-5 space-y-3">
                <div className="text-sm font-semibold text-bs-text">Последние выигрыши в Upgrade</div>
                <div className="space-y-2">
                  {stats.recent_wins.map((w) => (
                    <div
                      key={w.id}
                      className="ui-card px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="text-bs-text font-medium">{w.target_name}</span>
                        <span className="text-bs-dim ml-2">
                          User #{w.user_id} · ставка {formatCoins(w.stake)} · {w.chance}%
                        </span>
                      </div>
                      <div className="font-semibold text-bs-accent tabular-nums">
                        {formatCoins(w.target_price)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && !draftSettings && (
        <div className="ui-surface p-5 text-xs text-bs-muted">Загрузка настроек…</div>
      )}
      {tab === 'settings' && draftSettings && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Economy & Referral */}
            <div className="ui-surface p-5 space-y-4">
              <div className="text-sm font-semibold text-bs-text">Экономика и Рефералы</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="text-bs-muted block mb-1.5">House Edge (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={Number((draftSettings.house_edge * 100).toFixed(2))}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        house_edge: Math.max(0, Math.min(35, Number(e.target.value))) / 100,
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1.5">Rakeback (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={Number((draftSettings.rakeback_percent * 100).toFixed(2))}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        rakeback_percent: Math.max(0, Math.min(50, Number(e.target.value))) / 100,
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1.5">Мин. шанс апгрейда (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={draftSettings.min_chance}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, min_chance: Number(e.target.value) })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1.5">Макс. шанс апгрейда (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={draftSettings.max_chance}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, max_chance: Number(e.target.value) })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1.5">Реферальная комиссия (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={Number((draftSettings.referral_percent * 100).toFixed(2))}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        referral_percent: Math.max(0, Math.min(30, Number(e.target.value))) / 100,
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1.5">Бонус за ввод рефкода ($)</label>
                  <input
                    type="number"
                    step="0.25"
                    value={draftSettings.referral_signup_bonus}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        referral_signup_bonus: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* Live Feed & Battle Simulation */}
            <div className="ui-surface p-5 space-y-4">
              <div className="text-sm font-semibold text-bs-text">Лента дропов и Симуляция Баттлов</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      live_feed_enabled: !draftSettings.live_feed_enabled,
                    })
                  }
                  className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                    draftSettings.live_feed_enabled
                      ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                      : 'border-bs-line bg-bs-bg text-bs-muted'
                  }`}
                >
                  Live-лента: {draftSettings.live_feed_enabled ? 'Вкл' : 'Выкл'}
                </button>
                <div>
                  <label className="text-bs-muted block mb-1">Интервал ленты (сек)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={draftSettings.live_feed_interval}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        live_feed_interval: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      sim_battles_enabled: !draftSettings.sim_battles_enabled,
                    })
                  }
                  className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                    draftSettings.sim_battles_enabled
                      ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                      : 'border-bs-line bg-bs-bg text-bs-muted'
                  }`}
                >
                  Фейк-баттлы: {draftSettings.sim_battles_enabled ? 'Вкл' : 'Выкл'}
                </button>
                <div>
                  <label className="text-bs-muted block mb-1">Мин. открытых ботов</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={draftSettings.sim_battles_min_open}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        sim_battles_min_open: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1">Мин. ставка ботов ($)</label>
                  <input
                    type="number"
                    step="1"
                    value={draftSettings.sim_battles_min_price}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        sim_battles_min_price: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1">Макс. ставка ботов ($)</label>
                  <input
                    type="number"
                    step="1"
                    value={draftSettings.sim_battles_max_price}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        sim_battles_max_price: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="text-bs-muted block mb-1">Время закрытия бота (сек)</label>
                  <input
                    type="number"
                    step="1"
                    value={draftSettings.sim_battles_resolve_sec}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        sim_battles_resolve_sec: Number(e.target.value),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live feed and online counter */}
          <div className="ui-surface p-5 space-y-4">
            <div className="text-sm font-semibold text-bs-text">Лента дропов и счётчик онлайна</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs items-end">
              {([
                ['live_feed_visible', 'Показывать ленту'],
                ['live_feed_show_real', 'Дропы реальных игроков'],
                ['online_visible', 'Показывать онлайн'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDraftSettings({ ...draftSettings, [key]: !draftSettings[key] })}
                  className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                    draftSettings[key]
                      ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                      : 'border-bs-line bg-bs-bg text-bs-muted'
                  }`}
                >
                  {label}: {draftSettings[key] ? 'Вкл' : 'Выкл'}
                </button>
              ))}
              {([
                ['live_feed_rows', 'Строк в ленте (3–12)', 1, 3, 12],
                ['live_feed_real_min_price', 'Скрывать дропы реальных игроков дешевле', 0.5, 0, 100000],
                ['live_feed_min_price', 'Фейк-дропы: мин. цена', 0.5, 0, 100000],
                ['live_feed_big_min_price', 'Фейк-дропы: мин. цена «крупных»', 1, 0, 100000],
                ['online_base', 'Онлайн: прибавка к реальным (0 = только реальные)', 10, 0, 1000000],
                ['online_jitter', 'Онлайн: колебание ±', 1, 0, 5000],
              ] as const).map(([key, label, step, min, max]) => (
                <div key={key}>
                  <label className="text-bs-muted block mb-1.5">{label}</label>
                  <input
                    type="number"
                    step={step}
                    min={min}
                    max={max}
                    value={draftSettings[key]}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        [key]: Math.max(min, Math.min(max, Number(e.target.value))),
                      })
                    }
                    className="ui-input w-full px-3 py-2"
                  />
                </div>
              ))}
              <div>
                <label className="text-bs-muted block mb-1.5">Фейк-дропы: доля «крупных» (%)</label>
                <input
                  type="number"
                  step="5"
                  min={0}
                  max={100}
                  value={Number((draftSettings.live_feed_big_share * 100).toFixed(0))}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      live_feed_big_share: Math.max(0, Math.min(100, Number(e.target.value))) / 100,
                    })
                  }
                  className="ui-input w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="text-[11px] text-bs-dim leading-relaxed">
              Частота и включение фейковой ленты — в блоке «Лента дропов и Симуляция Баттлов» выше. Показываемый онлайн =
              реальные посетители + прибавка ± колебание. Накрутка онлайна и фейковые дропы вводят игроков в заблуждение, поэтому
              для честной работы ставьте прибавку 0 и выключайте фейковую ленту. Изменения видны игрокам в течение ~15 секунд.
            </div>
          </div>

          {/* Cases, case battles and the falling star */}
          <div className="ui-surface p-5 space-y-4">
            <div className="text-sm font-semibold text-bs-text">Кейсы, батлы кейсами и падающая звезда ★</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs items-end">
              {([
                ['cases_enabled', 'Открытие кейсов'],
                ['case_battles_enabled', 'Батлы кейсами'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDraftSettings({ ...draftSettings, [key]: !draftSettings[key] })}
                  className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                    draftSettings[key]
                      ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                      : 'border-bs-fail bg-bs-fail/15 text-bs-fail'
                  }`}
                >
                  {label}: {draftSettings[key] ? 'Вкл' : 'Выкл'}
                </button>
              ))}
              <div>
                <label className="text-bs-muted block mb-1.5">Шанс звезды в кейсах (%)</label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  value={Number((draftSettings.star_drop_chance * 100).toFixed(2))}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      star_drop_chance: Math.max(0, Math.min(100, Number(e.target.value))) / 100,
                    })
                  }
                  className="ui-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="text-bs-muted block mb-1.5">Шанс звезды в батлах (%)</label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  value={Number((draftSettings.battle_star_chance * 100).toFixed(2))}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      battle_star_chance: Math.max(0, Math.min(100, Number(e.target.value))) / 100,
                    })
                  }
                  className="ui-input w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="text-[11px] text-bs-dim leading-relaxed">
              Звезда превращает выпавший скин в скин ≈ ×2 дороже. Шанс в кейсах — на каждое открытие, в батлах — на каждый дроп каждого игрока.
              Для запуска не оставляйте 100% (это тестовое значение). Новые значения действуют сразу; уже созданные батлы остаются как были.
              «Выкл» для кейсов и батлов блокирует только новые открытия и новые/вступающие батлы.
            </div>
          </div>

          {/* Site & Maintenance */}
          <div className="ui-surface p-5 space-y-4">
            <div className="text-sm font-semibold text-bs-text">Сайт и Режимы</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs items-end">
              <button
                type="button"
                onClick={() =>
                  setDraftSettings({
                    ...draftSettings,
                    battles_enabled: !draftSettings.battles_enabled,
                  })
                }
                className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                  draftSettings.battles_enabled
                    ? 'border-bs-accent/40 bg-bs-accent/10 text-bs-accent'
                    : 'border-bs-line bg-bs-bg text-bs-muted'
                }`}
              >
                Дуэли на скины: {draftSettings.battles_enabled ? 'Вкл' : 'Выкл'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraftSettings({
                    ...draftSettings,
                    maintenance_mode: !draftSettings.maintenance_mode,
                  })
                }
                className={`py-2.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                  draftSettings.maintenance_mode
                    ? 'border-bs-fail bg-bs-fail/15 text-bs-fail'
                    : 'border-bs-line bg-bs-bg text-bs-muted'
                }`}
              >
                Техработы: {draftSettings.maintenance_mode ? 'ВКЛ' : 'Выкл'}
              </button>
              <div>
                <label className="text-bs-muted block mb-1">Объявление на сайте</label>
                <input
                  type="text"
                  placeholder="Текст баннера (пусто = скрыт)"
                  value={draftSettings.announcement_text}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, announcement_text: e.target.value })
                  }
                  className="ui-input w-full px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={saveAllSettings}
                disabled={savingSettings}
                className="px-5 py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'Сохранение…' : 'Сохранить все настройки'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ITEMS */}
      {tab === 'items' && (
        <div className="ui-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Поиск скина…"
                  value={itemSearch}
                  onChange={(e) => {
                    setItemSearch(e.target.value);
                    setItemPage(1);
                  }}
                  className="ui-input w-full pl-9 pr-3 py-2"
                />
              </div>
              <select
                value={itemFilter}
                onChange={(e) => {
                  setItemFilter(e.target.value as 'all' | 'disabled' | 'locked');
                  setItemPage(1);
                }}
                className="ui-input px-3 py-2 text-xs"
              >
                <option value="all">Все предметы</option>
                <option value="disabled">Только скрытые</option>
                <option value="locked">Цена залочена</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="number"
                placeholder="±%"
                value={bulkPct || ''}
                onChange={(e) => setBulkPct(Number(e.target.value))}
                className="ui-input w-20 px-2.5 py-2"
              />
              <button
                onClick={handleBulkAdjust}
                className="ui-input px-3 py-2 text-bs-text hover:text-bs-accent cursor-pointer"
              >
                Массово %
              </button>
              <button
                onClick={handleSyncPrices}
                disabled={syncing}
                className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Синхронизация…' : 'Sync Skinport'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {itemsData?.items.map((it) => (
              <div
                key={it.id}
                className="ui-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img src={it.image_url} alt={it.name} className="w-10 h-8 object-contain" />
                  <span className="font-medium text-bs-text truncate">{it.name}</span>
                  <span className="text-[11px] text-bs-dim">({formatCoins(it.price_coins)})</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    key={`${it.id}-${it.price_coins}`}
                    defaultValue={it.price_coins}
                    onBlur={async (e) => {
                      const val = Number(e.target.value);
                      if (val > 0 && val !== it.price_coins) {
                        await apiFetch(`${OPS}/items/${it.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ price_coins: val, price_locked: true }),
                        });
                        queryClient.invalidateQueries({ queryKey: ['ops-items'] });
                        notify(`Цена зафиксирована: ${it.name}`);
                      }
                    }}
                    className="ui-input w-24 px-2 py-1 text-right"
                  />
                  <button
                    onClick={async () => {
                      await apiFetch(`${OPS}/items/${it.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ price_locked: !it.price_locked }),
                      });
                      queryClient.invalidateQueries({ queryKey: ['ops-items'] });
                    }}
                    title="Зафиксировать цену от автообновления"
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      it.price_locked
                        ? 'border-bs-accent/40 text-bs-accent'
                        : 'border-bs-line text-bs-dim'
                    }`}
                  >
                    {it.price_locked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`${OPS}/items/${it.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ is_active: !it.is_active }),
                      });
                      queryClient.invalidateQueries({ queryKey: ['ops-items'] });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      it.is_active
                        ? 'border-bs-line text-bs-text'
                        : 'border-bs-fail/40 bg-bs-fail/10 text-bs-fail'
                    }`}
                  >
                    {it.is_active ? 'Активен' : 'Скрыт'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-bs-muted pt-2">
            <span>
              Всего: {itemsData?.total ?? 0} · Стр. {itemPage} / {totalItemPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={itemPage <= 1}
                onClick={() => setItemPage((p) => p - 1)}
                className="ui-input p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={itemPage >= totalItemPages}
                onClick={() => setItemPage((p) => p + 1)}
                className="ui-input p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <div className="ui-surface p-5 space-y-4">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-bs-dim absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Поиск по нику или SteamID…"
              value={userSearch}
              onChange={(e) => {
                setUserSearch(e.target.value);
                setUserPage(1);
              }}
              className="ui-input w-full pl-9 pr-3 py-2"
            />
          </div>

          <div className="space-y-2">
            {usersData?.users.map((u) => (
              <div
                key={u.id}
                className="ui-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div
                  onClick={() => setSelectedUserId(u.id)}
                  className="flex items-center gap-3 cursor-pointer hover:opacity-85"
                >
                  <img src={u.avatar_url} alt={u.username} className="w-9 h-9 rounded-full" />
                  <div>
                    <div className="font-semibold text-bs-text flex items-center gap-2">
                      <span>{u.username}</span>
                      {u.role !== 'user' && (
                        <span className="px-1.5 py-0.5 rounded bg-bs-accent/15 text-bs-accent text-[10px]">
                          {u.role}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-bs-dim font-mono">{u.steam_id}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-bs-text tabular-nums mr-2">
                    {formatCoins(u.balance)}
                  </span>
                  <button
                    onClick={() => setSelectedUserId(u.id)}
                    className="ui-input px-3 py-1.5 text-bs-accent flex items-center gap-1 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Карточка</span>
                  </button>
                  <button
                    onClick={async () => {
                      if (!confirm(`${u.is_banned ? 'Разбанить' : 'Забанить'} ${u.username}?`)) return;
                      await apiFetch(`${OPS}/users/${u.id}/ban`, {
                        method: 'POST',
                        body: JSON.stringify({ is_banned: !u.is_banned }),
                      });
                      queryClient.invalidateQueries({ queryKey: ['ops-users'] });
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 cursor-pointer ${
                      u.is_banned
                        ? 'border-bs-fail bg-bs-fail/15 text-bs-fail'
                        : 'border-bs-line text-bs-muted hover:text-bs-text'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{u.is_banned ? 'Забанен' : 'Бан'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-bs-muted pt-2">
            <span>
              Всего: {usersData?.total ?? 0} · Стр. {userPage} / {totalUserPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => p - 1)}
                className="ui-input p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={userPage >= totalUserPages}
                onClick={() => setUserPage((p) => p + 1)}
                className="ui-input p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATTLES */}
      {tab === 'battles' && (
        <div className="space-y-5">
          <div className="ui-surface p-5 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-bs-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={battleLookup}
                onChange={(e) => setBattleLookup(e.target.value)}
                placeholder="Номер батла из обращения (например 128)"
                className="ui-input w-full pl-9 pr-3 py-2 text-xs"
              />
            </div>
            {lookupId && (
              <button
                onClick={() => setBattleLookup('')}
                className="px-3 py-2 rounded-lg border border-bs-line text-xs text-bs-muted hover:text-bs-text cursor-pointer"
              >
                Сбросить
              </button>
            )}
            <div className="text-[11px] text-bs-dim">
              Номер ищется и среди батлов кейсами, и среди дуэлей на скины. Без номера показаны последние.
            </div>
          </div>

          <div className="ui-surface p-5 space-y-2">
            <div className="text-sm font-semibold text-bs-text mb-1">Батлы кейсами</div>
            {caseBattlesData && caseBattlesData.battles.length === 0 && (
              <div className="text-xs text-bs-muted">{lookupId ? `Батла кейсами #${lookupId} нет` : 'Пока пусто'}</div>
            )}
            {caseBattlesData?.battles.map((b) => {
              const team = b.mode === 'team' || b.mode.startsWith('team_');
              const base = b.mode === 'team' ? 'sum_high' : b.mode.replace(/^team_/, '');
              return (
                <div key={b.id} className="ui-card px-4 py-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-bs-text">
                        Case battle #{b.id} · <span className="text-bs-accent">{b.status}</span> · {b.max_players}P ·{' '}
                        {team ? '2v2' : '1v1'} · {base}
                        {b.star_drops > 0 && <span className="ml-2 text-amber-300">★ ×{b.star_drops}</span>}
                        {b.tiebreak && <span className="ml-2 text-bs-muted">ничья → рулетка</span>}
                      </div>
                      <div className="text-[11px] text-bs-muted">
                        Взнос: {formatCoins(b.cost_per_player)} · Кейсы: {b.cases.join(', ') || '—'}
                        {b.created_at ? ` · ${new Date(b.created_at).toLocaleString('ru-RU')}` : ''}
                      </div>
                    </div>
                    {b.status === 'waiting' && (
                      <button
                        onClick={async () => {
                          if (!confirm(`Отменить Case battle #${b.id} и вернуть взносы всем игрокам?`)) return;
                          await apiFetch(`${OPS}/case-battles/${b.id}/cancel`, { method: 'POST' });
                          queryClient.invalidateQueries({ queryKey: ['ops-case-battles'] });
                          notify(`Case battle #${b.id} отменён, взносы возвращены`);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-bs-fail/40 bg-bs-fail/10 text-bs-fail font-semibold cursor-pointer"
                      >
                        Отменить
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {b.players.map((p) => {
                      const won = b.winners.includes(p.slot);
                      return (
                        <div
                          key={p.slot}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                            won ? 'border-amber-300/60 text-amber-200 bg-amber-300/10' : 'border-bs-line text-bs-muted'
                          }`}
                        >
                          {won ? '🏆 ' : ''}
                          {p.username}
                          {p.is_bot ? ' (бот)' : p.user_id ? ` · user #${p.user_id}` : ''}
                          {b.status === 'finished' || b.status === 'live' ? ` · ${formatCoins(p.total_value)}` : ''}
                          {won && b.prizes_value[String(p.slot)] != null ? ` → ${formatCoins(b.prizes_value[String(p.slot)])}` : ''}
                        </div>
                      );
                    })}
                  </div>
                  {lookupId && (
                    <div className="text-[10px] text-bs-dim break-all leading-relaxed">
                      server_seed_hash: {b.server_seed_hash}
                      <br />
                      client_seed: {b.client_seed || '—'}
                      {b.server_seed ? (
                        <>
                          <br />
                          server_seed: {b.server_seed}
                        </>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ui-surface p-5 space-y-2">
            <div className="text-sm font-semibold text-bs-text mb-1">Дуэли на скины</div>
            {battlesData && battlesData.battles.length === 0 && (
              <div className="text-xs text-bs-muted">{lookupId ? `Дуэли #${lookupId} нет` : 'Пока пусто'}</div>
            )}
            {battlesData?.battles.map((b) => (
              <div
                key={b.id}
                className="ui-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-bs-text">
                    Battle #{b.id} · <span className="text-bs-accent">{b.status}</span> · {b.max_players}P
                  </div>
                  <div className="text-[11px] text-bs-muted">
                    Ставка: {formatCoins(b.entry_price)} · Банк: {formatCoins(b.total_pot)} · Участники:{' '}
                    {b.participants.map((p) => `${p.username}${b.winner_user_id && p.user_id === b.winner_user_id ? ' 🏆' : ''}`).join(', ')}
                  </div>
                </div>
                {b.status === 'waiting' && (
                  <button
                    onClick={async () => {
                      if (!confirm(`Отменить Battle #${b.id} и вернуть ставки?`)) return;
                      await apiFetch(`${OPS}/battles/${b.id}/cancel`, { method: 'POST' });
                      queryClient.invalidateQueries({ queryKey: ['ops-battles'] });
                      notify(`Battle #${b.id} отменён`);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-bs-fail/40 bg-bs-fail/10 text-bs-fail font-semibold cursor-pointer"
                  >
                    Отменить
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PROMOS */}
      {tab === 'promos' && (
        <div className="ui-surface p-5 space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">Код</label>
              <input
                type="text"
                placeholder="WELCOME20"
                value={newPromoCode}
                onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                className="ui-input px-3 py-2 w-36 font-mono uppercase"
              />
            </div>
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">Тип</label>
              <select
                value={newPromoType}
                onChange={(e) => setNewPromoType(e.target.value as 'deposit_bonus' | 'balance')}
                className="ui-input px-3 py-2"
              >
                <option value="deposit_bonus">Бонус к депозиту (%)</option>
                <option value="balance">Баланс ($)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">
                {newPromoType === 'deposit_bonus' ? 'Бонус %' : 'Сумма ($)'}
              </label>
              <input
                type="number"
                value={newPromoVal}
                onChange={(e) => setNewPromoVal(Number(e.target.value))}
                className="ui-input px-3 py-2 w-24"
              />
            </div>
            <div>
              <label className="text-[11px] text-bs-muted block mb-1">Лимит активаций</label>
              <input
                type="number"
                value={newPromoMax}
                onChange={(e) => setNewPromoMax(Number(e.target.value))}
                className="ui-input px-3 py-2 w-24"
              />
            </div>
            <button
              onClick={async () => {
                if (!newPromoCode.trim()) return;
                await apiFetch(`${OPS}/promos`, {
                  method: 'POST',
                  body: JSON.stringify({
                    code: newPromoCode.trim(),
                    promo_type: newPromoType,
                    value: newPromoVal,
                    max_uses: newPromoMax,
                  }),
                });
                setNewPromoCode('');
                queryClient.invalidateQueries({ queryKey: ['ops-promos'] });
                notify('Промокод создан');
              }}
              className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Создать</span>
            </button>
          </div>

          <div className="space-y-2">
            {promosData?.promos.map((p) => (
              <div
                key={p.id}
                className="ui-card px-4 py-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-bs-accent">{p.code}</span>
                  <span className="text-bs-text">
                    {p.promo_type === 'deposit_bonus' ? `+${p.value}% к депозиту` : `+$${p.value}`}
                  </span>
                  <span className="text-bs-dim">
                    {p.used_count} / {p.max_uses}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await apiFetch(`${OPS}/promos/${p.id}/toggle`, { method: 'POST' });
                      queryClient.invalidateQueries({ queryKey: ['ops-promos'] });
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      p.is_active ? 'border-bs-line text-bs-text' : 'border-bs-fail/40 text-bs-fail'
                    }`}
                  >
                    {p.is_active ? 'Активен' : 'Выкл'}
                  </button>
                  <button
                    onClick={async () => {
                      if (!confirm(`Удалить промокод ${p.code}?`)) return;
                      await apiFetch(`${OPS}/promos/${p.id}`, { method: 'DELETE' });
                      queryClient.invalidateQueries({ queryKey: ['ops-promos'] });
                    }}
                    className="p-1.5 rounded-lg border border-bs-line text-bs-dim hover:text-bs-fail cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRANSACTIONS */}
      {tab === 'transactions' && (
        <div className="ui-surface p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs">
            <select
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              className="ui-input px-3 py-2"
            >
              <option value="all">Все типы</option>
              <option value="admin_adjust">admin_adjust</option>
              <option value="deposit_demo">deposit_demo</option>
              <option value="pack_buy">pack_buy</option>
              <option value="upgrade_bet">upgrade_bet</option>
              <option value="buy_item">buy_item</option>
              <option value="sell_item">sell_item</option>
              <option value="rakeback">rakeback</option>
              <option value="promo_balance">promo_balance</option>
              <option value="referral_claim">referral_claim</option>
              <option value="battle_win">battle_win</option>
              <option value="battle_join">battle_join</option>
              <option value="battle_refund">battle_refund</option>
            </select>
          </div>
          <div className="space-y-2">
            {txData?.transactions.map((t) => (
              <div
                key={t.id}
                className="ui-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-bs-accent">{t.tx_type}</span>
                  <span className="text-bs-muted ml-2">User #{t.user_id}</span>
                  {t.reference_id && (
                    <span className="text-bs-dim ml-2 font-mono">{t.reference_id}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className={t.amount >= 0 ? 'text-bs-accent font-semibold' : 'text-bs-fail'}>
                    {t.amount >= 0 ? '+' : ''}
                    {formatCoins(t.amount)}
                  </span>
                  <span className="text-bs-dim">{t.created_at.slice(0, 19)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LOGS */}
      {tab === 'logs' && (
        <div className="ui-surface p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs">
            <select
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="ui-input px-3 py-2"
            >
              <option value="all">Все действия</option>
              <option value="update_settings">update_settings</option>
              <option value="adjust_balance">adjust_balance</option>
              <option value="give_item">give_item</option>
              <option value="update_item">update_item</option>
              <option value="bulk_price_adjust">bulk_price_adjust</option>
              <option value="ban_toggle">ban_toggle</option>
              <option value="cancel_battle">cancel_battle</option>
              <option value="remove_item">remove_item</option>
              <option value="update_role">update_role</option>
              <option value="sync_prices">sync_prices</option>
              <option value="create_promo">create_promo</option>
              <option value="toggle_promo">toggle_promo</option>
              <option value="delete_promo">delete_promo</option>
            </select>
          </div>
          <div className="space-y-2">
            {logsData?.logs.map((l) => (
              <div
                key={l.id}
                className="ui-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-bs-accent">{l.action}</span>
                  <span className="text-bs-text ml-2">{l.target}</span>
                  <span className="text-bs-muted ml-2 font-mono text-[11px]">{l.details}</span>
                </div>
                <span className="text-[11px] text-bs-dim font-mono">
                  {l.created_at.slice(0, 19)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* USER DETAIL MODAL (loading state) */}
      {selectedUserId !== null && !userDetails && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ui-card p-6 text-xs text-bs-muted flex items-center gap-3">
            <span>Загрузка карточки игрока…</span>
            <button
              onClick={() => setSelectedUserId(null)}
              className="ui-input p-1.5 text-bs-muted hover:text-bs-text cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* USER DETAIL MODAL */}
      {selectedUserId !== null && userDetails && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ui-card p-6 w-full max-w-3xl max-h-[88vh] overflow-y-auto space-y-5 animate-fade-up">
            <div className="flex items-center justify-between border-b border-bs-line pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={userDetails.user.avatar_url}
                  alt={userDetails.user.username}
                  className="w-11 h-11 rounded-full"
                />
                <div>
                  <div className="text-base font-semibold text-bs-text">
                    {userDetails.user.username}
                  </div>
                  <div className="text-xs text-bs-dim font-mono">
                    {userDetails.user.steam_id} · Рефералов: {userDetails.user.referrals_count}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedUserId(null)}
                className="ui-input p-2 text-bs-muted hover:text-bs-text cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Balance & Role Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="ui-surface p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-bs-muted">Баланс ($)</span>
                  <span className="text-sm font-semibold text-bs-accent tabular-nums">
                    {formatCoins(userDetails.user.balance)}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {[10, 50, 100, -10].map((d) => (
                    <button
                      key={d}
                      onClick={async () => {
                        await apiFetch(`${OPS}/users/${userDetails.user.id}/balance`, {
                          method: 'POST',
                          body: JSON.stringify({ delta: d, reason: 'quick_ops' }),
                        });
                        queryClient.invalidateQueries({ queryKey: ['ops-user-details', selectedUserId] });
                        queryClient.invalidateQueries({ queryKey: ['ops-users'] });
                      }}
                      className="ui-input flex-1 py-1.5 font-semibold hover:text-bs-accent cursor-pointer"
                    >
                      {d > 0 ? `+${d}$` : `${d}$`}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Сумма $"
                    value={balanceDelta}
                    onChange={(e) => setBalanceDelta(e.target.value)}
                    className="ui-input w-24 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Причина"
                    value={balanceReason}
                    onChange={(e) => setBalanceReason(e.target.value)}
                    className="ui-input flex-1 px-2.5 py-1.5"
                  />
                  <button
                    onClick={async () => {
                      const delta = Number(balanceDelta);
                      if (!delta) return;
                      await apiFetch(`${OPS}/users/${userDetails.user.id}/balance`, {
                        method: 'POST',
                        body: JSON.stringify({ delta, reason: balanceReason || 'manual_ops' }),
                      });
                      setBalanceDelta('');
                      queryClient.invalidateQueries({ queryKey: ['ops-user-details', selectedUserId] });
                      queryClient.invalidateQueries({ queryKey: ['ops-users'] });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-bs-accent text-white font-semibold cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </div>

              <div className="ui-surface p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-bs-muted">Роль и доступ</span>
                  <select
                    value={userDetails.user.role}
                    onChange={async (e) => {
                      await apiFetch(`${OPS}/users/${userDetails.user.id}/role`, {
                        method: 'POST',
                        body: JSON.stringify({ role: e.target.value }),
                      });
                      queryClient.invalidateQueries({ queryKey: ['ops-user-details', selectedUserId] });
                      queryClient.invalidateQueries({ queryKey: ['ops-users'] });
                    }}
                    className="ui-input px-2.5 py-1"
                  >
                    <option value="user">user</option>
                    <option value="moderator">moderator</option>
                    <option value="owner">owner</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <div className="text-bs-muted flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5 text-bs-accent" />
                    <span>Выдать скин в инвентарь</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Введите название скина (мин. 2 буквы)…"
                    value={giveItemSearch}
                    onChange={(e) => setGiveItemSearch(e.target.value)}
                    className="ui-input w-full px-2.5 py-1.5"
                  />
                  {giveItemsData && giveItemsData.items.length > 0 && (
                    <div className="max-h-28 overflow-y-auto space-y-1 border border-bs-line rounded-lg p-1.5 bg-bs-bg">
                      {giveItemsData.items.map((it) => (
                        <button
                          key={it.id}
                          onClick={async () => {
                            await apiFetch(`${OPS}/users/${userDetails.user.id}/give-item`, {
                              method: 'POST',
                              body: JSON.stringify({ item_id: it.id }),
                            });
                            setGiveItemSearch('');
                            queryClient.invalidateQueries({
                              queryKey: ['ops-user-details', selectedUserId],
                            });
                            notify(`Выдан скин: ${it.name}`);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-bs-card flex items-center justify-between cursor-pointer"
                        >
                          <span className="truncate">{it.name}</span>
                          <span className="text-bs-accent font-semibold ml-2">
                            {formatCoins(it.price_coins)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inventory */}
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-bs-text">
                Инвентарь ({userDetails.inventory.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                {userDetails.inventory.map((inv) => (
                  <div
                    key={inv.inventory_id}
                    className="ui-surface p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-bs-text">{inv.name}</div>
                      <div className="text-[11px] text-bs-accent">{formatCoins(inv.price_coins)}</div>
                    </div>
                    <button
                      onClick={async () => {
                        await apiFetch(
                          `${OPS}/users/${userDetails.user.id}/inventory/${inv.inventory_id}`,
                          { method: 'DELETE' }
                        );
                        queryClient.invalidateQueries({
                          queryKey: ['ops-user-details', selectedUserId],
                        });
                      }}
                      title="Забрать скин"
                      className="text-bs-dim hover:text-bs-fail cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Upgrades */}
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-bs-text">Последние апгрейды</div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {userDetails.upgrades.map((up) => (
                  <div
                    key={up.id}
                    className="ui-surface px-3 py-1.5 flex items-center justify-between"
                  >
                    <span className="truncate">
                      {up.target_name} ({up.chance}%)
                    </span>
                    <span className={up.is_win ? 'text-bs-accent font-semibold' : 'text-bs-fail'}>
                      {up.is_win ? `WIN ${formatCoins(up.target_price)}` : `LOSE -${formatCoins(up.stake)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
