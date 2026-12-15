import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiFetch, getStoredToken, setStoredToken } from './api/client';
import { Header, MobileNav } from './components/Header';
import { ProvablyFairModal } from './components/ProvablyFairModal';
import { MobileFeedStrip, Sidebar } from './components/Sidebar';
import { SplashScreen } from './components/SnowLoader';
import { BattlesHub } from './features/casebattles/BattlesHub';
import { CasesPage } from './features/cases/CasesPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { MarketPage } from './features/market/MarketPage';
import { OpsPanel } from './features/ops/OpsPanel';
import { UpgradePage } from './features/upgrade/UpgradePage';
import { VipPage } from './features/vip/VipPage';
import { type Currency, useAppStore } from './stores/useAppStore';
import type { Language } from './lib/i18n';
import { useSiteStatus } from './lib/useSiteStatus';
import type { UserProfile } from './types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function MainShell() {
  const {
    activeTab,
    currency,
    casesResetNonce,
    language,
    user,
    setRates,
    applyGeoDefaults,
    setUser,
    setOnlineCount,
    setLiveDrops,
    prependDrop,
  } = useAppStore();

  const [booting, setBooting] = useState(true);
  const mainRef = useRef<HTMLElement>(null);

  // на телефоне новая вкладка всегда открывается с самого верха, а не с места, где остановились на прошлой
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab, casesResetNonce]);

  useEffect(() => {
    apiFetch<{ rates: Record<string, number> }>('/catalog/rates')
      .then((res) => setRates(res.rates))
      .catch(() => {});

    apiFetch<{ currency: Currency; language: Language }>('/catalog/geo')
      .then((geo) => applyGeoDefaults(geo.currency, geo.language))
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const refCode = params.get('ref');
    if (refCode) {
      localStorage.setItem('upgrader_ref', refCode.trim().toUpperCase());
    }
    const urlToken = params.get('token');
    if (urlToken) {
      setStoredToken(urlToken);
    }
    if (urlToken || refCode) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const token = urlToken || getStoredToken();
    let userDone: Promise<unknown> = Promise.resolve();
    if (token) {
      userDone = apiFetch<UserProfile>('/users/me')
        .then(async (u) => {
          const pendingRef = localStorage.getItem('upgrader_ref');
          if (pendingRef) {
            try {
              await apiFetch('/referrals/apply', {
                method: 'POST',
                body: JSON.stringify({ code: pendingRef }),
              });
              const refreshed = await apiFetch<UserProfile>('/users/me');
              setUser(refreshed);
            } catch {
              setUser(u);
            } finally {
              localStorage.removeItem('upgrader_ref');
            }
          } else {
            setUser(u);
          }
        })
        .catch(() => setStoredToken(null));
    }

    const minDelay = new Promise<void>((resolve) => window.setTimeout(resolve, 700));
    Promise.all([minDelay, userDone]).then(() => setBooting(false));
    const safety = window.setTimeout(() => setBooting(false), 6000);
    return () => window.clearTimeout(safety);
  }, [setUser]);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/live`;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      ws = new WebSocket(wsUrl);
      ws.onmessage = (ev) => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'init') {
            setOnlineCount(msg.online_count);
            setLiveDrops(msg.recent_drops || []);
          } else if (msg.type === 'online_count') {
            setOnlineCount(msg.count);
          } else if (msg.type === 'battle_update' && msg.battle) {
            queryClient.invalidateQueries({ queryKey: ['battles'] });
            queryClient.setQueryData(['battle', msg.battle.id], { battle: msg.battle });
          } else if (msg.type === 'case_battle_update' && msg.battle) {
            queryClient.invalidateQueries({ queryKey: ['cbattles'] });
            queryClient.setQueryData(['cbattle', msg.battle.id], { battle: msg.battle });
          } else if (msg.type === 'live_drop' && msg.drop) {
            const drop = msg.drop;
            const img = new Image();
            let done = false;
            const finish = () => {
              if (!done && isMounted) {
                done = true;
                prependDrop(drop);
              }
            };
            img.onload = finish;
            img.onerror = finish;
            img.src = drop.item.image_url;
            window.setTimeout(finish, 800);
          }
        } catch {
          // ignore malformed ws message
        }
      };
      ws.onclose = () => {
        if (isMounted) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [setOnlineCount, setLiveDrops, prependDrop]);

  // maintenance flag and announcement banner (set in the admin panel)
  const { data: site } = useSiteStatus();
  const maintenance = !!site?.maintenance;
  const isStaff = !!user?.is_admin;
  const isRuUi = language === 'ru' || language === 'uk';

  return (
    <div className="h-[100dvh] overflow-hidden text-bs-text flex flex-col">
      {maintenance && isStaff && (
        <div className="px-4 py-1.5 text-center text-xs font-semibold bg-bs-fail/20 text-bs-fail border-b border-bs-fail/40">
          {isRuUi
            ? 'Включён режим технических работ: игроки не могут играть, вам доступна админ-панель.'
            : 'Maintenance mode is ON: players cannot play, the admin panel stays available.'}
        </div>
      )}
      {site?.announcement?.trim() && (
        <div className="px-4 py-1.5 text-center text-xs font-medium bg-bs-accent/15 text-bs-accent border-b border-bs-accent/30">
          {site.announcement}
        </div>
      )}
      <Header />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar />
        <main ref={mainRef} className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
          {activeTab === 'cases' && <MobileFeedStrip />}
          {maintenance && !isStaff ? (
            <div className="min-h-[60vh] flex items-center justify-center p-6">
              <div className="ui-card max-w-md w-full p-8 text-center space-y-3">
                <div className="text-4xl">🛠️</div>
                <div className="text-lg font-semibold text-bs-text">
                  {isRuUi ? 'Технические работы' : 'Maintenance'}
                </div>
                <div className="text-xs text-bs-muted leading-relaxed">
                  {isRuUi
                    ? 'Мы обновляем сайт. Ваш баланс и скины в безопасности. Скоро вернёмся — если что-то пошло не так, напишите в поддержку.'
                    : 'We are updating the site. Your balance and skins are safe. We will be back soon — if something went wrong, contact support.'}
                </div>
              </div>
            </div>
          ) : (
          <div key={`${activeTab}-${currency}-${language}-${casesResetNonce}`} className="animate-fade-up">
            {activeTab === 'cases' && <CasesPage />}
            {activeTab === 'upgrade' && <UpgradePage />}
            {activeTab === 'battle' && <BattlesHub />}
            {activeTab === 'inventory' && <InventoryPage />}
            {activeTab === 'market' && <MarketPage />}
            {activeTab === 'vip' && <VipPage />}
            {activeTab === 'ops' && user?.is_admin && <OpsPanel />}
          </div>
          )}
        </main>
      </div>
      <MobileNav />
      <ProvablyFairModal />
      <SplashScreen visible={booting} />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MainShell />
    </QueryClientProvider>
  );
}
