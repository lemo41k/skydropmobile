import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown } from 'lucide-react';
import { apiFetch, formatCoins } from '../../api/client';
import { Coin } from '../../components/Coin';
import { PanelHeader } from '../../components/ui';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';

interface VipTier {
  level: number;
  name: string;
  min_xp: number;
  rakeback_rate: number;
  daily_bonus: number;
}

interface VipStatusResponse {
  tiers: VipTier[];
  xp: number;
  current_tier: VipTier;
  next_tier: VipTier | null;
  rakeback_claimable: number;
}

export function VipPage() {
  const queryClient = useQueryClient();
  const { user, language, updateBalance } = useAppStore();

  const { data } = useQuery({
    queryKey: ['vip', user?.id],
    queryFn: () => apiFetch<VipStatusResponse>('/vip/status'),
  });

  const handleClaim = async () => {
    if (!user) return alert('Sign in first');
    try {
      const res = await apiFetch<{ claimed: number; balance: number }>('/vip/claim-rakeback', {
        method: 'POST',
      });
      updateBalance(res.balance);
      queryClient.invalidateQueries({ queryKey: ['vip'] });
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Nothing to claim');
    }
  };

  const progressPct =
    data && data.next_tier
      ? Math.min(
          100,
          ((data.xp - data.current_tier.min_xp) /
            (data.next_tier.min_xp - data.current_tier.min_xp)) *
            100
        )
      : 100;

  return (
    <div className="p-3 sm:p-6 lg:p-8 space-y-6 max-w-[1520px] mx-auto">
      <div className="ui-surface p-5">
        <PanelHeader
          title={translate(language, 'vipTitle')}
          subtitle={translate(language, 'vipSub')}
        />
      </div>

      {data && (
        <>
          <div className="ui-card p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
            <div className="space-y-2.5 flex-1 min-w-0 sm:min-w-[260px]">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-bs-accent" />
                <span className="text-xs text-bs-muted">{translate(language, 'currentTier')}</span>
                <span className="text-sm font-semibold text-bs-accent">{data.current_tier.name}</span>
              </div>
              <div className="w-full h-2 bg-bs-bg rounded-full overflow-hidden border border-bs-line">
                <div
                  className="h-full bg-bs-accent transition-all duration-500 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="text-xs text-bs-muted tabular-nums">
                <strong className="text-bs-text font-medium">{data.xp.toLocaleString('ru-RU')}</strong> XP
                {data.next_tier && (
                  <span>
                    {' '}
                    / {data.next_tier.min_xp.toLocaleString('ru-RU')} → {data.next_tier.name}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-bs-bg border border-bs-line rounded-xl p-4 flex items-center justify-between gap-4 max-sm:w-full">
              <div>
                <div className="text-xs text-bs-muted">{translate(language, 'availRakeback')}</div>
                <div className="text-base font-semibold text-bs-text flex items-center gap-1.5 mt-0.5 tabular-nums">
                  <Coin className="w-4 h-4" />
                  <span>{formatCoins(data.rakeback_claimable)}</span>
                </div>
              </div>
              <button
                onClick={handleClaim}
                disabled={!user || data.rakeback_claimable <= 0}
                className="px-4 py-2 rounded-xl bg-bs-accent hover:bg-bs-accent-hi disabled:bg-bs-raised disabled:text-bs-dim text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                {translate(language, 'claim')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            {data.tiers.map((tier) => {
              const isCurrent = tier.level === data.current_tier.level;
              return (
                <div
                  key={tier.level}
                  className={`ui-card p-4 sm:p-5 transition-colors ${
                    isCurrent ? 'border-bs-accent/60' : ''
                  }`}
                >
                  <div className="text-xs text-bs-dim">
                    {translate(language, 'level')} {tier.level}
                  </div>
                  <div className="text-base font-semibold text-bs-text mt-0.5">{tier.name}</div>
                  <div className="text-xs text-bs-muted mt-3 space-y-1.5">
                    <div>Min XP: {tier.min_xp.toLocaleString('ru-RU')}</div>
                    <div className="text-bs-accent font-medium">
                      {translate(language, 'rakeback')}: {tier.rakeback_rate}%
                    </div>
                    <div>
                      {translate(language, 'dailyBonus')}: {tier.daily_bonus}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
