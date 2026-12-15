import { useState } from 'react';
import { Backpack, ChevronsUp, Crown, LogOut, Package, Plus, ShieldCheck, SlidersHorizontal, Store, Swords, Users, X } from 'lucide-react';
import { apiFetch, formatCoins, setStoredToken } from '../api/client';
import { translate } from '../lib/i18n';
import { useSiteStatus } from '../lib/useSiteStatus';
import { useAppStore } from '../stores/useAppStore';
import type { TabKey, UserProfile } from '../types';
import { Coin } from './Coin';
import { InfoModal } from './InfoModal';
import { ProfileModal } from './ProfileModal';

export const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Swords }> = [
  { key: 'cases', label: 'Cases', icon: Package },
  { key: 'upgrade', label: 'Upgrade', icon: ChevronsUp },
  { key: 'battle', label: 'Battles', icon: Swords },
  { key: 'inventory', label: 'Inventory', icon: Backpack },
  { key: 'market', label: 'Market', icon: Store },
  { key: 'vip', label: 'VIP', icon: Crown },
];

export function Header() {
  const {
    activeTab,
    setActiveTab,
    language,
    user,
    setUser,
    updateBalance,
    setPfModalOpen,
    onlineCount,
  } = useAppStore();
  const { data: site } = useSiteStatus();
  const [loginOpen, setLoginOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  // sign-up consent: both boxes must be ticked before any sign-in button works
  const [age18, setAge18] = useState(() => localStorage.getItem('skydrop_consent') === '1');
  const [agreeTerms, setAgreeTerms] = useState(() => localStorage.getItem('skydrop_consent') === '1');
  const [termsOpen, setTermsOpen] = useState(false);
  const consentOk = age18 && agreeTerms;
  const isRuLang = language === 'ru' || language === 'uk';

  const handleDemoSignIn = async () => {
    if (!consentOk) return;
    localStorage.setItem('skydrop_consent', '1');
    try {
      const res = await apiFetch<{ access_token: string; user: UserProfile }>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ username: 'UpgraderPro' }),
      });
      setStoredToken(res.access_token);
      setUser(res.user);
      setLoginOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSteamSignIn = () => {
    if (!consentOk) return;
    localStorage.setItem('skydrop_consent', '1');
    window.location.href = '/api/v1/auth/steam/login';
  };

  const handleDemoDeposit = async () => {
    try {
      const res = await apiFetch<{ balance: number }>('/users/me/deposit-demo', {
        method: 'POST',
        body: JSON.stringify({ amount: 50 }),
      });
      if (user) {
        setUser({ ...user, balance: res.balance, pending_deposit_bonus_pct: 0 });
      } else {
        updateBalance(res.balance);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
  };

  return (
    <>
      <header className="h-14 sm:h-16 shrink-0 z-30 border-b border-bs-line bg-bs-bg/85 backdrop-blur-xl">
        <div className="h-full flex items-center justify-between px-3 sm:px-6 gap-2 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <button
              onClick={() => setActiveTab('upgrade')}
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-xl bg-bs-card border border-bs-line flex items-center justify-center group-hover:border-bs-line-strong transition-colors">
                <ChevronsUp className="w-4 h-4 text-bs-accent stroke-[3.2]" />
              </div>
              <span className="hidden min-[460px]:inline text-[21px] font-black tracking-tight">
                <span className="brand-sky">Sky</span>
                <span className="brand-drop">Drop</span>
              </span>
            </button>

            {site?.online_visible !== false && (
              <span className="lg:hidden flex items-center gap-1 text-[12px] font-bold text-bs-accent tabular-nums">
                <Users className="w-3.5 h-3.5" />
                {onlineCount.toLocaleString('ru-RU')}
              </span>
            )}
            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map(({ key, icon: Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={`px-3.5 py-2 rounded-xl flex items-center gap-2 text-[13px] font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-bs-card text-bs-text border border-bs-line shadow-sm'
                        : 'text-bs-muted hover:text-bs-text hover:bg-bs-panel/60 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-bs-accent' : ''}`} />
                    <span>{translate(language, key === 'battle' ? 'battles' : key)}</span>
                    {key === 'cases' && (
                      <span className="px-1.5 py-px rounded-md bg-bs-accent/15 border border-bs-accent/30 text-[9px] font-bold tracking-wide text-bs-accent-hi">
                        NEW
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3">
            {user?.is_admin && (
              <button
                onClick={() => setActiveTab('ops')}
                title="Facility Control"
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-xl text-[12px] font-medium border transition-all cursor-pointer ${
                  activeTab === 'ops'
                    ? 'border-bs-accent/50 bg-bs-accent/15 text-bs-accent'
                    : 'border-bs-line bg-bs-card text-bs-muted hover:text-bs-text'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Control</span>
              </button>
            )}

            <button
              onClick={() => setPfModalOpen(true)}
              title="Provably Fair"
              className="hidden lg:flex items-center gap-1.5 px-3 h-9 rounded-xl text-[12px] font-medium text-bs-muted hover:text-bs-text hover:bg-bs-card border border-transparent hover:border-bs-line transition-all cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{translate(language, 'fairness')}</span>
            </button>

            {user ? (
              <>
                <div className="flex items-center h-9 rounded-xl border border-bs-line bg-bs-card overflow-hidden">
                  <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3">
                    <Coin className="w-3.5 h-3.5" />
                    <span className="text-[13px] font-semibold tabular-nums text-bs-text">
                      {formatCoins(user.balance)}
                    </span>
                  </div>
                  <button
                    onClick={handleDemoDeposit}
                    title="Add 50 demo credits"
                    className="h-full px-2.5 sm:px-3 flex items-center gap-1 bg-bs-accent hover:bg-bs-accent-hi text-white text-[12px] font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span className="hidden sm:inline">{translate(language, 'deposit')}</span>
                    {(user.pending_deposit_bonus_pct ?? 0) > 0 && (
                      <span className="ml-0.5 px-1 py-0.2 rounded bg-[#05070b]/15 text-[10px] font-bold">
                        +{user.pending_deposit_bonus_pct}%
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-0.5 sm:gap-2 sm:pl-1">
                  <button
                    onClick={() => setProfileOpen(true)}
                    title="Profile & Trade URL"
                    className="flex items-center gap-2 rounded-xl p-0.5 sm:px-2 sm:py-1 hover:bg-bs-card transition-colors cursor-pointer"
                  >
                    <img
                      src={user.avatar_url}
                      alt={user.username}
                      className="w-8 h-8 rounded-full object-cover border border-bs-line"
                    />
                    <span className="hidden xl:inline text-[13px] font-medium text-bs-text">
                      {user.username}
                    </span>
                  </button>
                  <button
                    onClick={handleLogout}
                    title="Log out"
                    className="hidden sm:flex w-8 h-8 rounded-xl items-center justify-center text-bs-dim hover:text-bs-text hover:bg-bs-card transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => setLoginOpen(true)}
                className="h-9 px-4 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-[13px] font-semibold transition-colors cursor-pointer shadow-[0_0_20px_-6px_rgba(63,124,234,0.65)]"
              >
                {translate(language, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sign in modal: Steam OpenID + Demo fallback */}
      {loginOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ui-card w-full max-w-sm p-6 space-y-4 animate-fade-up">
            <div className="flex items-center justify-between">
              <div className="text-base font-semibold text-bs-text">{translate(language, 'signIn')}</div>
              <button
                onClick={() => setLoginOpen(false)}
                className="text-bs-muted hover:text-bs-text cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-bs-muted leading-relaxed">
              {translate(language, 'signInDesc')}
            </p>
            <div className="space-y-2.5 rounded-xl border border-bs-line bg-bs-bg/60 p-3.5">
              <label className="flex items-start gap-2.5 text-xs text-bs-text cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={age18}
                  onChange={(e) => setAge18(e.target.checked)}
                  className="mt-0.5 w-4 h-4 shrink-0 accent-[var(--color-bs-accent,#3f7cea)] cursor-pointer"
                />
                <span>{isRuLang ? 'Мне есть 18 лет' : 'I am at least 18 years old'}</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-bs-text cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 shrink-0 accent-[var(--color-bs-accent,#3f7cea)] cursor-pointer"
                />
                <span>
                  {isRuLang ? 'Я прочитал(а) и принимаю ' : 'I have read and accept the '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsOpen(true);
                    }}
                    className="text-bs-accent hover:text-bs-accent-hi underline cursor-pointer"
                  >
                    {isRuLang ? 'Регламент' : 'Terms'}
                  </button>
                </span>
              </label>
            </div>
            <div className="space-y-2.5 pt-1">
              <button
                onClick={handleSteamSignIn}
                disabled={!consentOk}
                className="w-full py-2.5 rounded-xl bg-bs-accent hover:bg-bs-accent-hi text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {translate(language, 'signInSteam')}
              </button>
              <button
                onClick={handleDemoSignIn}
                disabled={!consentOk}
                className="w-full py-2.5 rounded-xl border border-bs-line bg-bs-bg hover:border-bs-line-strong text-bs-text text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {translate(language, 'demoAccount')}
              </button>
            </div>
          </div>
        </div>
      )}
      <InfoModal tab={termsOpen ? 'terms' : null} onClose={() => setTermsOpen(false)} />

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

/** Phone tab bar: 5 big buttons. The Market is reached from the Inventory tab (its button sits in the header there). */
const MOBILE_TABS = NAV_ITEMS.filter((i) => i.key !== 'market');

export function MobileNav() {
  const { activeTab, setActiveTab, language } = useAppStore();
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] border-t border-bs-line bg-bs-bg/95 backdrop-blur-xl grid grid-cols-5">
      {MOBILE_TABS.map(({ key, icon: Icon }) => {
        // the Market is a sub-page of the Inventory on phones, so keep that tab lit
        const active = activeTab === key || (key === 'inventory' && activeTab === 'market');
        return (
          <button
            key={key}
            onClick={() => {
              if (!active) navigator.vibrate?.(8);
              setActiveTab(key);
            }}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer active:bg-bs-card/60 ${
              active ? 'text-bs-text' : 'text-bs-dim'
            }`}
          >
            {active && <span className="absolute top-0 h-0.5 w-9 rounded-b-full bg-bs-accent" />}
            <Icon className={`w-[22px] h-[22px] ${active ? 'text-bs-accent' : ''}`} />
            <span>{translate(language, key === 'battle' ? 'battles' : key)}</span>
          </button>
        );
      })}
    </nav>
  );
}
